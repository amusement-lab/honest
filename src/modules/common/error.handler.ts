import { HTTPException } from 'hono/http-exception'
import type { ErrorHandler } from 'hono'
import type { OpenAPIHonoOptions } from '@hono/zod-openapi'

/**
 * Handles request-validation failures.
 * Passed to OpenAPIHono's `defaultHook` option.
 */
export const handleValidationError: NonNullable<OpenAPIHonoOptions<any>['defaultHook']> = (result, c) => {
  if (!result.success) {
    return c.json(
      { message: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ') },
      400
    )
  }
}

/**
 * Handles thrown exceptions: HTTPException, SQLite constraint violations,
 * and the 500 fallback.
 * Passed to `app.onError`.
 */
export const handleError: ErrorHandler = (err, c) => {
  if (err instanceof HTTPException) {
    return c.json({ message: err.message }, err.status);
  }

  // SQLite constraint violations (thrown by better-sqlite3)
  if (
    err instanceof Error &&
    ("code" in err || err.message.includes("UNIQUE constraint failed"))
  ) {
    const errorWithCode = err as Error & { code?: string };
    if (
      errorWithCode.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      errorWithCode.code === "SQLITE_CONSTRAINT_PRIMARYKEY" ||
      err.message.includes("UNIQUE constraint failed")
    ) {
      return c.json({ message: "Resource already exists" }, 409);
    }
    if (
      errorWithCode.code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
      err.message.includes("FOREIGN KEY constraint failed")
    ) {
      return c.json({ message: "Referenced resource not found" }, 400);
    }
  }

  return c.json({ message: "Internal Server Error" }, 500);
}
