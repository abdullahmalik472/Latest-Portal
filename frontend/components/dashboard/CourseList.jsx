// Async Server Component: fetches on the server and returns plain HTML (zero client JS for the list).
import { BookOpen, Building2, Presentation } from "lucide-react";
import { Empty } from "@/components/ui/display";
import { getCourses } from "@/lib/server/data";

export async function CourseList({ mine = false }) {
  const courses = await getCourses({ mine });
  if (courses.length === 0) return <Empty>No courses yet</Empty>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((c, i) => (
        <div key={c.id} style={{ animationDelay: `${i * 70}ms` }} className="glass glass-hover animate-rise p-4">
          <div className="flex items-center gap-2 font-semibold">
            <BookOpen className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden /> {c.title}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Presentation className="h-3.5 w-3.5" aria-hidden /> {c.teacherName}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground/80">
            <Building2 className="h-3.5 w-3.5" aria-hidden /> {c.orgName}
          </div>
        </div>
      ))}
    </div>
  );
}
