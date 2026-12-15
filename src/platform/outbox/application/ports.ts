import type { UnitOfWork } from "@/platform/transactions";
import type { ClaimedOutboxEvent, OutboxEvent, PreviousOutboxWork, RecoverableWork, RecoveryCursor } from "../contracts";

export interface RepositorySession<Repository> {
  run<T>(work: (repository: Repository) => Promise<T>): Promise<T | null>;
}

export interface DispatchRepository {
  claimPending(limit: number): Promise<ClaimedOutboxEvent[]>;

  markPublished(id: string, token: string): Promise<boolean>;

  recordPublicationFailure(id: string, token: string): Promise<"failed" | "pending" | null>;
}

export interface OutboxReadRepository {
  countPending(): Promise<number>;

  markExhaustedPublishedJob(id: string): Promise<OutboxEvent | null>;
}

export interface OutboxRetryRepository {
  lockFailed(id: string): Promise<{
    event_type: string;
  } | null>;

  resetFailed(id: string): Promise<void>;

  auditRetry(id: string, actor: string): Promise<void>;
}

export interface RecoveryRepository {
  readCursor(): Promise<RecoveryCursor | undefined>;

  saveCursor(cursor?: RecoveryCursor): Promise<void>;

  listExhaustedReconciliations(limit: number): Promise<{
    id: string;
  }[]>;

  markExhaustedProviderEvents(limit: number): Promise<void>;

  listRecoverableWork(limit: number, cursor?: RecoveryCursor): Promise<RecoverableWork[]>;

  findLatestWork(work: RecoverableWork): Promise<PreviousOutboxWork | null>;

  markFailed(id: string): Promise<void>;

  restoreWork(work: RecoverableWork, outboxId: string): Promise<void>;
}

export interface QueueJobs {
  publish(event: OutboxEvent): Promise<void>;

  find(eventType: string, id: string): Promise<{
    state(): Promise<string>;
    remove(): Promise<void>;
  } | null>;
}

export interface OutboxDependencies {
  dispatch: RepositorySession<DispatchRepository>;
  recovery: RepositorySession<RecoveryRepository>;
  reads: OutboxReadRepository;
  retries: UnitOfWork<OutboxRetryRepository>;
  jobs: QueueJobs;

  recordWorkflowFailure(submissionId: string): Promise<void>;

  markReconciled(attemptId: string, outcome: "unknown"): Promise<void>;

  createId(prefix: string): string;

  log(message: string, ...details: unknown[]): void;
}
