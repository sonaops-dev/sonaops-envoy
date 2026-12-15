import type { UnitOfWork } from "@/platform/transactions";

export type CleanupSummary = {
  enabled: boolean;
  eligible: number;
  applied: number;
  failed: number;
};

export interface ObjectCleanupRepository {
  register(key: string): Promise<void>;

  complete(keys: string[]): Promise<number>;

  listCandidates(limit: number): Promise<string[]>;

  claim(key: string): Promise<boolean>;

  isReferenced(key: string): Promise<boolean>;

  removeClaim(key: string): Promise<void>;

  startDeletion(key: string): Promise<string>;

  completeDeletion(key: string, token: string): Promise<boolean>;

  recordFailure(key: string, token: string, message: string): Promise<void>;
}

export function createObjectCleanupService(dependencies: {
  repository: ObjectCleanupRepository;
  unitOfWork: UnitOfWork<ObjectCleanupRepository>;
  deleteObject(key: string): Promise<void>;
  log(key: string, message: string): void;
}) {
  async function registerObjectUpload(key: string) {
    await dependencies.repository.register(key);
  }

  async function completeObjectUploads(repository: ObjectCleanupRepository, keys: string[]) {
    const unique = [...new Set(keys)].sort();
    if (!unique.length)
      return;
    if (await repository.complete(unique) !== unique.length)
      throw new Error("Object upload claim expired before its references could be committed; retry processing");
  }

  async function cleanupOrphanObjects(apply: boolean, limit: number): Promise<CleanupSummary> {
    const candidates = await dependencies.repository.listCandidates(limit);
    const result = { enabled: true, eligible: candidates.length, applied: 0, failed: 0 };
    if (!apply)
      return result;
    for (const key of candidates) {
      let token: string | undefined;
      try {
        token = await dependencies.unitOfWork.run(async repository => {
          if (!await repository.claim(key)) return undefined;
          if (await repository.isReferenced(key)) {
            await repository.removeClaim(key);
            result.applied++;
            return undefined;
          }
          return repository.startDeletion(key);
        });
        if (!token) continue;
        // Key retirement and the claim commit before storage I/O. Keys are never reusable.
        await dependencies.deleteObject(key);
        if (await dependencies.repository.completeDeletion(key, token)) result.applied++;
      } catch (error) {
        result.failed++;
        const message = error instanceof Error ? error.message : "Object deletion failed";
        if (token) await dependencies.repository.recordFailure(key, token, message.slice(0, 2000));
        dependencies.log(key, message);
      }
    }
    return result;
  }

  return { registerObjectUpload, completeObjectUploads, cleanupOrphanObjects };
}
