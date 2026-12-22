import { redirect } from "next/navigation";
import { integrationsEnabled } from "@/lib/integrations/integrations-enabled";
import IntegrationsSettingsPage from "@/features/integrations/integrations-settings-page";

export default function Page() {
  if (!integrationsEnabled()) redirect("/settings/account");
  return <IntegrationsSettingsPage />;
}
