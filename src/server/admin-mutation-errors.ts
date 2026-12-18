import { validationIssue } from "@/contracts/admin-validation";
import {
  isAdminErrorCode,
  type AdminErrorCode,
  type AdminErrorIssue,
} from "@/contracts/admin-errors";
import { OperationError } from "@/contracts/operation-error";
import { IdentityMissingError } from "@/integrations/providers/contracts";
import { FileValidationError } from "@/modules/attachments/contracts";
import { ServiceConfigurationConflictError } from "@/modules/identity/contracts";
import {
  DuplicateRiskError,
  IdempotencyConflictError,
  MessageValidationError,
} from "@/modules/outbound/public";
import { z } from "zod";
import { BodyTooLargeError } from "./request-body";

export type AdminFailure = {
  status: number;
  error: AdminErrorIssue;
  fields?: Record<string, AdminErrorIssue>;
};

export class AdminFieldInputError extends Error {
  constructor(
    public readonly path: string,
    public readonly code: "FIELD_REQUIRED" | "FIELD_INVALID",
  ) {
    super(`${path}: ${code}`);
  }
}

/** PostgreSQL errors can be wrapped by Drizzle and by business transaction adapters. */
function databaseFailure(error: unknown) {
  const seen = new Set<object>();
  let current = error;
  let wrapped = false;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const candidate = current as {
      code?: unknown;
      name?: unknown;
      constructor?: { name?: unknown };
      query?: unknown;
      params?: unknown;
      cause?: unknown;
    };
    if (
      typeof candidate.code === "string" &&
      /^[0-9A-Z]{5}$/.test(candidate.code)
    )
      return { code: candidate.code, wrapped: true };
    if (
      candidate.name === "DrizzleQueryError" ||
      candidate.constructor?.name === "DrizzleQueryError" ||
      ("query" in candidate && "params" in candidate)
    )
      wrapped = true;
    current = candidate.cause;
  }
  return wrapped ? { code: null, wrapped: true } : null;
}

export function adminMutationFailure(error: unknown): AdminFailure {
  const database = databaseFailure(error);
  if (database) {
    const status =
      database.code === "23505"
        ? 409
        : database.code && /^(08|53|57)/.test(database.code)
          ? 503
          : 500;
    return {
      status,
      error: {
        code:
          status === 409
            ? "DUPLICATE_CONFIGURATION"
            : status === 503
              ? "DATABASE_UNAVAILABLE"
              : "UNEXPECTED",
      },
    };
  }
  if (error instanceof AdminFieldInputError)
    return {
      status: 422,
      error: { code: "VALIDATION_FAILED" },
      fields: { [error.path]: { code: error.code } },
    };
  if (error instanceof OperationError)
    return {
      status: 422,
      error: {
        code: error.code,
        ...(Object.keys(error.params).length ? { params: error.params } : {}),
      },
    };
  if (error instanceof FileValidationError)
    return {
      status: 422,
      error: {
        code: error.code,
        ...(Object.keys(error.params).length ? { params: error.params } : {}),
      },
    };
  if (error instanceof IdentityMissingError)
    return { status: 422, error: { code: "PROVIDER_IDENTITY_MISSING" } };
  if (error instanceof ServiceConfigurationConflictError)
    return { status: 409, error: { code: "STALE_CONFIGURATION" } };
  if (error instanceof IdempotencyConflictError)
    return { status: 409, error: { code: "IDEMPOTENCY_CONFLICT" } };
  if (error instanceof DuplicateRiskError)
    return { status: 409, error: { code: "DUPLICATE_RISK" } };
  if (error instanceof BodyTooLargeError)
    return { status: 413, error: { code: "BODY_TOO_LARGE" } };
  if (error instanceof SyntaxError)
    return { status: 400, error: { code: "INVALID_JSON" } };
  if (error instanceof z.ZodError)
    return {
      status: 422,
      error: { code: "VALIDATION_FAILED" },
      fields: Object.fromEntries(
        error.issues.map((issue) => [
          issue.path.join("."),
          validationIssue(issue),
        ]),
      ),
    };
  if (error instanceof MessageValidationError) {
    const code: AdminErrorCode = isAdminErrorCode(error.code)
      ? error.code
      : "INVALID_MESSAGE";
    return { status: 422, error: { code } };
  }
  return { status: 500, error: { code: "UNEXPECTED" } };
}
