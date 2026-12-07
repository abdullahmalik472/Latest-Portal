// Route group (portal): every page under /dashboard shares this layout. The "(portal)" folder name
// groups routes without appearing in the URL.
//
// A Server Component: it runs on the server for each request, BEFORE any page HTML is sent.
// Middleware already checked a cookie exists; here the backend confirms the session is valid.
// The verified user is handed to the client-side AuthProvider, so the browser never shows a
// "checking who you are" spinner.
import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { AuthProvider } from "@/lib/auth";
import { getSession } from "@/lib/server/backend";

export default async function PortalLayout({ children }) {
  const session = await getSession();
  if (!session) redirect("/");

  return (
    <AuthProvider initial={session}>
      <Shell>{children}</Shell>
    </AuthProvider>
  );
}
