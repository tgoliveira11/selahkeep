import { notFound } from "next/navigation";
import { CapturePage } from "@/features/capture/capture-page";

export default function Page() {
  if (
    process.env.SELAHKEEP_CAPTURE_ENABLED !== "true" ||
    process.env.AUTH_API_KEYS_ENABLED !== "true"
  )
    notFound();
  return <CapturePage />;
}
