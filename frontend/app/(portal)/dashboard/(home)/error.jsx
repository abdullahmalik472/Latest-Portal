"use client";
import { SegmentError } from "@/components/dashboard/SegmentError";

export default function DashboardError({ error, reset }) {
  return <SegmentError error={error} reset={reset} what="dashboard" />;
}
