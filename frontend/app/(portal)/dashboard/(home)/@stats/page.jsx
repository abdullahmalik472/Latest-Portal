// @stats slot: an async Server Component. It awaits the data on the server and sends finished HTML.
// While it waits, Next.js shows ./loading.jsx in its place (loading.jsx = an automatic <Suspense>),
// and streams this HTML into the same response once it is ready. No client fetch, no useEffect.
import { BookOpen, Building2, GraduationCap, IdCard, Presentation } from "lucide-react";
import { StatCard, statGrid } from "@/components/ui/display";
import { requireSession } from "@/lib/server/backend";
import { getStats } from "@/lib/server/data";

export default async function StatsSlot() {
  // Both start at once; getSession() is already cached for this request.
  const [{ user }, s] = await Promise.all([requireSession(), getStats()]);

  const cards = {
    admin: [
      [GraduationCap, "Total students", s.students, "emerald"],
      [Presentation, "Total teachers", s.teachers, "cyan"],
      [BookOpen, "Total courses", s.courses, "violet"],
      [Building2, "Organizations", s.orgs, "rose"],
    ],
    teacher: [
      [GraduationCap, "Total students", s.students, "emerald"],
      [BookOpen, "Total courses", s.courses, "violet"],
      [Presentation, "Total teachers", s.teachers, "cyan"],
      [Building2, "Organization", user.orgName, "rose"],
      [IdCard, "Reg number", user.reg, "amber"],
    ],
    student: [
      [Presentation, "Total teachers", s.teachers, "cyan"],
      [BookOpen, "Total courses", s.courses, "violet"],
      [Building2, "Organization", user.orgName, "emerald"],
      [IdCard, "Reg number", user.reg, "amber"],
    ],
  }[user.role];

  return (
    <div className={statGrid(cards.length)}>
      {cards.map(([icon, label, value, tone], i) => (
        <StatCard key={label} icon={icon} label={label} value={value} tone={tone} delay={i * 80} />
      ))}
    </div>
  );
}
