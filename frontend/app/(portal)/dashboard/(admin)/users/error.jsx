"use client";
import { SegmentError } from "@/components/dashboard/SegmentError";

export default function UsersError({ error, reset }) {
  return <SegmentError error={error} reset={reset} what="users" />;
}
