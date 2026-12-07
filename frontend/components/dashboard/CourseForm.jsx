"use client";
// "Add course" as a Server Action form (the Day 5 hands-on task).
//
//   <form action={formAction}>  -> the browser submits FormData to the createCourse Server Action
//   useFormState                -> keeps the action's returned { ok, message, errors } as state
//   useFormStatus               -> `pending` while the action runs (must be used INSIDE the form)
//
// Validation happens on the server with the same zod schema as everywhere else (lib/schemas.js);
// the HTML attributes (required, minLength) only give instant hints. React 19 / Next 15 rename
// useFormState to useActionState (from "react").
import { useEffect, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { BookOpen, Building2, Presentation } from "lucide-react";
import { createCourse } from "@/app/(portal)/dashboard/actions";
import { Button, ErrorNote, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";

const INITIAL = { ok: false, errors: {} };

function SubmitButton() {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={pending}>Create</Button>;
}

/** fixed = teacher's own course: the backend pins org and teacher to the signed-in teacher. */
export function CourseForm({ fixed = false, onDone, onCancel }) {
  const [state, formAction] = useFormState(createCourse, INITIAL);
  const errors = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Field label="Course title" icon={BookOpen} error={errors.title}>
        <input name="title" className="field" required minLength={2} maxLength={160} autoFocus aria-invalid={Boolean(errors.title)} />
      </Field>
      {!fixed && <OrgAndTeacher errors={errors} />}
      <ErrorNote>{state.message && !state.ok ? state.message : null}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <SubmitButton />
      </div>
    </form>
  );
}

/** Admin only: pick an organization, then one of its teachers (options load in the browser). */
function OrgAndTeacher({ errors }) {
  const { api } = useAuth();
  const [orgId, setOrgId] = useState("");
  const orgs = useApi(() => api.orgs(), [api]);
  const selectedOrg = orgId || orgs.data?.[0]?.id || "";
  const teachers = useApi(
    () => (selectedOrg ? api.users({ role: "teacher", orgId: selectedOrg }) : Promise.resolve([])),
    [api, selectedOrg],
  );

  return (
    <>
      <Field label="Organization" icon={Building2} error={errors.orgId}>
        <select name="orgId" className="field" value={selectedOrg} onChange={(e) => setOrgId(e.target.value)} disabled={orgs.loading}>
          {orgs.loading && <option value="">Loading…</option>}
          {orgs.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </Field>
      <Field label="Teacher" icon={Presentation} error={errors.teacherId}>
        <select key={selectedOrg} name="teacherId" className="field" disabled={teachers.loading} aria-invalid={Boolean(errors.teacherId)}>
          {teachers.loading && <option value="">Loading…</option>}
          {!teachers.loading && !teachers.data?.length && <option value="">No teachers in this organization</option>}
          {teachers.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      <ErrorNote>{orgs.error?.message || teachers.error?.message}</ErrorNote>
    </>
  );
}
