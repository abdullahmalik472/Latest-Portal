// Realtime demo: prints every change to public.courses as it happens.
//
//   npm run realtime:demo        then add / delete a course in the app (Supabase mode) and watch
//
// courses is in the supabase_realtime publication (migration 010). This script subscribes with the
// service-role key, so it receives ALL changes. A browser subscribing with a user's JWT would get only
// the rows its RLS SELECT policies allow (its own org's courses): Realtime checks each event against
// the subscriber's policies. OrgPortal does not issue Supabase JWTs to browsers yet, so that part is
// for when the frontend talks to Supabase directly.
import { sb } from "../src/db/supabase.ts";

const channel = sb
  .channel("courses-demo")
  .on("postgres_changes", { event: "*", schema: "public", table: "courses" }, (change) => {
    const row = change.eventType === "DELETE" ? change.old : change.new;
    console.log(`${new Date().toISOString()}  ${change.eventType.padEnd(6)}  ${row.title ?? "(title not sent on delete)"}  id=${row.id}`);
  })
  .subscribe((status, err) => {
    console.log(`channel: ${status}${err ? ` (${err.message})` : ""}`);
    if (status === "SUBSCRIBED") console.log("Listening for course changes. Ctrl+C to stop.");
  });

process.on("SIGINT", async () => {
  await sb.removeChannel(channel);
  process.exit(0);
});
