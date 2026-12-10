import { HTTPException } from 'hono/http-exception'
import type { ErrorHandler } from 'hono'
import type { OpenAPIHonoOptions } from '@hono/zod-openapi'

import type { AppEnv } from '../../middleware/auth.middleware.ts'

type CodedError = Error & { code?: string; cause?: unknown }

/**
 * Drizzle v1 wraps driver failures in `DrizzleQueryError`, so the SQLite error
 * code and message live on the `cause` chain instead of the thrown error.
 */
function findSqliteError(error: unknown): CodedError | undefined {
  const seen = new Set<unknown>()
  let current = error

  while (current instanceof Error && !seen.has(current)) {
    seen.add(current)

    const code = (current as CodedError).code

    if (
      (typeof code === 'string' && code.startsWith('SQLITE_')) ||
      current.message.includes('constraint failed')
    ) {
      return current as CodedError
    }

    current = (current as CodedError).cause
  }

  return undefined
}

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

  // SQLite constraint violations (thrown by better-sqlite3 and wrapped by
  // Drizzle v1 in a DrizzleQueryError).
  const sqliteError = findSqliteError(err);
  if (sqliteError) {
    if (
      sqliteError.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      sqliteError.code === "SQLITE_CONSTRAINT_PRIMARYKEY" ||
      sqliteError.message.includes("UNIQUE constraint failed")
    ) {
      const column = sqliteError.message.split(":").pop()?.trim().split(".").pop();
      return c.json(
        { message: column === "email" ? "Email already exists" : "Resource already exists" },
        409
      );
    }
    if (
      sqliteError.code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
      sqliteError.message.includes("FOREIGN KEY constraint failed")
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
