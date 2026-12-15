import { describe, expect, it } from "vitest";
import { configuredWorkerGroups, WORKER_GROUPS } from "@/platform/worker-groups";

describe("worker process assignments", () => {
  it("supports a full process and isolated maintenance or delivery workloads", () => {
    expect(configuredWorkerGroups()).toEqual([...WORKER_GROUPS]);
    expect(configuredWorkerGroups("maintenance")).toEqual(["maintenance"]);
    expect(configuredWorkerGroups("delivery, callbacks")).toEqual(["delivery", "callbacks"]);
  });
  it("rejects empty, unknown and repeated groups before workers start", () => {
    for (const value of ["", "delivery,", "delivery,delivery", "missing"])
      expect(() => configuredWorkerGroups(value)).toThrow("WORKER_GROUPS");
  });
});
