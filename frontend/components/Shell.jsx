"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, IdCard, LayoutDashboard, LogOut, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "./theme";
import { Button, DbBadge, Loader, RoleBadge } from "./ui";
import logo from "@/public/logo.png";

const NAV = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/dashboard/users", label: "Users", Icon: Users, roles: ["admin"] },
  { href: "/dashboard/reports", label: "Reports", Icon: BarChart3, roles: ["admin"] },
  { href: "/dashboard/profile", label: "Profile", Icon: IdCard },
];

// Header + nav for every portal page, rendered once by app/(portal)/layout.jsx (it stays mounted
// while you move between pages). Access is decided on the server: middleware + the portal and
// admin layouts. The effect below only handles a session that expires while the page is open.
export default function Shell({ children }) {
  const { user, db, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!user) router.replace("/");
  }, [user, router]);

  if (!user) return <Loader />;

  const signOut = async () => {
    setLeaving(true);
    await logout();
    router.replace("/");
    router.refresh(); // drop cached portal pages from the client router cache
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pb-16">
      <header className="sticky top-0 z-40 -mx-5 mb-8 border-b border-border bg-background/70 px-5 py-4 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            {/* Static import: Next.js knows the size (no layout shift) and serves a resized 64px WebP/AVIF, not the 512px PNG. */}
            <Image src={logo} alt="" width={32} height={32} className="rounded-lg" priority />
            <span>Org<span className="text-violet-600 dark:text-violet-400">Portal</span></span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <DbBadge db={db} />
            <RoleBadge role={user.role} />
            <ThemeToggle />
            <Button variant="danger" size="sm" onClick={signOut} loading={leaving}>
              {!leaving && <LogOut className="h-4 w-4" aria-hidden />} Logout
            </Button>
          </div>
        </div>
        <nav className="mt-3 flex gap-1 overflow-x-auto text-sm">
          {NAV.filter((n) => !n.roles || n.roles.includes(user.role)).map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 transition ${path === href ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground/90"}`}
            >
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
