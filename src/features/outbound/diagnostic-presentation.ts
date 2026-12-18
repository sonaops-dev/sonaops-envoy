import type {
  MailDiagnostic,
  RetryDisposition,
} from "@/contracts/mail-diagnostics";
import type { DeliveryStatus, EmailRecord } from "@/lib/types";
import type messages from "../../../messages/en-US.json";

type Reason = keyof typeof messages.diagnosticReason;
type DiagnosticCode = keyof typeof messages.diagnosticClass;
type DiagnosticTitle =
  | `diagnosticReason.${Reason}.title`
  | `diagnosticClass.${DiagnosticCode}.title`;
type DiagnosticAdvice =
  | `diagnosticReason.${Reason}.advice`
  | `diagnosticClass.${DiagnosticCode}.advice`;
type DiagnosticDetail =
  `diagnosticDetail.${keyof typeof messages.diagnosticDetail}`;
type DeliveryTitle = `deliveryState.${DeliveryStatus}.title`;
type DeliveryFollowUp = `deliveryState.${DeliveryStatus}.followUp`;
type RetryFollowUp = `retryState.${keyof typeof messages.retryState}`;

export function diagnosticPresentation(value: MailDiagnostic): {
  title: DiagnosticTitle;
  advice: DiagnosticAdvice;
  detail: DiagnosticDetail;
} {
  const prefix = value.reasonCode
    ? `diagnosticReason.${value.reasonCode}`
    : `diagnosticClass.${value.code}`;
  return {
    title: `${prefix}.title` as DiagnosticTitle,
    advice: `${prefix}.advice` as DiagnosticAdvice,
    detail: `diagnosticDetail.${value.detailAvailability}` as DiagnosticDetail,
  };
}

export function retryPresentation(value: RetryDisposition): RetryFollowUp {
  return value.owner === "PROVIDER"
    ? "retryState.provider"
    : value.action === "SCHEDULED"
      ? "retryState.scheduled"
      : value.action === "MANUAL_REVIEW"
        ? "retryState.manualReview"
        : "retryState.stopped";
}

type DeliveryPresentation = {
  title: DeliveryTitle | DiagnosticTitle;
  followUp: DeliveryFollowUp | DiagnosticAdvice | RetryFollowUp;
};

export function deliveryPresentation(
  value: Pick<EmailRecord, "status" | "diagnostic" | "transport">,
): DeliveryPresentation {
  if (value.diagnostic) {
    const { title, advice } = diagnosticPresentation(value.diagnostic);
    const retry = value.transport?.retryDisposition;
    return {
      title,
      followUp:
        retry && retry.action !== "STOPPED" ? retryPresentation(retry) : advice,
    };
  }
  const followUp =
    value.transport &&
    ["queued", "submitting", "accepted", "deferred", "unknown"].includes(
      value.status,
    )
      ? retryPresentation(value.transport.retryDisposition)
      : (`deliveryState.${value.status}.followUp` as DeliveryFollowUp);
  return {
    title: `deliveryState.${value.status}.title` as DeliveryTitle,
    followUp,
  };
}

const eventKeys = {
  queued: "event.queued",
  submitting: "event.submitting",
  accepted: "event.accepted",
  deferred: "event.deferred",
  delivered: "event.delivered",
  bounced: "event.bounced",
  failed: "event.failed",
  opened: "event.opened",
  clicked: "event.clicked",
  complained: "event.complained",
  unsubscribed: "event.unsubscribed",
  suppressed: "event.suppressed",
  canceled: "event.canceled",
  unknown: "event.unknown",
  identity_confirmed: "event.identity_confirmed",
} as const;

export function eventKey(type: string) {
  return Object.hasOwn(eventKeys, type)
    ? eventKeys[type as keyof typeof eventKeys]
    : null;
}
