"use client";
import { SegmentError } from "@/components/dashboard/SegmentError";

export default function ReportsError({ error, reset }) {
  return <SegmentError error={error} reset={reset} what="reports" />;
}
