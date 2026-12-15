import type { RepositoryResult } from "./shared";

export interface ManagementRepository {
  recordAudit(input: {
    actor: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    details: Record<string, unknown>;
  }): Promise<RepositoryResult<Record<string, unknown>>>;

  findTestService(input: {
    serviceId: string;
  }): Promise<RepositoryResult<{
    service_id: string;
    service_name: string;
  }>>;
}
