import { z } from "zod";

const id = z.string().min(1);
const envelope = { id, apiVersion: z.literal("v1"), occurredAt: z.string().datetime() };
export const inboundReceivedEventSchema = z.object({
  ...envelope, type: z.literal("inbound.received"),
  data: z.object({ inboundMessageId: id, serviceId: id }).strict(),
}).strict();
const outboundData = { messageId: id, attemptId: id.optional() };
export const outboundCallbackTypes = ["email.queued", "email.submitting", "email.unknown", "email.accepted", "email.deferred", "email.delivered", "email.bounced", "email.failed", "email.opened", "email.clicked", "email.complained", "email.unsubscribed", "email.suppressed", "email.canceled"] as const;
export const callbackSubscriptionTypes = [...outboundCallbackTypes, "inbound.received", "service.permissions_changed"] as const;
export const outboundCallbackSchema = z.discriminatedUnion("scope", [
  z.object({ ...envelope, type: z.enum(outboundCallbackTypes), scope: z.literal("recipient"),
    data: z.object({ ...outboundData, deliveryId: id }).strict() }).strict(),
  z.object({ ...envelope, type: z.enum(outboundCallbackTypes), scope: z.literal("submission"),
    data: z.object({ ...outboundData, submissionId: id }).strict() }).strict(),
]);
export const permissionsChangedEventSchema = z.object({
  ...envelope, type: z.literal("service.permissions_changed"), data: z.object({ serviceId: id }).strict(),
}).strict();
export const endpointTestEventSchema = z.object({
  ...envelope, type: z.literal("endpoint.test"), data: z.object({ message: z.literal("Envoy callback endpoint test") }).strict(),
}).strict();
export const callbackEventSchema = z.union([outboundCallbackSchema, inboundReceivedEventSchema, permissionsChangedEventSchema, endpointTestEventSchema]);
export type CallbackEvent = z.infer<typeof callbackEventSchema>;

/** All producers validate the same event contract before persisting its immutable body. */
export function callbackEvent(event: CallbackEvent): CallbackEvent {
  return callbackEventSchema.parse(event);
}
