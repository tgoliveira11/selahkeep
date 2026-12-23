import { getLoginTwoFactorInitialUsernameEmail } from "@tgoliveira/secure-auth/next";
import { LoginTwoFactorPage } from "@tgoliveira/secure-auth/react";
import { secureAuth } from "@/lib/secure-auth";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  // OAuth must use the pending SessionProvider identity, never a stale credentials draft.
  if (params.mode !== "credentials") {
    return <LoginTwoFactorPage mode="oauth" />;
  }

  const initialUsernameEmail = await getLoginTwoFactorInitialUsernameEmail(
    secureAuth.getServices
  );
  return <LoginTwoFactorPage mode="credentials" initialUsernameEmail={initialUsernameEmail} />;
}
