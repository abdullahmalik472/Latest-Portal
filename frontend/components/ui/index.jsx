"use client";
// Client UI pieces (they use state/effects) + re-exports, so `import { X } from "@/components/ui"`
// keeps working in client components. Server Components import from "@/components/ui/display".
import { useEffect } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { ErrorNote } from "./display";

export { Button, buttonVariants } from "./button";
export { CountUp } from "./count-up";
export { Badge, CardsSkeleton, DBS, DbBadge, Empty, ErrorNote, Field, Loader, ROLE, RoleBadge, Spinner, StatCard, StatSkeleton, TableSkeleton, statGrid } from "./display";

/** The app's modal, now a Radix Dialog underneath (focus trap, Esc, focus restore, scroll lock). */
export function Modal({ title, icon: Icon, onClose, children, wide }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={wide ? "max-w-xl" : undefined} aria-describedby={undefined}>
        <DialogTitle>
          {Icon && <Icon className="h-5 w-5 text-violet-600 dark:text-violet-300" aria-hidden />} {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function Toast({ msg, onDone }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div role="status" className="fixed bottom-6 right-6 z-50 flex animate-rise items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-700 shadow-xl backdrop-blur dark:text-emerald-200">
      <CheckCircle2 className="h-4 w-4" aria-hidden /> {msg}
    </div>
  );
}

/** ErrorNote with a Retry button (needs a click handler, so client-side). */
export function RetryNote({ children, onRetry }) {
  return (
    <ErrorNote
      action={onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1 text-rose-700 underline-offset-2 hover:underline dark:text-rose-200">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
        </button>
      )}
    >
      {children}
    </ErrorNote>
  );
}
