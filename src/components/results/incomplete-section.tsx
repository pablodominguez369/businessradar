import Link from "next/link";

import type { ResultRow } from "@/lib/search/results";

function missing(row: ResultRow) {
  const items: string[] = [];
  if (row.lat === null && !row.address && !row.city) items.push("ubicación");
  if (!row.phone && !row.email && !row.website) items.push("contacto");
  return items.length ? items.join(" y ") : "datos";
}

/** Prospects without name + location + at least one contact are kept apart from the main results. */
export function IncompleteSection({ rows }: { rows: ResultRow[] }) {
  if (rows.length === 0) return null;
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-medium">Prospectos incompletos ({rows.length})</h2>
          <p className="text-sm text-muted-foreground">
            Les falta ubicación o un dato de contacto (teléfono, email o web). No se incluyen en los resultados principales.
          </p>
        </div>
        <span className="text-sm text-primary group-open:hidden">Mostrar</span>
        <span className="hidden text-sm text-primary group-open:inline">Ocultar</span>
      </summary>
      <div className="relative overflow-x-auto border-t">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Empresa</th>
              <th className="px-4 py-2 font-medium">Sector</th>
              <th className="px-4 py-2 font-medium">Ubicación</th>
              <th className="px-4 py-2 font-medium">Falta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-4 py-2">
                  <Link href={`/prospectos/${row.id}`} className="hover:text-primary hover:underline">
                    {row.name}
                  </Link>
                </td>
                <td className="px-4 py-2 text-muted-foreground">{row.sector ?? "—"}</td>
                <td className="px-4 py-2 text-muted-foreground">{row.city ?? row.address ?? "—"}</td>
                <td className="px-4 py-2 text-warning">{missing(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
