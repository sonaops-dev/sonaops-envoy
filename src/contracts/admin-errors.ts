export const adminErrorCodes = [
  "SERVICE_NOT_FOUND",
  "CALLBACK_CONFIGURATION_CHANGED",
  "CALLBACK_NOT_DEAD_LETTER",
  "CALLBACK_REQUIRES_ACTIVE_SERVICE",
  "CALLBACK_URL_REQUIRED",
  "CALLBACK_ENDPOINT_NOT_FOUND",
  "CALLBACK_PAUSE_REQUIRED",
  "CALLBACK_IN_FLIGHT",
  "CALLBACK_TEST_REQUIRES_ACTIVE_ENDPOINT",
  "MOCK_PROVIDER_RESTRICTED",
  "PROVIDER_CREDENTIAL_CHANGED",
  "PROVIDER_ACCOUNT_NOT_FOUND",
  "WEBHOOK_ENDPOINT_NOT_FOUND",
  "INBOUND_SOURCE_NOT_FOUND",
  "PROVIDER_IDENTITY_CHANGED_DURING_REGISTRATION",
  "DOMAIN_NOT_FOUND",
  "PROVIDER_IDENTITY_NOT_FOUND",
  "PROVIDER_IDENTITY_DISABLED",
  "PROVIDER_IDENTITY_EXTERNALLY_MANAGED",
  "PROVIDER_DOMAIN_ID_MISSING",
  "PROVIDER_IDENTITY_CHANGED_DURING_REFRESH",
  "PROVIDER_IDENTITY_CHANGED",
  "PROVIDER_VERIFY_EXTERNALLY",
  "DOMAIN_REFERENCED",
  "PROVIDER_IDENTITY_REFERENCED",
  "ACTIVE_CREDENTIAL_NOT_FOUND",
  "DOMAIN_REGISTRATION_REQUIRED",
  "IDENTITY_DOMAIN_MISMATCH",
  "ACTIVE_SERVICE_REQUIRED",
  "RAW_EVENT_UNAVAILABLE",
  "RAW_EVENT_TERMINATION_NOT_ALLOWED",
  "INBOUND_COPY_ACTIVE",
  "SELECTED_SERVICE_UNAVAILABLE",
  "CALLBACK_SECRET_CANNOT_BE_SUPPLIED",
  "UNAUTHORIZED",
  "RATE_LIMITED",
  "AUTH_UNAVAILABLE",
  "DUPLICATE_CONFIGURATION",
  "DATABASE_UNAVAILABLE",
  "UNEXPECTED",
  "STALE_CONFIGURATION",
  "IDEMPOTENCY_CONFLICT",
  "DUPLICATE_RISK",
  "BODY_TOO_LARGE",
  "INVALID_JSON",
  "VALIDATION_FAILED",
  "FIELD_REQUIRED",
  "FIELD_INVALID",
  "FIELD_BINDING_REQUIRED",
  "FIELD_DOMAIN_DUPLICATE",
  "FIELD_SUPPRESSION_GLOBAL",
  "FIELD_SUPPRESSION_SERVICE",
  "FIELD_SUPPRESSION_LIST",

  "FIELD_INVALID_EMAIL",
  "FIELD_INVALID_URL",
  "FIELD_TOO_SHORT",
  "FIELD_TOO_LONG",
  "FIELD_TOO_FEW",
  "FIELD_TOO_MANY",
  "FIELD_MINIMUM",
  "FIELD_MAXIMUM",
  "MAILGUN_DOMAIN_MISMATCH",
  "PROVIDER_IDENTITY_MISSING",
  "INVALID_MESSAGE",
  "NO_ELIGIBLE_ROUTE",
  "UNSUPPORTED_MESSAGE_CAPABILITY",
  "SEND_DEADLINE_EXCEEDED",
  "INVALID_SENSITIVE_RETENTION",
  "SENDER_NOT_AUTHORIZED",
  "INVALID_RETRY_TARGET",
  "RETRY_NOT_ALLOWED",
  "FILE_SIZE_INVALID",
  "FILE_NAME_INVALID",
  "FILE_TYPE_INVALID",
  "FILE_DOMAIN_UNAUTHORIZED",
  "FILE_DOMAIN_AUTH_CHANGED",
  "ATTACHMENTS_TOO_LARGE",
  "FILE_UPLOAD_FAILED",
  "INBOUND_NOT_FOUND",
  "CALLBACK_DELIVERY_NOT_FOUND",
  "ATTACHMENT_UNAVAILABLE",
] as const;
export type AdminErrorCode = (typeof adminErrorCodes)[number];
export type AdminErrorIssue = {
  code: AdminErrorCode;
  params?: Record<string, string | number>;
};
export type AdminErrorResponse = {
  error: AdminErrorIssue;
  fields?: Record<string, AdminErrorIssue>;
};

export function isAdminErrorCode(value: unknown): value is AdminErrorCode {
  return (
    typeof value === "string" &&
    (adminErrorCodes as readonly string[]).includes(value)
  );
}

/** Treat malformed or unknown API responses as a generic failure. */
export function parseAdminError(value: unknown): AdminErrorResponse {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { error: { code: "UNEXPECTED" } };
  const payload = value as { error?: unknown; fields?: unknown };
  const parseIssue = (input: unknown): AdminErrorIssue | null => {
    if (!input || typeof input !== "object" || Array.isArray(input))
      return null;
    const candidate = input as { code?: unknown; params?: unknown };
    if (!isAdminErrorCode(candidate.code)) return null;
    const params =
      candidate.params &&
      typeof candidate.params === "object" &&
      !Array.isArray(candidate.params)
        ? Object.fromEntries(
            Object.entries(candidate.params).filter(
              (entry): entry is [string, string | number] =>
                typeof entry[1] === "string" ||
                (typeof entry[1] === "number" && Number.isFinite(entry[1])),
            ),
          )
        : undefined;
    return {
      code: candidate.code,
      ...(params && Object.keys(params).length ? { params } : {}),
    };
  };
  const error = parseIssue(payload.error) ?? { code: "UNEXPECTED" };
  const fields: Record<string, AdminErrorIssue> = {};
  if (
    payload.fields &&
    typeof payload.fields === "object" &&
    !Array.isArray(payload.fields)
  ) {
    for (const [path, raw] of Object.entries(payload.fields)) {
      const issue = parseIssue(raw);
      if (issue) fields[path] = issue;
    }
  }
  return { error, ...(Object.keys(fields).length ? { fields } : {}) };
}
