"use client";
// Client component: the data arrives as props from the server (no fetching here); the client part
// is only the interaction - which org's member list is open.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Building2, GraduationCap, Mail, Presentation } from "lucide-react";
import { Badge, Modal, RoleBadge } from "@/components/ui";

// The MySQL backend sends `members` (real count) and only the newest members in `users`;
// the Supabase backend still sends every member, so fall back to the list length there.
const memberCount = (o) => o.members ?? o.users.length;

export function OrgGrid({ orgs }) {
  const [openId, setOpenId] = useState(null);
  const open = orgs.find((o) => o.id === openId);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {orgs.map((o, i) => (
          <button
            key={o.id}
            onClick={() => setOpenId(o.id)}
            style={{ animationDelay: `${i * 80}ms` }}
            className="glass glass-hover animate-rise p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Building2 className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden /> {o.name}
              </div>
              <Badge className="shrink-0 border-violet-400/30 bg-violet-500/10 text-violet-600 dark:text-violet-300">{memberCount(o)} members</Badge>
            </div>
            <div className="mt-4 flex gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1" title="Students"><GraduationCap className="h-4 w-4" aria-hidden /> {o.students}</span>
              <span className="inline-flex items-center gap-1" title="Teachers"><Presentation className="h-4 w-4" aria-hidden /> {o.teachers}</span>
              <span className="inline-flex items-center gap-1" title="Courses"><BookOpen className="h-4 w-4" aria-hidden /> {o.courses}</span>
            </div>
          </button>
        ))}
      </div>

      {open && (
        <Modal title={open.name} icon={Building2} onClose={() => setOpenId(null)} wide>
          <ul className="space-y-2">
            {open.users.length === 0 && <li className="text-center text-muted-foreground/80">No members yet</li>}
            {open.users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/50 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{u.name}</div>
                  <div className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden /> {u.email}
                  </div>
                </div>
                <RoleBadge role={u.role} />
              </li>
            ))}
          </ul>
          {memberCount(open) > open.users.length && (
            <Link
              href={`/dashboard/users?org=${open.id}`}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:underline dark:text-violet-300"
            >
              Showing the newest {open.users.length} of {memberCount(open)}. See all members <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </Modal>
      )}
    </>
  );
}
