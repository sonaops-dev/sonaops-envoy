export class ContentConflictError extends Error {
  constructor(public code: "CONTENT_BUSY" | "CONTENT_SHARED") {
    super(code);
  }
}
