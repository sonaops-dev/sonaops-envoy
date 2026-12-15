import type { CanonicalEvent, CanonicalEventType, ProviderType } from "@/integrations/providers/contracts";
import type { Diagnostic } from "../../domain/diagnostics";
import type { RepositoryResult } from "./shared";

export interface EventsRepository {
  findCallbackMessage(input: {
    messageId: string;
    serviceId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  listSubscribedEndpoints(input: {
    serviceId: string;
    type: string;
  }): Promise<RepositoryResult<{
    id: string;
  }>>;

  insertCallbackDelivery(input: {
    id: string;
    endpointId: string;
    deliveryEventId: string | null;
    submissionEventId: string | null;
    type: string;
    payload: {
      id: string;
      apiVersion: string;
      type: string;
      scope: "recipient" | "submission";
      occurredAt: string;
      data: Record<string, unknown>;
    };
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  enqueueCallback(input: {
    outboxId: string;
    callbackDeliveryId: string;
    payload: {
      callbackDeliveryId: string;
    };
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  insertGlobalSuppression(input: {
    suppressionId: string;
    recipientEmail: string;
    reason: "suppressed" | "complained" | "hard_bounce";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  insertUnsubscribeSuppression(input: {
    suppressionId: string;
    scope: "list" | "service";
    serviceId: string;
    listId: string | null;
    recipientEmail: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  countRecentSoftBounces(input: {
    recipientEmail: string;
  }): Promise<RepositoryResult<{
    count: string;
  }>>;

  insertSoftBounceSuppression(input: {
    suppressionId: string;
    recipientEmail: string;
    bounceCount: number;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockDeliveryState(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<{
    current_attempt_id: string | null;
    current_submission_id: string | null;
    lifecycle_status: string;
  }>>;

  findDeliveryContentPolicy(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<{
    content_policy: string;
  }>>;

  insertDeliveryEvent(input: {
    eventId: string;
    deliveryId: string;
    rawEventId: string | null;
    type: "unknown" | "submitting" | CanonicalEventType | "queued" | "canceled";
    occurredAt: Date;
    payload: {
      id: string;
      attemptId: string | undefined;
      sourceId: string;
      metadata: {
        diagnostic?: Diagnostic | undefined;
      };
      occurredAt: Date;
      externalMessageId?: string | undefined;
      recipient?: string | undefined;
      bounce?: {
        classification: "HARD" | "SOFT" | "UNKNOWN";
        code?: string;
        message?: string;
      } | undefined;
      inboundReference?: string | undefined;
      type: CanonicalEvent["type"] | "queued" | "submitting" | "unknown" | "canceled";
    };
    key: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findAttemptSubmission(input: {
    attemptId: string;
  }): Promise<RepositoryResult<{
    submission_id: string;
  }>>;

  restoreConclusiveAttempt(input: {
    deliveryId: string;
    attemptId: string;
    attemptSubmission: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findLatestLifecycleEvent(input: {
    deliveryId: string;
    eventId: string;
    lifecycleTypes: string[];
    attemptId: string | null;
  }): Promise<RepositoryResult<{
    event_type: string;
    occurred_at: Date;
  }>>;

  projectLifecycle(input: {
    deliveryId: string;
    type: "unknown" | "submitting" | CanonicalEventType | "queued" | "canceled";
    occurredAt: Date;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  projectEngagement(input: {
    deliveryId: string;
    type: "opened" | "clicked";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  projectCompliance(input: {
    deliveryId: string;
    type: "unknown" | "submitting" | CanonicalEventType | "queued" | "canceled";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  failSuppressedDelivery(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  recordDeliveryDiagnostic(input: {
    deliveryId: string;
    error: Diagnostic;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  recordRetryDisposition(input: {
    deliveryId: string;
    retry: import("@/contracts/mail-diagnostics").RetryDisposition
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  clearDeliveryDiagnostic(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findDeliveryCallbackContext(input: {
    deliveryId: string;
  }): Promise<RepositoryResult<{
    id: string;
    message_id: string;
    service_id: string;
    reference_id: string | null;
    request_id: string | null;
    recipient_email: string;
    recipient_role: string;
    service: string;
    category: string;
    lifecycle_status: string;
    engagement_status: string;
    compliance_status: string;
  }>>;

  findSubmissionContentPolicy(input: {
    submissionId: string;
  }): Promise<RepositoryResult<{
    content_policy: string;
  }>>;

  insertSubmissionEvent(input: {
    id: string;
    submissionId: string;
    attemptId: string | null;
    type: "unknown" | "submitting" | CanonicalEventType | "queued" | "canceled";
    key: string;
    occurredAt: Date;
    payload: {
      id: string;
      attemptId: string | undefined;
      sourceId: string;
      metadata: {
        diagnostic?: Diagnostic | undefined;
      };
      occurredAt: Date;
      externalMessageId?: string | undefined;
      recipient?: string | undefined;
      bounce?: {
        classification: "HARD" | "SOFT" | "UNKNOWN";
        code?: string;
        message?: string;
      } | undefined;
      inboundReference?: string | undefined;
      type: CanonicalEvent["type"] | "queued" | "submitting" | "unknown" | "canceled";
    };
    rawEventId: string | null;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findSubmissionOwner(input: {
    submissionId: string;
  }): Promise<RepositoryResult<{
    id: string;
    service_id: string;
    request_id: string | null;
    reference_id: string | null;
  }>>;

  findProviderAttempt(input: {
    providerAccountId: string;
    externalMessageId: string | undefined;
  }): Promise<RepositoryResult<{
    id: string;
    submission_id: string;
    message_id: string;
  }>>;

  lockEventMessage(input: {
    messageId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockEventSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockEventAttempt(input: {
    id: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  confirmAttemptRfcMessageId(input: {
    id: string;
    providerAccountId: string;
    externalMessageId: string;
    rfcMessageId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  listEventRecipients(input: {
    submissionId: string;
    recipient: string | null;
  }): Promise<RepositoryResult<{
    id: string;
  }>>;

  resolveVerifiedAcceptance(input: {
    id: string;
  }): Promise<RepositoryResult<{
    started_at: Date;
  }>>;

  acceptCurrentSubmission(input: {
    submissionId: string;
    relatedId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  listSubmissionRecipients(input: {
    submissionId: string;
  }): Promise<RepositoryResult<{
    id: string;
  }>>;

  claimProviderEvent(input: {
    rawEventId: string;
  }): Promise<RepositoryResult<{
    id: string;
    provider_account_id: string;
    webhook_endpoint_id: string;
    provider_type: ProviderType;
    processed_at: Date | null;
    verification: unknown;
    signature_valid: boolean;
    replay_valid: boolean;
    processing_attempt_count: number;
    claim_generation: string;
    raw_payload_purged_at: Date | null;
    normalized_events: Array<Omit<CanonicalEvent, "occurredAt"> & {
      occurredAt: string;
    }> | null;
  }>>;

  saveNormalizedFacts(input: {
    id: string;
    generation: string;
    factsJson: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  completeProviderEvent(input: {
    id: string;
    generation: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockProviderReceipt(input: {
    id: string;
    generation: string;
  }): Promise<RepositoryResult<{
    raw_object_key: string | null;
    receipt_object_key: string | null;
  }>>;

  enqueueObjectDeletion(input: {
    key: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  completeAndPurgeProviderReceipt(input: {
    id: string;
    generation: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  rejectInboundReceipt(input: {
    id: string;
    generation: string;
    message: "Inbound event processing was rejected." | "Provider event processing failed; durable verified receipt/facts retained for retry.";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  deferProviderEvent(input: {
    id: string;
    generation: string;
    message: "Inbound event processing was rejected." | "Provider event processing failed; durable verified receipt/facts retained for retry.";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  enqueueProviderEvent(input: {
    outboxId: string;
    rawEventId: string;
    eventType: string;
    payload: {
      rawEventId: string;
    };
  }): Promise<RepositoryResult<Record<string, unknown>>>;
}
