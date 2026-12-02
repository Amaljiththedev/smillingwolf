/*
  Rules for a new password. WordPress checks the same ones (SWC_Auth::
  password_problem) and has the final say; these run first so people see
  mistakes without a round trip. Length over complexity rules: a long
  passphrase beats a short one with symbols.
*/

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;

/** Why this cannot be the new password, or null when it can. */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > MAX_PASSWORD) return `Use ${MAX_PASSWORD} characters or fewer.`;
  if (email && password.trim().toLowerCase() === email.trim().toLowerCase()) {
    return "Do not use your email address as your password.";
  }
  return null;
}
