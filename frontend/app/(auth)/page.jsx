// Login / sign-up page: ISR (Incremental Static Regeneration).
//
// The page reads no cookies, so Next.js renders it at build time (static) and serves that HTML to
// everyone. `revalidate` makes it incremental: after 5 minutes the next visitor still gets the
// cached page instantly, while Next.js re-renders it in the background with fresh org names.
// Creating an organization calls revalidateTag("orgs") (dashboard/actions.js), which refreshes it
// immediately instead of waiting.
import AuthForm from "@/components/AuthForm";
import { getPublicOrgs } from "@/lib/server/data";

export const revalidate = 300; // seconds

export default async function LoginPage() {
  return <AuthForm initialOrgs={await getPublicOrgs()} />;
}
