import type { createRoutingService } from "./routing";

type ReconciliationDependencies =
  Pick<ReturnType<typeof createRoutingService>, "getAttemptForReconciliation" | "markReconciled">
  & {
  reconciler: {
    reconcile(attempt: {
      provider_account_id: string;
      external_message_id: string | null;
      request_fingerprint: string;
    }): Promise<"accepted" | "not_accepted" | "unknown" | "unavailable">;
  };
};

export function createReconciliationWorkflow(dependencies: ReconciliationDependencies) {
  return async function reconcileAttempt(attemptId: string): Promise<void> {
    const attempt = await dependencies.getAttemptForReconciliation(attemptId);
    if (!attempt || !["unknown", "reconciling"].includes(attempt.status))
      return;
    let outcome: "accepted" | "not_accepted" | "unknown" | "unavailable";
    try {
      outcome = await dependencies.reconciler.reconcile(attempt);
    } catch {
      outcome = "unknown";
    }
    // Persistence failure must be retried by the queue without discarding a definitive provider result.
    await dependencies.markReconciled(attempt.id, outcome);
  };
}
