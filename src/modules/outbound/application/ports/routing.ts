import type { Attempt, Candidate, MessageContent, Recipient, Submission } from "../../contracts";
import type { Diagnostic } from "../../domain/diagnostics";
import type { RepositoryResult } from "./shared";

export interface RoutingRepository {
  lockAccountQuota(input: {
    providerAccountId: string;
  }): Promise<RepositoryResult<{
    quota: Record<string, unknown>;
  }>>;

  readAccountUsage(input: {
    providerAccountId: string;
  }): Promise<RepositoryResult<{
    monthly: string;
    daily: string;
  }>>;

  lockSubmissionRecipients(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Recipient>>;

  enqueueSubmission(input: {
    outboxId: string;
    submissionId: string;
    payload: {
      submissionId: string;
    };
    seconds: number;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  enqueueReconciliation(input: {
    outboxId: string;
    attemptId: string;
    payload: {
      attemptId: string;
    };
    seconds: number;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  incrementDeferralCount(input: {
    id: string;
  }): Promise<RepositoryResult<{
    defer_count: number;
  }>>;

  setRoutingResult(input: {
    id: string;
    status: "failed" | "deferred";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findSubmissionOwner(input: {
    submissionId: string;
  }): Promise<RepositoryResult<{
    message_id: string;
  }>>;

  lockSubmissionMessage(input: {
    messageId: string;
  }): Promise<RepositoryResult<MessageContent>>;

  lockSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Submission>>;

  lockCurrentAttempt(input: {
    currentAttemptId: string;
  }): Promise<RepositoryResult<Attempt>>;

  recordInterruptedAttempt(input: {
    id: string;
    error: Diagnostic;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  setInterruptedSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  cancelInactiveSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  cancelSuppressedSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  cancelChangedEnvelope(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findBoundProvider(input: {
    sendingDomainId: string;
    serviceId: string;
  }): Promise<RepositoryResult<Candidate>>;

  insertAttempt(input: {
    attemptId: string;
    submissionId: string;
    attemptNumber: number;
    providerAccountId: string;
    providerIdentityId: string;
    snapshot: Record<string, unknown>;
    fingerprint: string;
    providerIdempotencyKey: string | null;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  startSubmissionAttempt(input: {
    submissionId: string;
    attemptId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  assignDeliveryAttempt(input: {
    id: string;
    attemptId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findAttemptOwner(input: {
    attemptId: string;
  }): Promise<RepositoryResult<{
    submission_id: string;
    message_id: string;
  }>>;

  lockAttemptMessage(input: {
    messageId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockAttemptSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  lockAttempt(input: {
    attemptId: string;
  }): Promise<RepositoryResult<Attempt>>;

  acceptAttempt(input: {
    attemptId: string;
    externalMessageId: string;
    responseJson: string;
    rfcMessageId: string | null;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  acceptSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  markAttemptUnknown(input: {
    attemptId: string;
    error: Diagnostic;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  markSubmissionUnknown(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  failAttempt(input: {
    attemptId: string;
    error: Diagnostic;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  setFailureResult(input: {
    submissionId: string;
    status: "failed" | "deferred";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  claimReconciliation(input: {
    attemptId: string;
  }): Promise<RepositoryResult<{
    id: string;
    submission_id: string;
    provider_account_id: string;
    external_message_id: string | null;
    request_fingerprint: string;
    status: string;
  }>>;

  recordUncertainReconciliation(input: {
    attemptId: string;
    status: "unknown" | "reconciling";
    exhausted: boolean;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  recordReconciliationExhaustion(input: {
    attemptId: string;
    error: Diagnostic;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  resolveAttemptReconciliation(input: {
    attemptId: string;
    status: "failed" | "reconciled";
    diagnostic: Diagnostic | null;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  setReconciliationResult(input: {
    submissionId: string;
    status: "failed" | "deferred" | "accepted";
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findWorkflowOwner(input: {
    submissionId: string;
  }): Promise<RepositoryResult<{
    message_id: string;
  }>>;

  lockWorkflowContent(input: {
    messageId: string;
  }): Promise<RepositoryResult<{
    content_policy: string;
  }>>;

  lockWorkflowSubmission(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Submission>>;

  deferWorkflow(input: {
    submissionId: string;
  }): Promise<RepositoryResult<Record<string, unknown>>>;
}
