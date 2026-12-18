import { isAdminErrorCode, type AdminErrorIssue } from "./admin-errors";
import { z } from "zod";

export function validationIssue(issue: z.core.$ZodIssue): AdminErrorIssue {
  if (issue.code === "custom" && isAdminErrorCode(issue.params?.errorCode)) {
    return { code: issue.params.errorCode };
  }
  if (issue.code === "invalid_format") {
    if (issue.format === "email") return { code: "FIELD_INVALID_EMAIL" };
    if (issue.format === "url") return { code: "FIELD_INVALID_URL" };
  }
  if (issue.code === "too_small" || issue.code === "too_big") {
    const lower = issue.code === "too_small";
    const limit = Number(lower ? issue.minimum : issue.maximum);
    if (Number.isFinite(limit)) {
      if (issue.origin === "string") {
        if (lower && limit === 1) return { code: "FIELD_REQUIRED" };
        return {
          code: lower ? "FIELD_TOO_SHORT" : "FIELD_TOO_LONG",
          params: { limit },
        };
      }
      if (issue.origin === "array" || issue.origin === "set")
        return {
          code: lower ? "FIELD_TOO_FEW" : "FIELD_TOO_MANY",
          params: { limit },
        };
      if (
        issue.origin === "number" ||
        issue.origin === "int" ||
        issue.origin === "bigint"
      )
        return {
          code: lower ? "FIELD_MINIMUM" : "FIELD_MAXIMUM",
          params: { limit },
        };
    }
  }
  return { code: "FIELD_INVALID" };
}
