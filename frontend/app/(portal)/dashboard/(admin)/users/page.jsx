// /dashboard/users (admin): a Server Component. The heading renders at once; the table streams in
// inside <Suspense> when the backend answers. ?org=<id> narrows the list on the server (the org cards
// on the dashboard link here), while search and role filtering stay instant in the client table.
import { Suspense } from "react";
import { Users as UsersIcon } from "lucide-react";
import { UsersTable } from "@/components/dashboard/UsersTable";
import { TableSkeleton } from "@/components/ui/display";
import { getUsers } from "@/lib/server/data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Users({ orgId }) {
  const users = await getUsers({ orgId });
  return <UsersTable users={users} orgName={orgId ? (users[0]?.orgName ?? "This organization") : null} />;
}

export default function UsersPage({ searchParams }) {
  const orgId = UUID.test(searchParams?.org ?? "") ? searchParams.org : undefined; // ignore junk instead of a 400
  return (
    <div className="animate-rise">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <UsersIcon className="h-6 w-6 text-violet-600 dark:text-violet-300" aria-hidden /> All users
      </h1>
      {/* key: a different org is new content, so show the skeleton again instead of the old table. */}
      <Suspense key={orgId ?? "all"} fallback={<TableSkeleton />}>
        <Users orgId={orgId} />
      </Suspense>
    </div>
  );
}
