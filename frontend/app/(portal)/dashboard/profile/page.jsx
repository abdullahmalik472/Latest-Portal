// /dashboard/profile: a Server Component. Everything shown is already in the session that the portal layout
// loaded for this request (getSession is memoized), so this page makes no backend call. Its only client JS is LocalTime.
import { Building2, Clock, Cookie, Database, Fingerprint, IdCard, Mail, ShieldCheck, User } from "lucide-react";
import { DBS, RoleBadge } from "@/components/ui/display";
import { LocalTime } from "@/components/ui/local-time";
import { requireSession } from "@/lib/server/backend";

function Row({ label, icon: Icon, children }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="h-4 w-4" aria-hidden /> {label}</span>
      <span className="break-all text-sm font-medium sm:max-w-[65%] sm:text-right">{children}</span>
    </div>
  );
}

export default async function ProfilePage() {
  const { user, session, db } = await requireSession();
  return (
    <div className="mx-auto max-w-2xl animate-rise space-y-6">
      <div className="glass flex items-center gap-4 p-6">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-400 text-2xl font-bold">
          {user.name[0]?.toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{user.name}</h1>
          <div className="mt-1"><RoleBadge role={user.role} /></div>
        </div>
      </div>

      <div className="glass p-6">
        <h2 className="mb-2 flex items-center gap-2 font-semibold"><User className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden /> Account</h2>
        <Row label="Email" icon={Mail}>{user.email}</Row>
        <Row label="Organization" icon={Building2}>{user.orgName}</Row>
        <Row label="Reg number" icon={IdCard}>{user.reg}</Row>
        <Row label="Database" icon={Database}>{DBS[db].label}</Row>
      </div>

      <div className="glass p-6">
        <h2 className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden /> Session</h2>
        <Row label="Session ID" icon={Fingerprint}><span className="font-mono text-xs">{session.id}</span></Row>
        <Row label="Signed in" icon={Clock}><LocalTime iso={session.createdAt} /></Row>
        <Row label="Expires" icon={Clock}><LocalTime iso={session.expiresAt} /></Row>
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-3 text-sm text-emerald-700/90 dark:text-emerald-200/90">
          <Cookie className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            Two <strong>HttpOnly, SameSite=Strict</strong> cookies hold your tokens, and scripts on this page cannot read either:
            a short-lived <strong>access token</strong> sent with every request, and a <strong>refresh token</strong> that is replaced
            each time it is used. Signing out revokes the refresh token on the server immediately; if an old refresh token is ever
            used twice, the whole session is ended.
          </p>
        </div>
      </div>
    </div>
  );
}
