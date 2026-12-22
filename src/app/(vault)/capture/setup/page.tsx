import { AuthenticatedPage } from "@/components/layout/authenticated-page";
import { CaptureSetupGuide } from "@/features/capture/setup-guide";

export default function SetupPage() {
  return (
    <AuthenticatedPage width="settings">
      <CaptureSetupGuide />
    </AuthenticatedPage>
  );
}
