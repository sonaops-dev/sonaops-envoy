export const WORKER_GROUPS = ["delivery", "events", "callbacks", "attachments", "reconciliation", "maintenance", "reader"] as const;
export type WorkerGroup = typeof WORKER_GROUPS[number];

export function configuredWorkerGroups(value = process.env.WORKER_GROUPS): WorkerGroup[] {
  if (value === undefined) return [...WORKER_GROUPS];
  const groups = value.split(",").map(group => group.trim());
  if (!groups.length || groups.some(group => !WORKER_GROUPS.includes(group as WorkerGroup)) || new Set(groups).size !== groups.length)
    throw new Error("WORKER_GROUPS must be unique comma-separated worker group names");
  return groups as WorkerGroup[];
}
