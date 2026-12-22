"use client";

import { useApplicationState } from "@/components/application-state-provider";
import { CaptureSetupGuide } from "@/features/capture/setup-guide";

export default function CaptureGuide() {
  const { ownerId, adminAccess, features } = useApplicationState();
  if (!ownerId || !adminAccess) return null;
  if (!features.capture) return <p role="status">AI Capture is disabled.</p>;
  return <CaptureSetupGuide />;
}
