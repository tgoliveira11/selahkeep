import { AdminOverviewPage } from "@/components/admin-overview-page";
import { getVaultAdminConfig } from "@/lib/env/vault-from-env";

export default function AdminPage() {
  const { basePath: vaultAdminBase } = getVaultAdminConfig();

  return (
    <AdminOverviewPage vaultAdminBase={vaultAdminBase} />
  );
}
