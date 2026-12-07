// Layout of the dashboard home (/dashboard) with a PARALLEL ROUTE.
//
// Next.js passes every @folder next to this layout as a prop: @stats -> `stats`. Each slot is its own
// route segment with its own loading.jsx and error.jsx, so the stats can stream in, fail or retry
// independently of the page (`children`). The (home) route group keeps this layout off
// /dashboard/profile, /dashboard/users... which live outside it.
import { DashboardActions } from "@/components/dashboard/DashboardActions";
import { requireSession } from "@/lib/server/backend";

const SUBTITLE = {
  admin: "Full control over every organization, user and course.",
  teacher: "Manage your classes and keep an eye on your organization.",
  student: "Here is what's happening in your organization.",
};

export default async function DashboardHomeLayout({ children, stats }) {
  const { user } = await requireSession(); // memoized: the portal layout already asked the backend

  return (
    <>
      {/* Static part: no data to wait for, so it is in the very first chunk of HTML. */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="animate-rise">
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome,{" "}
            <span className="bg-gradient-to-r from-violet-600 to-cyan-600 bg-clip-text text-transparent dark:from-violet-400 dark:to-cyan-300">
              {user.name}
            </span>
          </h1>
          <p className="mt-1 text-muted-foreground">{SUBTITLE[user.role]}</p>
        </div>
        <DashboardActions role={user.role} />
      </div>
      {stats}
      {children}
    </>
  );
}
