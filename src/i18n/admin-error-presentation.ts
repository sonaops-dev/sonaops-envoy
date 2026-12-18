import type { useTranslations } from "next-intl";
import {
  parseAdminError,
  type AdminErrorIssue,
  type AdminErrorResponse,
} from "@/contracts/admin-errors";

type Translator = ReturnType<typeof useTranslations<never>>;

export class AdminActionError extends Error {
  readonly issue: AdminErrorIssue;
  readonly fields: Record<string, AdminErrorIssue>;
  constructor(response: AdminErrorResponse) {
    super(response.error.code);
    this.issue = response.error;
    this.fields = response.fields ?? {};
  }
  static fromResponse(value: unknown) {
    return new AdminActionError(parseAdminError(value));
  }
}

export function localizeAdminIssue(
  issue: AdminErrorIssue,
  t: Translator,
): string {
  switch (issue.code) {
    case "SERVICE_NOT_FOUND":
      return t("errors.SERVICE_NOT_FOUND");
    case "CALLBACK_CONFIGURATION_CHANGED":
      return t("errors.CALLBACK_CONFIGURATION_CHANGED");
    case "CALLBACK_NOT_DEAD_LETTER":
      return t("errors.CALLBACK_NOT_DEAD_LETTER");
    case "CALLBACK_REQUIRES_ACTIVE_SERVICE":
      return t("errors.CALLBACK_REQUIRES_ACTIVE_SERVICE");
    case "CALLBACK_URL_REQUIRED":
      return t("errors.CALLBACK_URL_REQUIRED");
    case "CALLBACK_ENDPOINT_NOT_FOUND":
      return t("errors.CALLBACK_ENDPOINT_NOT_FOUND");
    case "CALLBACK_PAUSE_REQUIRED":
      return t("errors.CALLBACK_PAUSE_REQUIRED");
    case "CALLBACK_IN_FLIGHT":
      return t("errors.CALLBACK_IN_FLIGHT");
    case "CALLBACK_TEST_REQUIRES_ACTIVE_ENDPOINT":
      return t("errors.CALLBACK_TEST_REQUIRES_ACTIVE_ENDPOINT");
    case "MOCK_PROVIDER_RESTRICTED":
      return t("errors.MOCK_PROVIDER_RESTRICTED");
    case "PROVIDER_CREDENTIAL_CHANGED":
      return t("errors.PROVIDER_CREDENTIAL_CHANGED");
    case "PROVIDER_ACCOUNT_NOT_FOUND":
      return t("errors.PROVIDER_ACCOUNT_NOT_FOUND");
    case "WEBHOOK_ENDPOINT_NOT_FOUND":
      return t("errors.WEBHOOK_ENDPOINT_NOT_FOUND");
    case "INBOUND_SOURCE_NOT_FOUND":
      return t("errors.INBOUND_SOURCE_NOT_FOUND");
    case "PROVIDER_IDENTITY_CHANGED_DURING_REGISTRATION":
      return t("errors.PROVIDER_IDENTITY_CHANGED_DURING_REGISTRATION");
    case "DOMAIN_NOT_FOUND":
      return t("errors.DOMAIN_NOT_FOUND");
    case "PROVIDER_IDENTITY_NOT_FOUND":
      return t("errors.PROVIDER_IDENTITY_NOT_FOUND");
    case "PROVIDER_IDENTITY_DISABLED":
      return t("errors.PROVIDER_IDENTITY_DISABLED");
    case "PROVIDER_IDENTITY_EXTERNALLY_MANAGED":
      return t("errors.PROVIDER_IDENTITY_EXTERNALLY_MANAGED");
    case "PROVIDER_DOMAIN_ID_MISSING":
      return t("errors.PROVIDER_DOMAIN_ID_MISSING");
    case "PROVIDER_IDENTITY_CHANGED_DURING_REFRESH":
      return t("errors.PROVIDER_IDENTITY_CHANGED_DURING_REFRESH");
    case "PROVIDER_IDENTITY_CHANGED":
      return t("errors.PROVIDER_IDENTITY_CHANGED");
    case "PROVIDER_VERIFY_EXTERNALLY":
      return t("errors.PROVIDER_VERIFY_EXTERNALLY");
    case "DOMAIN_REFERENCED":
      return t("errors.DOMAIN_REFERENCED");
    case "PROVIDER_IDENTITY_REFERENCED":
      return t("errors.PROVIDER_IDENTITY_REFERENCED");
    case "ACTIVE_CREDENTIAL_NOT_FOUND":
      return t("errors.ACTIVE_CREDENTIAL_NOT_FOUND");
    case "DOMAIN_REGISTRATION_REQUIRED":
      return t("errors.DOMAIN_REGISTRATION_REQUIRED");
    case "IDENTITY_DOMAIN_MISMATCH":
      return t("errors.IDENTITY_DOMAIN_MISMATCH");
    case "ACTIVE_SERVICE_REQUIRED":
      return t("errors.ACTIVE_SERVICE_REQUIRED");
    case "RAW_EVENT_UNAVAILABLE":
      return t("errors.RAW_EVENT_UNAVAILABLE");
    case "RAW_EVENT_TERMINATION_NOT_ALLOWED":
      return t("errors.RAW_EVENT_TERMINATION_NOT_ALLOWED");
    case "INBOUND_COPY_ACTIVE":
      return t("errors.INBOUND_COPY_ACTIVE");
    case "SELECTED_SERVICE_UNAVAILABLE":
      return t("errors.SELECTED_SERVICE_UNAVAILABLE");
    case "CALLBACK_SECRET_CANNOT_BE_SUPPLIED":
      return t("errors.CALLBACK_SECRET_CANNOT_BE_SUPPLIED");
    case "UNAUTHORIZED":
      return t("errors.UNAUTHORIZED");
    case "RATE_LIMITED":
      return t("errors.RATE_LIMITED");
    case "AUTH_UNAVAILABLE":
      return t("errors.AUTH_UNAVAILABLE");
    case "DUPLICATE_CONFIGURATION":
      return t("errors.DUPLICATE_CONFIGURATION");
    case "DATABASE_UNAVAILABLE":
      return t("errors.DATABASE_UNAVAILABLE");
    case "UNEXPECTED":
      return t("errors.UNEXPECTED");
    case "STALE_CONFIGURATION":
      return t("errors.STALE_CONFIGURATION");
    case "IDEMPOTENCY_CONFLICT":
      return t("errors.IDEMPOTENCY_CONFLICT");
    case "DUPLICATE_RISK":
      return t("errors.DUPLICATE_RISK");
    case "BODY_TOO_LARGE":
      return t("errors.BODY_TOO_LARGE");
    case "INVALID_JSON":
      return t("errors.INVALID_JSON");
    case "VALIDATION_FAILED":
      return t("errors.VALIDATION_FAILED");
    case "FIELD_REQUIRED":
      return t("errors.FIELD_REQUIRED");
    case "FIELD_BINDING_REQUIRED":
      return t("errors.FIELD_BINDING_REQUIRED");
    case "FIELD_DOMAIN_DUPLICATE":
      return t("errors.FIELD_DOMAIN_DUPLICATE");
    case "FIELD_SUPPRESSION_GLOBAL":
      return t("errors.FIELD_SUPPRESSION_GLOBAL");
    case "FIELD_SUPPRESSION_SERVICE":
      return t("errors.FIELD_SUPPRESSION_SERVICE");
    case "FIELD_SUPPRESSION_LIST":
      return t("errors.FIELD_SUPPRESSION_LIST");
    case "FIELD_INVALID":
      return t("errors.FIELD_INVALID");
    case "FIELD_INVALID_EMAIL":
      return t("errors.FIELD_INVALID_EMAIL");
    case "FIELD_INVALID_URL":
      return t("errors.FIELD_INVALID_URL");
    case "FIELD_TOO_SHORT":
      return t("errors.FIELD_TOO_SHORT", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FIELD_TOO_LONG":
      return t("errors.FIELD_TOO_LONG", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FIELD_TOO_FEW":
      return t("errors.FIELD_TOO_FEW", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FIELD_TOO_MANY":
      return t("errors.FIELD_TOO_MANY", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FIELD_MINIMUM":
      return t("errors.FIELD_MINIMUM", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FIELD_MAXIMUM":
      return t("errors.FIELD_MAXIMUM", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "MAILGUN_DOMAIN_MISMATCH":
      return t("errors.MAILGUN_DOMAIN_MISMATCH", {
        domain: String(issue.params?.domain ?? ""),
      });
    case "PROVIDER_IDENTITY_MISSING":
      return t("errors.PROVIDER_IDENTITY_MISSING");
    case "INVALID_MESSAGE":
      return t("errors.INVALID_MESSAGE");
    case "NO_ELIGIBLE_ROUTE":
      return t("errors.NO_ELIGIBLE_ROUTE");
    case "UNSUPPORTED_MESSAGE_CAPABILITY":
      return t("errors.UNSUPPORTED_MESSAGE_CAPABILITY");
    case "SEND_DEADLINE_EXCEEDED":
      return t("errors.SEND_DEADLINE_EXCEEDED");
    case "INVALID_SENSITIVE_RETENTION":
      return t("errors.INVALID_SENSITIVE_RETENTION");
    case "SENDER_NOT_AUTHORIZED":
      return t("errors.SENDER_NOT_AUTHORIZED");
    case "INVALID_RETRY_TARGET":
      return t("errors.INVALID_RETRY_TARGET");
    case "RETRY_NOT_ALLOWED":
      return t("errors.RETRY_NOT_ALLOWED");
    case "FILE_SIZE_INVALID":
      return t("errors.FILE_SIZE_INVALID", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FILE_NAME_INVALID":
      return t("errors.FILE_NAME_INVALID");
    case "FILE_TYPE_INVALID":
      return t("errors.FILE_TYPE_INVALID");
    case "FILE_DOMAIN_UNAUTHORIZED":
      return t("errors.FILE_DOMAIN_UNAUTHORIZED");
    case "FILE_DOMAIN_AUTH_CHANGED":
      return t("errors.FILE_DOMAIN_AUTH_CHANGED");
    case "ATTACHMENTS_TOO_LARGE":
      return t("errors.ATTACHMENTS_TOO_LARGE", {
        limit: Number(issue.params?.limit ?? 0),
      });
    case "FILE_UPLOAD_FAILED":
      return t("errors.FILE_UPLOAD_FAILED");
    case "INBOUND_NOT_FOUND":
      return t("errors.INBOUND_NOT_FOUND");
    case "CALLBACK_DELIVERY_NOT_FOUND":
      return t("errors.CALLBACK_DELIVERY_NOT_FOUND");
    case "ATTACHMENT_UNAVAILABLE":
      return t("errors.ATTACHMENT_UNAVAILABLE");
  }
}

export function adminErrorMessage(error: unknown, t: Translator): string {
  return localizeAdminIssue(
    error instanceof AdminActionError ? error.issue : { code: "UNEXPECTED" },
    t,
  );
}

export function adminFieldMessages(
  error: AdminActionError,
  t: Translator,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(error.fields).map(([path, issue]) => [
      path,
      localizeAdminIssue(issue, t),
    ]),
  );
}
