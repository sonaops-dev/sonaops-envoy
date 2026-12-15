import { createContentService } from "./application/service";
import { contentUnitOfWork, createContentRepository } from "./infrastructure/repository";
import { transactionClient } from "@/platform/database";
import type { TransactionContext } from "@/platform/transactions";
import type { ContentKind, LockOwnedContentRow } from "./application/ports";

export { ContentConflictError } from "./contracts";

const service = createContentService(contentUnitOfWork);
export const purgeContent = service.purgeContent;

/** Retention infrastructure has already locked and checked the candidate in this transaction. */
export function eraseRetainedContent(kind: ContentKind, id: string, serviceId: string, row: LockOwnedContentRow, context: TransactionContext) {
  return service.erase(createContentRepository(transactionClient(context)), kind, id, serviceId, row, "retention", "retention_policy");
}
