import type { Metadata, Viewport } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "./globals.css";
import { SecureAuthProviders } from "@/components/secure-auth-providers";
import { SkipLink } from "@/components/layout/skip-link";
import { ThemeInit } from "@/components/layout/theme-toggle";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/marketing/brand";
import { resolveAppBootstrap } from "@/lib/app-bootstrap";

/** Required so per-request CSP nonces from proxy.ts apply to Next.js inline scripts. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: PRODUCT_TAGLINE,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#5b3a8c",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const bootstrap = await resolveAppBootstrap();

  return (
    <html lang="en">
      <body className="relative min-h-screen antialiased">
        <ThemeInit />
        <SkipLink />
        <SecureAuthProviders bootstrap={bootstrap}>{children}</SecureAuthProviders>
      </body>
    </html>
  );
}
