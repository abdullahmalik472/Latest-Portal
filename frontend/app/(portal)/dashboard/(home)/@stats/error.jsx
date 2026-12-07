"use client";
// Error boundary for the @stats slot only: if the stats request fails, the rest of the dashboard
// still renders. Error boundaries must be client components (they catch errors during rendering).
import { SegmentError } from "@/components/dashboard/SegmentError";

export default function StatsError({ error, reset }) {
  return <SegmentError error={error} reset={reset} what="statistics" />;
}
