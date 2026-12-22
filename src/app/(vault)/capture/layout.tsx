import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export default function CaptureLayout({ children }: { children: ReactNode }) {
  if (
    process.env.SELAHKEEP_CAPTURE_ENABLED !== "true" ||
    process.env.AUTH_API_KEYS_ENABLED !== "true"
  )
    notFound();
  return children;
}
