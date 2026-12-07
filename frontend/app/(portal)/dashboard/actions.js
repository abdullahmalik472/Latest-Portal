"use server";
// Server Actions: async functions that run ONLY on the server. Next.js gives each one a hidden POST
// endpoint; a <form action={createCourse}> or a direct call from a client component sends the data
// there. No /api route, no fetch() or JSON handling in the component.
//
// Treat every action like a public API endpoint: validate the input (zod) and never trust the caller.
// Authentication and roles are still enforced by the Express backend we forward to, with the
// user's own session cookie. Next.js rejects action calls whose Origin is not this site (CSRF).
import { revalidatePath, revalidateTag } from "next/cache";
import { courseSchema, fieldErrors, orgSchema, userSchema } from "@/lib/schemas";
import { backendFetch } from "@/lib/server/backend";
import { ORGS_TAG } from "@/lib/server/data";

// Backend error codes that belong to one field of the form.
const FIELD_FOR_CODE = {
  TEACHER_NOT_IN_ORG: "teacherId",
  ORG_EXISTS: "name",
  ORG_NOT_FOUND: "orgId",
  PASSWORD_REUSED: "password",
};

/** Sends validated data to the backend; returns the form state the UI shows. */
async function send(path, body, successMessage) {
  const { ok, data } = await backendFetch(path, { method: "POST", body });
  if (!ok) {
    const { code, message = "Something went wrong", details } = data?.error ?? {};
    const field = FIELD_FOR_CODE[code];
    // The backend's own zod errors come back as details: [{ path: "title", message }].
    const errors = Array.isArray(details) ? Object.fromEntries(details.map((i) => [i.path, i.message])) : {};
    return { ok: false, message: field ? undefined : message, errors: field ? { ...errors, [field]: message } : errors };
  }
  // The dashboard is rendered on the server: tell Next.js its cached render is stale. The response to
  // this action already carries the re-rendered page, so stats and lists update without a reload.
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: successMessage(data) };
}

/**
 * Form action for <form action={...}> with useFormState: receives the previous state + FormData.
 * Works before JavaScript has loaded (the browser does a normal POST).
 */
export async function createCourse(_prevState, formData) {
  const parsed = courseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  return send("/courses", parsed.data, (d) => `Course "${d.course.title}" added`);
}

/** Called directly with an object (react-hook-form already validated it in the browser; we check again). */
export async function createOrg(values) {
  const parsed = orgSchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const result = await send("/orgs", parsed.data, (d) => `Organization "${d.org.name}" added`);
  // The sign-up page caches the org list (ISR, tag "orgs"): drop that cache so it shows the new org now.
  if (result.ok) revalidateTag(ORGS_TAG);
  return result;
}

export async function createUser(values) {
  const parsed = userSchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  return send("/users", parsed.data, (d) => `${d.user.name} added as ${d.user.role}`);
}
