// Form schemas shared by the browser (react-hook-form, instant field errors) and the server
// (Server Actions, which must re-validate: anyone can call an action with any payload).
// They mirror backend/*/src/validation/schemas.ts, which stays the final authority.
import { z } from "zod";

// <select> and FormData send "" for "nothing chosen": treat it as missing.
const blankToUndefined = (v) => (v === "" || v === null ? undefined : v);
const id = (label) => z.uuid(`Choose a valid ${label}`);
const optionalId = (label) => z.preprocess(blankToUndefined, id(label).optional());

const email = z.string().trim().toLowerCase().max(254, "Email is too long").pipe(z.email("Enter a valid email address"));
const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((s) => new TextEncoder().encode(s).length <= 72, "Password must be at most 72 bytes")
  .refine((s) => /[A-Za-z]/.test(s) && /\d/.test(s), "Password must contain letters and numbers");

export const ROLES = ["student", "teacher", "admin"];

export const courseSchema = z.object({
  title: z.string().trim().min(2, "Course title is too short").max(160, "Course title is too long"),
  orgId: optionalId("organization"),
  teacherId: optionalId("teacher"),
});

export const orgSchema = z.object({
  name: z.string().trim().min(2, "Organization name is too short").max(120, "Organization name is too long"),
});

export const userSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120, "Name is too long"),
  email,
  password: newPassword,
  role: z.enum(ROLES, { error: "Choose a valid role" }),
  orgId: id("organization"),
});

/** { field: "first message" } from a failed safeParse, ready to show next to each input. */
export const fieldErrors = (error) => Object.fromEntries(Object.entries(z.flattenError(error).fieldErrors).map(([k, v]) => [k, v?.[0]]));
