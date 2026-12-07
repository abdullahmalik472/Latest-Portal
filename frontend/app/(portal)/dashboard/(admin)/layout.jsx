// Nested route group (admin): /dashboard/users and /dashboard/reports. Admin-only pages share this
// server-side role check instead of each page checking on its own.
// getSession() is memoized per request, so this reuses the portal layout's backend call.
// UX only: the backend enforces roles on every API route anyway.
import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/backend";

export default async function AdminLayout({ children }) {
  const session = await getSession();
  if (session?.user.role !== "admin") redirect("/dashboard");
  return children;
}
