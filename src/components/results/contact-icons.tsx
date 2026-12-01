import { Globe, Mail, Phone } from "lucide-react";

import type { ResultRow } from "@/lib/search/results";
import { cn } from "@/lib/utils";

export function ContactIcons({ row }: { row: ResultRow }) {
  const items = [
    { key: "phone", present: Boolean(row.phone), icon: Phone, label: row.phone ?? "Sin teléfono" },
    { key: "email", present: Boolean(row.email), icon: Mail, label: row.email ?? "Sin email" },
    { key: "website", present: Boolean(row.website), icon: Globe, label: row.website ?? "Sin web" },
  ];
  return (
    <span className="inline-flex items-center gap-1.5">
      {items.map(({ key, present, icon: Icon, label }) => (
        <span
          key={key}
          title={`${label}${present && row.unverifiedFields.includes(key) ? " (sin verificar)" : ""}`}
          className={cn(
            "relative inline-flex",
            present ? "text-foreground" : "text-muted-foreground/40",
            present && row.unverifiedFields.includes(key) && "text-warning",
          )}
        >
          <Icon className="size-4" />
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </span>
  );
}
