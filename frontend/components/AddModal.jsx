"use client";
// Add organization / user / teacher with react-hook-form + zod.
//
// react-hook-form keeps input values in the DOM (uncontrolled inputs registered with register()),
// so typing does not re-render the whole form. zodResolver runs the shared schema (lib/schemas.js)
// in the browser: field errors appear as soon as a field is left ("onTouched"), before any request.
// On submit the values go to a Server Action, which validates AGAIN with the same schema - the
// browser check is for speed, the server check is for safety. Errors the server finds (a duplicate
// org name, a reused password) are put back on the right field with setError().
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, KeyRound, Mail, Presentation, User, UserCog, UserPlus } from "lucide-react";
import { createOrg, createUser } from "@/app/(portal)/dashboard/actions";
import { Button, ErrorNote, Field, Modal } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { orgSchema, userSchema } from "@/lib/schemas";
import { useApi } from "@/lib/useApi";

const META = {
  org: { title: "Add organization", Icon: Building2 },
  user: { title: "Add user", Icon: UserPlus },
  teacher: { title: "Add teacher", Icon: Presentation },
};

// kind: org | user | teacher
export default function AddModal({ kind, onClose, onDone }) {
  const isOrg = kind === "org";
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isOrg ? orgSchema : userSchema),
    mode: "onTouched",
    defaultValues: isOrg ? { name: "" } : { name: "", email: "", password: "", role: kind === "teacher" ? "teacher" : "student", orgId: "" },
  });

  const onSubmit = async (values) => {
    const result = await (isOrg ? createOrg(values) : createUser(values));
    if (result.ok) return onDone(result.message);
    for (const [field, message] of Object.entries(result.errors ?? {})) setError(field, { message });
    if (result.message) setError("root.server", { message: result.message });
  };

  return (
    <Modal title={META[kind].title} icon={META[kind].Icon} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {isOrg ? (
          <Field label="Organization name" icon={Building2} error={errors.name?.message}>
            <input className="field" placeholder="e.g. Apex College" autoFocus aria-invalid={Boolean(errors.name)} {...register("name")} />
          </Field>
        ) : (
          <>
            <Field label="Name" icon={User} error={errors.name?.message}>
              <input className="field" autoFocus aria-invalid={Boolean(errors.name)} {...register("name")} />
            </Field>
            <Field label="Email" icon={Mail} error={errors.email?.message}>
              <input className="field" type="email" aria-invalid={Boolean(errors.email)} {...register("email")} />
            </Field>
            <Field label="Password" icon={KeyRound} error={errors.password?.message}>
              <input className="field" type="password" autoComplete="new-password" placeholder="Min 8 characters, letters + numbers" aria-invalid={Boolean(errors.password)} {...register("password")} />
            </Field>
            {kind === "user" && (
              <Field label="Role" icon={UserCog} error={errors.role?.message}>
                <select className="field" {...register("role")}>
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>
            )}
            <OrgSelect register={register} setValue={setValue} getValues={getValues} error={errors.orgId?.message} />
          </>
        )}

        <ErrorNote>{errors.root?.server?.message}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>Create</Button>
        </div>
      </form>
    </Modal>
  );
}

function OrgSelect({ register, setValue, getValues, error }) {
  const { api } = useAuth();
  const orgs = useApi(() => api.orgs(), [api]);
  // Pre-select the first organization once the list has loaded.
  useEffect(() => {
    if (orgs.data?.length && !getValues("orgId")) setValue("orgId", orgs.data[0].id);
  }, [orgs.data, getValues, setValue]);

  return (
    <Field label="Organization" icon={Building2} error={error || orgs.error?.message}>
      <select className="field" disabled={orgs.loading} {...register("orgId")}>
        {orgs.loading && <option value="">Loading…</option>}
        {orgs.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </Field>
  );
}
