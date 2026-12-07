"use client";
import { useAuth } from "@/lib/auth";
import { AdminView, StudentView, TeacherView } from "@/components/views";

const VIEWS = { admin: AdminView, teacher: TeacherView, student: StudentView };

export default function Role() {
  const { user } = useAuth();
  const View = VIEWS[user.role];
  return <View user={user} />;
}

