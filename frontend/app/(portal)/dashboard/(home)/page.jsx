// /dashboard main content: a Server Component. The role decides WHAT to load; each list sits in its
// own <Suspense>, so the heading appears at once and the cards stream in when their data arrives.
import { Suspense } from "react";
import { BookOpen, Building2 } from "lucide-react";
import { CourseList } from "@/components/dashboard/CourseList";
import { OrgGrid } from "@/components/dashboard/OrgGrid";
import { CardsSkeleton } from "@/components/ui/display";
import { requireSession } from "@/lib/server/backend";
import { getOrgDetails } from "@/lib/server/data";

function Section({ icon: Icon, title, hint, children }) {
  return (
    <section className="mt-10">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
        <Icon className="h-5 w-5 text-violet-600 dark:text-violet-300" aria-hidden /> {title}
      </h2>
      {hint && <p className="mb-4 text-sm text-muted-foreground/80">{hint}</p>}
      <div className={hint ? "" : "mt-4"}>{children}</div>
    </section>
  );
}

async function Orgs() {
  return <OrgGrid orgs={await getOrgDetails()} />;
}

export default async function DashboardPage() {
  const { user } = await requireSession();

  if (user.role === "admin") {
    return (
      <Section icon={Building2} title="Organizations" hint="Click a block to see its members.">
        <Suspense fallback={<CardsSkeleton count={3} />}>
          <Orgs />
        </Suspense>
      </Section>
    );
  }

  const mine = user.role === "teacher";
  return (
    <Section icon={BookOpen} title={mine ? "My courses" : "Courses in your organization"}>
      <Suspense fallback={<CardsSkeleton count={3} />}>
        <CourseList mine={mine} />
      </Suspense>
    </Section>
  );
}
