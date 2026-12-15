import type { Diagnostic } from "../../domain/diagnostics";

export type RepositoryResult<Row> = {
  rows: Row[];
  rowCount: number | null;
};

export type InitialRecipient = {
  deliveryId: string;
  eventId: string;
  callbackId: string;
  outboxId: string;
  email: string;
  recipientName: string | null;
  role: "to" | "cc" | "bcc";
  diagnostic: Diagnostic | null;
  callbackPayload: import("@/contracts/callbacks").CallbackEvent | null;
};
