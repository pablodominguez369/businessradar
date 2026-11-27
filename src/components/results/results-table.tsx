"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Bookmark, BookmarkCheck } from "lucide-react";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";

import { Button } from "@/components/ui/button";
import { SERVICES } from "@/lib/domain/services";
import { CONFIDENCE_LABELS, type ResultRow, type SortKey } from "@/lib/search/results";
import { cn } from "@/lib/utils";
import { ContactIcons } from "./contact-icons";
import { useResults } from "./results-context";
import { RowBadges } from "./row-badges";
import { ScoreBadge } from "./score-badge";

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, ResultRow>();

const SORTABLE: Partial<Record<string, SortKey>> = {
  score: "score",
  name: "name",
  sector: "sector",
  city: "city",
  confidence: "confidence",
};

const columns = helper.columns([
  helper.accessor("score", {
    header: "Puntuación",
    cell: (info) => <ScoreBadge score={info.getValue()} />,
  }),
  helper.accessor("name", {
    header: "Empresa",
    cell: (info) => (
      <div className="grid gap-1">
        <Link href={`/prospectos/${info.row.original.id}`} className="font-medium hover:text-primary hover:underline">
          {info.getValue()}
        </Link>
        <div className="flex flex-wrap gap-1">
          <RowBadges row={info.row.original} />
        </div>
      </div>
    ),
  }),
  helper.accessor("sector", { header: "Sector", cell: (info) => info.getValue() ?? "—" }),
  helper.accessor("city", { header: "Ubicación", cell: (info) => info.getValue() ?? info.row.original.address ?? "—" }),
  helper.display({ id: "contact", header: "Contacto", cell: (info) => <ContactIcons row={info.row.original} /> }),
  helper.accessor("recommendedServices", {
    header: "Servicio recomendado",
    cell: (info) => {
      const [first] = info.getValue();
      return first ? SERVICES[first].short : <span className="text-muted-foreground">—</span>;
    },
  }),
  helper.accessor("confidence", { header: "Confianza", cell: (info) => CONFIDENCE_LABELS[info.getValue()] }),
  helper.display({ id: "actions", header: "", cell: (info) => <SaveButton row={info.row.original} /> }),
]);

function SaveButton({ row }: { row: ResultRow }) {
  const { toggleSaved } = useResults();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={row.isSaved ? "Quitar de guardados" : "Guardar"}
      onClick={(event) => {
        event.stopPropagation();
        toggleSaved(row);
      }}
    >
      {row.isSaved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
    </Button>
  );
}

export function ResultsTable() {
  const { rows, selectedId, hoveredId, select, hover, sort, setSort, lastSelectSource } = useResults();
  const table = useTable({ features, columns, data: rows, getRowId: (row) => row.id });
  const bodyRef = useRef<HTMLTableSectionElement>(null);

  useEffect(() => {
    if (!selectedId || lastSelectSource === "table") return;
    bodyRef.current?.querySelector(`[data-row-id="${selectedId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId, lastSelectSource]);

  return (
    <div className="relative overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sortKey = SORTABLE[header.column.id];
                const active = sortKey && sort.key === sortKey;
                return (
                  <th key={header.id} className="px-3 py-2.5 font-medium">
                    {sortKey ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                        onClick={() => setSort({ key: sortKey, desc: active ? !sort.desc : sortKey === "score" })}
                      >
                        <table.FlexRender header={header} />
                        {active && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody ref={bodyRef}>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              data-row-id={row.id}
              onClick={() => select(row.id, "table")}
              onMouseEnter={() => hover(row.id)}
              onMouseLeave={() => hover(null)}
              className={cn(
                "cursor-pointer border-t transition-colors",
                hoveredId === row.id && "bg-accent/40",
                selectedId === row.id && "bg-accent",
              )}
            >
              {row.getAllCells().map((cell) => (
                <td key={cell.id} className="px-3 py-2.5 align-middle">
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-muted-foreground">
                Ningún prospecto coincide con los filtros.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
