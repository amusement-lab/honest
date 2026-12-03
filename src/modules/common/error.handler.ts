import { HTTPException } from 'hono/http-exception'
import type { ErrorHandler } from 'hono'
import type { OpenAPIHonoOptions } from '@hono/zod-openapi'

import type { AppEnv } from '../../middleware/auth.middleware.ts'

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
export const handleError: ErrorHandler<AppEnv> = (err, c) => {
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

  // Anything that reaches this point is a bug or an infrastructure failure.
  // Without this line production 500s are completely silent.
  console.error({
    level: "error",
    time: new Date().toISOString(),
    method: c.req.method,
    path: c.req.path,
    err,
  });

  return c.json({ message: "Internal Server Error" }, 500);
}
