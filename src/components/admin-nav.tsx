"use client";

import Link from "next/link";
import { useApplicationState } from "@/components/application-state-provider";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { Button, useUiPaths } from "@tgoliveira/secure-auth/react";
import {
  SECURE_AUTH_NAV_ITEMS,
  VAULT_NAV_ITEMS,
} from "@/lib/admin/admin-hub-links";

type NavItem = { suffix: string; label: string };

function NavSection({
  items,
  base,
  pathname,
}: {
  items: readonly NavItem[];
  base: string;
  pathname: string;
}) {
  return items.map(({ suffix, label }) => {
    const href = `${base}${suffix}`;
    const isActive =
      suffix === "" ? pathname === base : pathname.startsWith(href);
    return (
      <Link
        key={`${base}${suffix}`}
        href={href}
        className={`whitespace-nowrap rounded px-3 py-1.5 text-sm transition-colors ${
          isActive
            ? "bg-[var(--card-muted)] font-medium text-[var(--foreground)]"
            : "text-[var(--muted)] hover:text-[var(--foreground)]"
        }`}
      >
        {label}
      </Link>
    );
  });
}

export function AdminNav({ vaultAdminBase }: { vaultAdminBase: string }) {
  const { ownerId, adminAccess, features } = useApplicationState();
  const resolved = useUiPaths();
  const pathname = usePathname();
  const secureAuthBase = resolved.adminPanel ?? "/admin";

  return (
    <header className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--card)]">
      <div className="mx-auto flex max-w-[1000px] items-center gap-4 px-6 py-0">
        <Link
          href={secureAuthBase}
          className="flex shrink-0 items-center gap-2 py-3 text-sm font-semibold text-[var(--foreground)]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded bg-[var(--danger)] text-[10px] font-bold text-white">
            A
          </span>
          Admin
        </Link>
        <div className="h-5 w-px shrink-0 bg-[var(--border)]" />
        <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
          {ownerId && adminAccess && features.capture && (
            <>
              <Link
                href="/capture"
                prefetch={false}
                className="whitespace-nowrap rounded px-3 py-1.5 text-sm text-[var(--primary)] hover:text-[var(--foreground)]"
              >
                AI Capture
              </Link>
              <Link
                href={`${secureAuthBase}/capture`}
                prefetch={false}
                className="inline-flex whitespace-nowrap px-3 py-1.5 text-sm font-medium text-[var(--primary)] hover:underline"
              >
                Set up AI Capture
              </Link>
            </>
          )}
          <NavSection
            items={SECURE_AUTH_NAV_ITEMS}
            base={secureAuthBase}
            pathname={pathname}
          />
          <div className="mx-1 h-5 w-px shrink-0 bg-[var(--border)]" />
          <NavSection
            items={VAULT_NAV_ITEMS}
            base={vaultAdminBase}
            pathname={pathname}
          />
        </nav>
        <div className="flex shrink-0 items-center gap-3 py-2">
          <Link
            href={resolved.afterLogin}
            className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            ← App
          </Link>
          <Button
            variant="secondary"
            className="text-xs"
            onClick={() => signOut({ callbackUrl: resolved.login })}
          >
            Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}
