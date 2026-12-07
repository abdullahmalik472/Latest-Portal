// Shown instantly while @stats/page.jsx is still waiting for data. Next.js wraps the slot in
// <Suspense fallback={<Loading />}> for us.
import { StatSkeleton } from "@/components/ui/display";

export default function Loading() {
  return <StatSkeleton count={4} />;
}
