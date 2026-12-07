// Pure display components: no state, no effects, no "use client". Server Components can render them
// directly (so their icons and markup never ship as JS), and client components can use them too.
import { AlertCircle, Database, GraduationCap, Inbox, Loader2, Presentation, ShieldCheck, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { CountUp } from "./count-up";

export const ROLE = {
  admin: { Icon: ShieldCheck, label: "Admin", cls: "border-amber-400/30 bg-amber-400/10 text-amber-600 dark:text-amber-300" },
  teacher: { Icon: Presentation, label: "Teacher", cls: "border-cyan-400/30 bg-cyan-400/10 text-cyan-600 dark:text-cyan-300" },
  student: { Icon: GraduationCap, label: "Student", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-600 dark:text-emerald-300" },
};

export const DBS = {
  mysql: { label: "MySQL", Icon: Database },
  supabase: { label: "Supabase", Icon: Zap },
};

const TONES = {
  violet: "from-violet-500 to-indigo-500",
  cyan: "from-cyan-400 to-sky-500",
  emerald: "from-emerald-400 to-teal-500",
  amber: "from-amber-400 to-orange-500",
  rose: "from-rose-400 to-pink-500",
};

export function Badge({ children, className }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", className)}>{children}</span>;
}

export function RoleBadge({ role }) {
  const r = ROLE[role] ?? ROLE.student;
  return <Badge className={r.cls}><r.Icon className="h-3.5 w-3.5" aria-hidden /> {r.label}</Badge>;
}

export function DbBadge({ db }) {
  const d = DBS[db];
  return <Badge className="border-violet-400/30 bg-violet-500/10 text-violet-600 dark:text-violet-300"><d.Icon className="h-3.5 w-3.5" aria-hidden /> {d.label}</Badge>;
}

/** Label + control. error: message shown under the control (react-hook-form / server action field errors). */
export function Field({ label, icon: Icon, error, children }) {
  return (
    <label className="block animate-rise space-y-1.5">
      <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />} {label}
      </span>
      {children}
      {error && <span role="alert" className="block text-xs text-rose-600 dark:text-rose-300">{error}</span>}
    </label>
  );
}

export function StatCard({ icon: Icon, label, value, tone = "violet", delay = 0 }) {
  return (
    <div style={{ animationDelay: `${delay}ms` }} className="glass glass-hover group animate-rise p-5 text-left">
      <div className={`mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br ${TONES[tone]} text-white shadow-lg transition group-hover:rotate-6 group-hover:scale-110`}>
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 truncate text-2xl font-bold">{typeof value === "number" ? <CountUp to={value} /> : value}</div>
    </div>
  );
}

export const statGrid = (count) => cn("grid gap-4 sm:grid-cols-2", count === 5 ? "lg:grid-cols-3" : "lg:grid-cols-4");

export function StatSkeleton({ count = 4 }) {
  return (
    <div className={statGrid(count)} aria-busy="true" aria-label="Loading statistics">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass h-[148px] animate-pulse p-5">
          <div className="mb-4 h-11 w-11 rounded-xl bg-muted" />
          <div className="h-3 w-24 rounded bg-muted" />
          <div className="mt-3 h-6 w-16 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function CardsSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass h-[92px] animate-pulse p-4">
          <div className="h-4 w-40 rounded bg-muted" />
          <div className="mt-3 h-3 w-24 rounded bg-muted" />
          <div className="mt-2 h-3 w-20 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 5 }) {
  return (
    <div className="glass animate-pulse p-4" aria-busy="true" aria-label="Loading">
      <div className="mb-4 h-3 w-1/3 rounded bg-muted" />
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 border-b border-border/60 py-3 last:border-0">
          {Array.from({ length: cols }, (_, c) => <div key={c} className="h-3 flex-1 rounded bg-muted" />)}
        </div>
      ))}
    </div>
  );
}

export function ErrorNote({ children, action }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex animate-rise items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-300">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, children }) {
  return (
    <div className="glass flex flex-col items-center gap-2 p-8 text-center text-muted-foreground/80">
      <Icon className="h-6 w-6" aria-hidden />
      {children}
    </div>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cn("h-6 w-6 animate-spin text-violet-600 dark:text-violet-400", className)} aria-label="Loading" />;
}

export function Loader() {
  return (
    <div className="grid min-h-screen place-items-center">
      <Spinner className="h-10 w-10" />
    </div>
  );
}
