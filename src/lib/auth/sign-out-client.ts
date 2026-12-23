"use client";

import { useSecureAuthUi } from "@tgoliveira/secure-auth/react/client";

export {
  defaultSignOutAccount as signOutAccount,
  useSecureAuthUi,
} from "@tgoliveira/secure-auth/react/client";

/** Configured post-logout destination (`auth.afterLogoutPath`), defaulting to the app home. */
export function useAfterLogoutPath(): string {
  return useSecureAuthUi()?.paths.afterLogout ?? "/";
}

// SecureAuth has already revoked the account session and signed out of NextAuth.
// A second signOut races the private route refresh and can restart autofill.
export function signedOutDestination(path: string, origin: string): string {
  try {
    const target = new URL(path, origin);
    if (target.origin !== origin || target.username || target.password ||
        /^\/login(?:\/|$)/i.test(target.pathname)) return "/";
    return target.href;
  } catch {
    return "/";
  }
}

export function redirectAfterSignOut(path: string) {
  window.location.replace(signedOutDestination(path, window.location.origin));
}
