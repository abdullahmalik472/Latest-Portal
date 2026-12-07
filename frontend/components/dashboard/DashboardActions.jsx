"use client";
// The dashboard's buttons and dialogs: the only interactive part of the header, so the only part
// that ships as client JS. After a successful Server Action nothing needs reloading by hand:
// the action called revalidatePath(), and its response already contains the fresh server render.
import { useCallback, useState } from "react";
import { BookOpen, Building2, Plus, Presentation, UserPlus } from "lucide-react";
import AddModal from "@/components/AddModal";
import { Button, Modal, Toast } from "@/components/ui";
import { CourseForm } from "./CourseForm";

const ADMIN_BUTTONS = [
  ["org", "Organization", Building2],
  ["user", "User", UserPlus],
  ["teacher", "Teacher", Presentation],
  ["course", "Course", BookOpen],
];

export function DashboardActions({ role }) {
  const [open, setOpen] = useState(null); // org | user | teacher | course | null
  const [toast, setToast] = useState("");
  const close = useCallback(() => setOpen(null), []);
  const done = useCallback((msg) => { setOpen(null); setToast(msg); }, []);

  if (role === "student") return null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {role === "teacher" ? (
          <Button onClick={() => setOpen("course")}><Plus className="h-4 w-4" aria-hidden /> Add course</Button>
        ) : (
          ADMIN_BUTTONS.map(([k, label, Icon]) => (
            <Button key={k} variant="ghost" size="sm" onClick={() => setOpen(k)}>
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </Button>
          ))
        )}
      </div>

      {open === "course" && (
        <Modal title="Add course" icon={BookOpen} onClose={close}>
          <CourseForm fixed={role === "teacher"} onDone={done} onCancel={close} />
        </Modal>
      )}
      {open && open !== "course" && <AddModal kind={open} onClose={close} onDone={done} />}
      <Toast msg={toast} onDone={() => setToast("")} />
    </>
  );
}
