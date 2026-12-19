import { AdminNav } from "@/components/admin-nav";
import { getVaultAdminConfig } from "@/lib/env/vault-from-env";
import { ensureAdminBootstrapAccess } from "@/lib/secure-auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await ensureAdminBootstrapAccess();

  const { basePath: vaultAdminPath } = getVaultAdminConfig();

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <AdminNav vaultAdminBase={vaultAdminPath} />
      <main className="mx-auto max-w-[1000px] px-6 py-8">{children}</main>
    </div>
  );
}
