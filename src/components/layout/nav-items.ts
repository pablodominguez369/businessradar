import { LayoutDashboard, Search, Table2, Users, Settings, type LucideIcon } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/buscar", label: "Buscar", icon: Search },
  { href: "/resultados", label: "Resultados", icon: Table2 },
  { href: "/crm", label: "CRM", icon: Users },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];
