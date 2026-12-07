"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RetryNote } from "@/components/ui";

/**
 * Body of an error.jsx boundary. The failed part was a Server Component, so "retry" must ask the
 * server again: router.refresh() re-fetches the server render, reset() clears the error state.
 */
export function SegmentError({ error, reset, what }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <div className="my-4">
      <RetryNote onRetry={pending ? undefined : retry}>
        Could not load the {what}: {error.message || "unexpected error"}
      </RetryNote>
    </div>
  );
}
