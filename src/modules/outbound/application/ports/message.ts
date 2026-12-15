import type { ProviderType } from "@/integrations/providers/contracts";
import type { MessageContent, MessageRow, MessageSummaryRow } from "../../contracts";
import type { RepositoryResult, InitialRecipient } from "./shared";

export interface MessageRepository {
  recordAcceptedRequest(input: { requestId: string; serviceId: string; messageId: string }): Promise<void>;

  findRecipientSuppressions(input: { emails: string[]; serviceId: string; listId: string | null }): Promise<RepositoryResult<{ email: string; reason: string }>>;

  initializeRecipients(input: {
    messageId: string;
    serviceId: string;
    acceptedAt: Date;
    recipients: InitialRecipient[];
  }): Promise<void>;

  isRecipientSuppressed(input: {
    email: string;
    serviceId: string;
    listId: string | null;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findBoundProviderType(input: {
    sendingDomainId: string;
    serviceId: string;
  }): Promise<RepositoryResult<{
    type: ProviderType;
  }>>;

  insertSubmission(input: {
    id: string;
    messageId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  insertSubmissionRecipients(input: {
    id: string;
    deliveryIds: string[];
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  assignSubmissionToDeliveries(input: {
    id: string;
    deliveryIds: string[];
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  enqueueSubmission(input: {
    outboxId: string;
    submissionId: string;
    payload: {
      submissionId: string;
    };
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockIdempotencyKey(input: {
    lockKey: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findIdempotentMessage(input: {
    serviceId: string;
    idempotencyKey: string;
  }): Promise<RepositoryResult<{
    id: string;
    payload_hash: string;
    payload_hash_key_version: string | null;
    accepted_at: Date;
    service: string;
    message_category: string;
    recipient_count: number;
    reference_id: string | null;
  }>>;

  insertMessage(input: {
    content: MessageContent;
    recipientCount: number;
    requestId: string | null;
    idempotencyKey: string;
    payloadHash: string;
    referenceId: string | null;
    keyVersion: string | null;
  }): Promise<RepositoryResult<{
    accepted_at: Date;
  }>>;

  listAuthorizedMessages(input: {
    serviceId: string;
    referenceId: string | null;
    at: string | Date | null;
    relatedId: string | null;
    processingState: string | null;
    outcome: string | null;
    limit: number;
  }): Promise<RepositoryResult<MessageSummaryRow>>;

  findAuthorizedMessage(input: {
    id: string;
    serviceId: string;
  }): Promise<RepositoryResult<MessageRow>>;

  lockAuthorizedMessage(input: {
    id: string;
    serviceId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockMessageSubmissions(input: {
    id: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockCancelableDeliveries(input: {
    id: string;
  }): Promise<RepositoryResult<{
    id: string;
  }>>;

  cancelEmptySubmissions(input: {
    id: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockDeliveryRetryState(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<{
    id: string;
    message_id: string;
    service_id: string;
    lifecycle_status: string;
    compliance_status: string;
    current_attempt_id: string | null;
    uncertain: boolean;
    live: boolean;
    provider_pending: boolean;
    content_expired: boolean;
    deadline_expired: boolean;
    enabled: boolean;
    blocked: boolean;
  }>>;

  lockDeliveryMessage(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockRetryMessage(input: {
    id: string;
    serviceId: string;
  }): Promise<RepositoryResult<MessageContent>>;

  findRetryReceipt(input: {
    id: string;
    idempotencyKey: string;
  }): Promise<RepositoryResult<{
    payload_hash: string;
    result: {
      messageId: string;
      submissionId: string | null;
      queued: number;
      skipped: {
        deliveryId: string;
        reason: string | null;
      }[];
    };
  }>>;

  lockRetrySubmissions(input: {
    id: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  listRetryRecipients(input: {
    id: string;
  }): Promise<RepositoryResult<{
    id: string;
    recipient_email: string;
    recipient_name: string | null;
  }>>;

  authorizeAttemptRetry(input: {
    currentAttemptId: string;
    actor: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  saveRetryReceipt(input: {
    id: string;
    idempotencyKey: string;
    payloadHash: string;
    result: {
      messageId: string;
      submissionId: string | null;
      queued: number;
      skipped: {
        deliveryId: string;
        reason: string | null;
      }[];
    };
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findDeliveryOwner(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<{
    id: string;
    service_id: string;
  }>>;
}
