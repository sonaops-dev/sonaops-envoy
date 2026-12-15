import type { CanonicalEvent, ProviderType } from "@/integrations/providers/contracts";
import type { DeliveryStateEvent, MessageContent } from "../contracts";
import type { MessageRepository } from "./ports/message";
import type { EventsRepository } from "./ports/events";
import type { RoutingRepository } from "./ports/routing";
import type { ManagementRepository } from "./ports/management";
export type { MessageRepository } from "./ports/message";
export type { EventsRepository } from "./ports/events";
export type { RoutingRepository } from "./ports/routing";
export type { ManagementRepository } from "./ports/management";
export type { RepositoryResult, InitialRecipient } from "./ports/shared";

export interface OutboundRepositories {
  management: ManagementRepository;
  message: MessageRepository;
  events: EventsRepository;
  routing: RoutingRepository;

  authorizedDomain(identity: {
    serviceId: string;
  }, email: string): Promise<string | null>;

  resolveOutboundAttachments(serviceId: string, attachments: import("@/lib/contracts").CreateMessageInput["attachments"], domainId: string): Promise<import("../contracts").StoredAttachment[]>;
}

export interface EventOperations {
  applyDeliveryEvent(repositories: OutboundRepositories, deliveryId: string, event: DeliveryStateEvent, sourceKey: string, options?: {
    rawEventId?: string | null;
    attemptId?: string;
    forceLifecycle?: boolean;
    providerEvent?: boolean;
    projectLifecycle?: boolean;
  }): Promise<boolean>;

  applySubmissionEvent(repositories: OutboundRepositories, submissionId: string, event: DeliveryStateEvent, sourceKey: string, attemptId?: string, rawEventId?: string | null): Promise<boolean>;
}

export interface MessageOperations {
  createSubmission(repositories: OutboundRepositories, messageId: string, deliveryIds: string[]): Promise<string | null>;

  isSuppressed(repositories: OutboundRepositories, serviceId: string, email: string, listId?: string): Promise<boolean>;

  suppression(repositories: OutboundRepositories, serviceId: string, email: string, listId?: string): Promise<Record<string, unknown> | null>;

  suppressionEvidence(value: Record<string, unknown> | null): import("@/contracts/mail-diagnostics").DiagnosticEvidence;
}

export interface OutboundDependencies {
  unitOfWork: import("@/platform/transactions").UnitOfWork<OutboundRepositories>;
  repositories: OutboundRepositories;
  providerEvents: {
    decode(raw: import("../contracts").RawProviderReceipt): Promise<{
      events: CanonicalEvent[];
      receiveInbound(): Promise<boolean>;
    }>;
    isTerminal(error: unknown): boolean;
  };
  events: EventOperations;
  messages: MessageOperations;

  payloadDigest(value: string, context: string, keyVersion?: string): {
    digest: string;
    keyVersion: string;
  };

  providerCapabilities(type: ProviderType): import("@/integrations/providers/contracts").ProviderCapabilities;

  persistedContent(content: MessageContent): MessageContent;

  sendingContent(content: MessageContent): MessageContent;
}
