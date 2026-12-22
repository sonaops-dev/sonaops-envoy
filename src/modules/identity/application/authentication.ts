import { READER_KEY_PREFIX, type ServiceIdentity } from "../contracts";

export type AuthenticatedCredential = {
  credentialId: string;
  serviceId: string;
  serviceName: string;
  suppressionManagement: boolean
};

export interface CredentialRepository {
  findActiveCredential(keyHash: string): Promise<AuthenticatedCredential | null>;

  recordUsage(credentialId: string): Promise<void>;
}

export function createServiceAuthenticator(repository: CredentialRepository, dependencies: {
  hashKey: (key: string) => string;
  requestsPerMinute: number;
  reportUsageFailure: (error: unknown) => void
}) {
  return async function authenticateServiceKey(key: string): Promise<ServiceIdentity | null> {
    if (key.length < 12 || key.length > 256) return null;
    const credential = await repository.findActiveCredential(dependencies.hashKey(key));
    if (!credential) return null;
    void repository.recordUsage(credential.credentialId).catch(dependencies.reportUsageFailure);
    // The full bearer, including scope and service binding, was authenticated by its digest.
    const reader = key.startsWith(READER_KEY_PREFIX);
    if (reader && !key.endsWith("." + credential.serviceId)) return null;
    return {
      scope: reader ? "reader" : "service",
      serviceId: credential.serviceId,
      serviceName: credential.serviceName,
      suppressionManagement: !reader && credential.suppressionManagement,
      rateLimitPerMinute: dependencies.requestsPerMinute,
    };
  };
}
