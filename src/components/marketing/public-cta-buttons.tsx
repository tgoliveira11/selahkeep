import Link from "next/link";

interface PublicCtaButtonsProps {
  className?: string;
}

/** Shared primary CTAs for public/marketing pages. */
export function PublicCtaButtons({ className }: PublicCtaButtonsProps) {
  return (
    <div
      className={
        className ??
        "flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center"
      }
    >
      <Link
        prefetch={false}
        href="/register"
        className="rounded-lg bg-[var(--primary-solid)] px-5 py-3 text-center font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)]"
      >
        Create account <span aria-hidden="true">→</span>
      </Link>
      <Link
        prefetch={false}
        href="/login"
        className="rounded-lg border border-[var(--border-2)] px-5 py-3 text-center font-semibold hover:bg-[var(--lilac)]"
      >
        Sign in
      </Link>
    </div>
  );
}
