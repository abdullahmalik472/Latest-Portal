"use client";
// The users arrive as props from the server page (no fetching here). The client part is only what has to
// react to every keystroke: the search box and the role filter, applied to the list already in memory.
import { useMemo, useState } from "react";
import Link from "next/link";
import { GraduationCap, Presentation, Search, ShieldCheck, Users as UsersIcon, X } from "lucide-react";
import { RoleBadge } from "@/components/ui";
import { ago } from "@/lib/format";

const FILTERS = [["all", "All", UsersIcon], ["admin", "Admins", ShieldCheck], ["teacher", "Teachers", Presentation], ["student", "Students", GraduationCap]];

export function UsersTable({ users, orgName }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return users.filter((u) => (role === "all" || u.role === role) && `${u.name} ${u.email} ${u.orgName}`.toLowerCase().includes(needle));
  }, [users, role, q]);

  return (
    <>
      <p className="mb-6 text-muted-foreground">{shown.length} shown{users.length >= 1000 ? " (newest 1000)" : ""}</p>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/80" aria-hidden />
          <input className="field pl-9" placeholder="Search name, email, organization" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(([k, t, Icon]) => (
            <button
              key={k}
              onClick={() => setRole(k)}
              aria-pressed={role === k}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition ${role === k ? "bg-violet-500/80 text-white" : "bg-muted/50 text-muted-foreground hover:bg-muted"}`}
            >
              <Icon className="h-4 w-4" aria-hidden /> {t}
            </button>
          ))}
        </div>
        {orgName && (
          // A link, not state: the org filter lives in the URL (?org=), so the server loads only that org.
          <Link href="/dashboard/users" className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-1.5 text-sm text-violet-700 transition hover:bg-violet-500/20 dark:text-violet-300">
            {orgName} <X className="h-3.5 w-3.5" aria-label="Show all organizations" />
          </Link>
        )}
      </div>

      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{["Name", "Email", "Role", "Organization", "Reg no.", "Joined"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id} className="border-b border-border/60 transition last:border-0 hover:bg-muted/50">
                <td className="px-4 py-3 font-medium">{u.name}</td>
                <td className="px-4 py-3 text-foreground/80">{u.email}</td>
                <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                <td className="px-4 py-3 text-foreground/80">{u.orgName}</td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{u.reg}</td>
                {/* "5 min ago" is computed on the server and again in the browser; a minute may tick in between. */}
                <td className="px-4 py-3 text-muted-foreground" suppressHydrationWarning>{ago(u.createdAt)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground/80">No users match</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
