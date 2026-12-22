import type { ServiceIdentity } from "../contracts";

export type AuthenticatedCredential = {
  credentialId: string;
  serviceId: string;
  serviceName: string;
};

export interface CredentialRepository {
  findActiveCredential(keyHash: string): Promise<AuthenticatedCredential | null>;

  recordUsage(credentialId: string): Promise<void>;
}

export function createServiceAuthenticator(
  repository: CredentialRepository,
  dependencies: {
    hashKey: (key: string) => string;
    requestsPerMinute: number;
    reportUsageFailure: (error: unknown) => void;
  },
) {
  return async function authenticateServiceKey(key: string): Promise<ServiceIdentity | null> {
    if (!/^[A-Za-z0-9_-]{12,256}$/.test(key)) return null;
    const credential = await repository.findActiveCredential(dependencies.hashKey(key));
    if (!credential) return null;
    void repository.recordUsage(credential.credentialId).catch(dependencies.reportUsageFailure);
    return {
      serviceId: credential.serviceId,
      serviceName: credential.serviceName,
      rateLimitPerMinute: dependencies.requestsPerMinute,
    };
  };
}
