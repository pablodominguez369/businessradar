import { LogOut, Radar } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MobileNav, SidebarNav } from "@/components/layout/sidebar-nav";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const displayName = user.profile.full_name || user.email;

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Radar className="size-4" />
          </span>
          <span className="font-semibold tracking-tight">Business Radar</span>
        </div>
        <SidebarNav />
        <div className="mt-auto grid gap-3 border-t pt-4">
          <div className="px-2">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <Badge variant={user.profile.role === "admin" ? "default" : "secondary"} className="mt-1">
              {user.profile.role === "admin" ? "Administrador" : "Colaborador"}
            </Badge>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="ghost" size="sm" className="w-full justify-start text-muted-foreground">
              <LogOut />
              Cerrar sesión
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/80 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Radar className="size-4" />
            </span>
            <span className="font-semibold">Business Radar</span>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="ghost" size="icon" aria-label="Cerrar sesión">
              <LogOut />
            </Button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-8">{children}</main>
      </div>

      <MobileNav />
    </div>
  );
}
