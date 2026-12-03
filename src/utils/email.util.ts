/** Emails are compared case-insensitively, so store one canonical form. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
