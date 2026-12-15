import type { RetentionCategory, RetentionResult } from "../options";

export type RetentionRows<Row> = {
  rows: Row[];
  rowCount: number | null;
};

export interface RetentionRepository {
  archivePublishedOutbox(id: string, days: number): Promise<boolean>;
  enqueueObjectDeletion(key: string): Promise<unknown>;
  lockMessage(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  lockMessageSubmissions(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  lockMessageDeliveries(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  findPurgeableMessage(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  purgeMessage(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  lockOutboundFile(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  findPurgeableFile(id: string): Promise<RetentionRows<{
    object_key: string;
  }>>;

  purgeFile(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  findPurgeableProviderEvent(id: string): Promise<RetentionRows<{
    raw_object_key: string | null;
    receipt_object_key: string | null;
  }>>;

  purgeProviderEvent(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  findPurgeableInbound(id: string): Promise<RetentionRows<{
    raw_mime_object_key: string | null;
  }>>;

  purgeInbound(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  findPurgeableCallback(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  purgeCallback(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  deleteRequestLog(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  purgeAuditDetails(id: string): Promise<RetentionRows<Record<string, unknown>>>;

  listExpiredStreams(limit: number, kind: "inbound" | "outbound"): Promise<RetentionRows<{
    service_id: string;
  }>>;

  lockStream(serviceId: string, kind: "inbound" | "outbound"): Promise<RetentionRows<Record<string, unknown>>>;

  planStreamPruning(serviceId: string, limit: number, kind: "inbound" | "outbound"): Promise<{ floor: string; through: string; count: number }>;

  pruneStream(serviceId: string, through: string, kind: "inbound" | "outbound"): Promise<RetentionRows<Record<string, unknown>>>;

  selectCandidates(category: RetentionCategory, days: number, limit: number): Promise<RetentionRows<{
    id: string; event_type?: string;
  }>>;

  transaction<T>(work: (repository: RetentionRepository) => Promise<T>): Promise<T>;
}

export interface RetentionDependencies {
  session: {
    run<T>(work: (repository: RetentionRepository) => Promise<T>): Promise<T>;
  };

  publishedJobSettled(eventType: string, id: string): Promise<boolean>;

  cleanupObjects(apply: boolean, limit: number): Promise<RetentionResult["objectDeletions"]>;

  log(category: RetentionCategory | "inboundChanges" | "outboundChanges", id: string, error: unknown): void;
}
