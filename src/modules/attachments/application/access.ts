import { assertSendDeadline } from "@/modules/outbound/policy";
import { MAX_FILE_BYTES } from "@/lib/contracts";
import { AttachmentUseError } from "../domain/safety";
import { digest } from "../domain/digest";

import type { AttachmentDependencies } from "./ports";
import type { AttachmentSnapshot } from "../contracts";

export function createAccessService(dependencies: AttachmentDependencies) {
  class ByteAccessError extends AttachmentUseError {
    constructor(public id: string, public kind: "outbound" | "inbound", reason: string) {
      super("FILE_UNAVAILABLE", reason);
    }
  }

  async function rememberFailure(error: unknown): Promise<never> {
    if (!(error instanceof ByteAccessError)) throw error;
    await dependencies.unitOfWork.run(async client => {
      const file = await client.lockAttachment(error.id, error.kind);
      if (!file || file.content_purged_at) return;
      await client.access.rememberByteFailure({
        id: error.id,
        status: error.reasonCode === "FILE_INTEGRITY_FAILED" ? "blocked" : "unavailable",
        reasonCode: error.reasonCode
      });
    });
    throw error;
  }

  async function withSafeOutboundAttachments<T>(messageId: string, attemptId: string, files: AttachmentSnapshot[], send: (bytes: Uint8Array[], beforeSend: () => Promise<void>) => Promise<T>) {
    // Capture bounded metadata under locks, then release the connection before storage I/O.
    async function inspect() {
      return dependencies.unitOfWork.run(async client => {
        const owner = (await client.access.lockAuthorizedOwner({ messageId })).rows[0];
        if (!owner || owner.content_purged_at) throw new AttachmentUseError("FILE_UNAVAILABLE", "FILE_CONTENT_PURGED");
        const retained = [];
        for (const file of [...files].sort((a, b) => a.fileId.localeCompare(b.fileId))) {
          const row = (await client.access.lockOwnedFile({
            fileId: file.fileId, service_id: owner.service_id, sending_domain_id: owner.sending_domain_id
          })).rows[0];
          const safety = (await client.access.lockSafety({ fileId: file.fileId })).rows[0];
          dependencies.assertUsable(Boolean(row && !row.content_purged_at), row?.sha256 ?? null, safety);
          if (row.sha256 !== file.sha256 || row.object_key !== file.objectKey || Number(row.size_bytes) !== file.size)
            throw new ByteAccessError(file.fileId, "outbound", "FILE_INTEGRITY_FAILED");
          retained.push(file);
        }
        assertSendDeadline(owner.send_before);
        if (!(await client.access.lockLiveAttempt({ attemptId, messageId })).rowCount)
          throw new Error("Submission preparation lease is no longer valid");
        if (!(await client.access.verifySendingPermission({ messageId, attemptId })).rowCount)
          throw new AttachmentUseError("FILE_UNAVAILABLE", "DOMAIN_SEND_NOT_AUTHORIZED");
        return retained;
      });
    }
    try {
      const retained = await inspect();
      const loaded = new Map<string, Uint8Array>();
      for (const file of retained) {
        let bytes: Uint8Array;
        try { bytes = await dependencies.objectStore.get(file.objectKey, MAX_FILE_BYTES); }
        catch { throw new ByteAccessError(file.fileId, "outbound", "FILE_STORAGE_UNAVAILABLE"); }
        if (digest(bytes) !== file.sha256 || bytes.byteLength !== file.size)
          throw new ByteAccessError(file.fileId, "outbound", "FILE_INTEGRITY_FAILED");
        loaded.set(file.fileId, bytes);
      }
      // This short transaction defines final authorization immediately before HTTP submission.
      // Revocation after it commits cannot recall a request that has crossed this boundary.
      const beforeSend = async () => { await inspect(); };
      await beforeSend();
      return await send(files.map(file => loaded.get(file.fileId)!), beforeSend);
    } catch (error) { return rememberFailure(error); }
  }

  async function readAttachment(kind: "outbound" | "inbound", id: string, serviceId?: string, parentId?: string) {
    const inspect = () => dependencies.unitOfWork.run(async client => {
      const found = kind === "outbound" ? await client.access.findDownloadableFile({ id, serviceId })
        : await client.access.findInboundDownload({ id, parentId, serviceId: serviceId ?? null });
      const file = found.rows[0];
      if (!file) return null;
      const locked = await client.lockAttachment(id, kind, true);
      const safety = (await client.access.lockDownloadSafety({ id })).rows[0];
      const usage = dependencies.attachmentUsage(Boolean(locked && !locked.content_purged_at), locked?.sha256 ?? null, safety, kind);
      if (!locked || !usage.canDownload) throw new AttachmentUseError(usage.processing ? "FILE_NOT_READY" : "FILE_UNAVAILABLE", usage.reasonCode!);
      if (serviceId) {
        const authorized = kind === "outbound" ? await client.access.verifyFilePermission({ id, serviceId })
          : await client.access.verifyInboundPermission({ parentId, serviceId });
        if (!authorized.rowCount) return null;
      }
      return { fileName: file.file_name, key: locked.object_key, size: Number(locked.size_bytes), sha256: locked.sha256 };
    });
    try {
      const initial = await inspect();
      if (!initial) return null;
      let bytes: Uint8Array;
      try { bytes = await dependencies.objectStore.get(initial.key, MAX_FILE_BYTES); }
      catch { throw new ByteAccessError(id, kind, "FILE_STORAGE_UNAVAILABLE"); }
      const checksum = digest(bytes);
      if (bytes.byteLength !== initial.size || checksum !== initial.sha256)
        throw new ByteAccessError(id, kind, "FILE_INTEGRITY_FAILED");
      // Erasure, scanner policy and ownership may change while storage is pending.
      const current = await inspect();
      if (!current) return null;
      if (current.key !== initial.key || current.size !== bytes.byteLength || current.sha256 !== checksum)
        throw new ByteAccessError(id, kind, "FILE_INTEGRITY_FAILED");
      return { fileName: current.fileName, bytes };
    } catch (error) { return rememberFailure(error); }
  }

  return { withSafeOutboundAttachments, readAttachment };
}
