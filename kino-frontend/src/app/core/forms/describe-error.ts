export interface ErrorBody {
  message?: string;
  fieldErrors?: { field: string; message: string }[] | null;
}

/**
 * Turns a failed HTTP call into a message for the user, preferring the backend's
 * ApiErrorDto validation details over a generic fallback.
 */
export function describeError(error: unknown, fallback: string): string {
  const body = (error as { error?: ErrorBody | null } | null)?.error;
  if (body?.fieldErrors?.length) {
    return body.fieldErrors.map(e => `${e.field}: ${e.message}`).join(', ');
  }
  if (body?.message) {
    return body.message;
  }
  return fallback;
}
