export class ServiceConfigurationConflictError extends Error {
  constructor() {
    super("This service was changed by another administrator. Close the editor, refresh, and review the latest configuration before saving.");
  }
}

export const READER_KEY_PREFIX = "ev_read_";
export type ServiceCredentialScope = "service" | "reader";

export type ServiceIdentity = {
  scope?: ServiceCredentialScope;
  serviceId: string;
  serviceName: string;
  rateLimitPerMinute: number;
  suppressionManagement?: boolean;
};
