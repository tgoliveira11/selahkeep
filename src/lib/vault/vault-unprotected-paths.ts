/** Authenticated routes that do not require an unlocked vault (no lock overlay). */
export const VAULT_UNPROTECTED_PATHS = ["/home", "/vault/unlock"] as const;

export function isVaultUnprotectedPath(pathname: string): boolean {
  // Setup creates the first vault. The protected gate would redirect it to itself.
  if (pathname === "/vault/setup") return true;
  return VAULT_UNPROTECTED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}
