"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SERVICES } from "@/lib/domain/services";
import { CONFIDENCE_LABELS } from "@/lib/search/results";
import { cn } from "@/lib/utils";
import { ContactIcons } from "./contact-icons";
import { useResults } from "./results-context";
import { RowBadges } from "./row-badges";
import { ScoreBadge } from "./score-badge";

export function ResultsCards() {
  const { rows, selectedId, hoveredId, select, hover, toggleSaved, lastSelectSource } = useResults();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedId || lastSelectSource === "cards") return;
    containerRef.current?.querySelector(`[data-card-id="${selectedId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId, lastSelectSource]);

  if (rows.length === 0) {
    return <p className="rounded-xl border p-10 text-center text-sm text-muted-foreground">Ningún prospecto coincide con los filtros.</p>;
  }

  return (
    <div ref={containerRef} className="grid gap-3 sm:grid-cols-2">
      {rows.map((row) => {
        const needs = row.signals.filter((signal) => !["contact_available", "possibly_inactive"].includes(signal.code)).slice(0, 3);
        return (
          <article
            key={row.id}
            data-card-id={row.id}
            onClick={() => select(row.id, "cards")}
            onMouseEnter={() => hover(row.id)}
            onMouseLeave={() => hover(null)}
            className={cn(
              "grid cursor-pointer gap-3 rounded-xl border bg-card p-4 transition-colors",
              hoveredId === row.id && "border-primary/40",
              selectedId === row.id && "border-primary ring-1 ring-primary",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/prospectos/${row.id}`}
                  className="block truncate font-medium hover:text-primary hover:underline"
                  onClick={(event) => event.stopPropagation()}
                >
                  {row.name}
                </Link>
                <p className="truncate text-xs text-muted-foreground">{row.sector ?? "Sector desconocido"}</p>
              </div>
              <ScoreBadge score={row.score} />
            </div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3.5" />
              {[row.address, row.city].filter(Boolean).join(" · ") || "Sin dirección"}
            </p>
            {needs.length > 0 && (
              <ul className="grid gap-1 text-xs">
                {needs.map((signal) => (
                  <li key={`${signal.code}-${signal.label}`} className="flex items-center gap-1.5">
                    <span className={cn("size-1.5 rounded-full", signal.kind === "fact" ? "bg-primary" : "bg-muted-foreground")} />
                    {signal.label}
                    <span className="text-muted-foreground">· {signal.kind === "fact" ? "hecho" : "indicio"}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-1">
              {row.recommendedServices[0] && <Badge>{SERVICES[row.recommendedServices[0]].short}</Badge>}
              <Badge variant="outline">Confianza {CONFIDENCE_LABELS[row.confidence].toLowerCase()}</Badge>
              <RowBadges row={row} />
            </div>
            <div className="flex items-center justify-between">
              <ContactIcons row={row} />
              <Button
                variant="ghost"
                size="sm"
                onClick={(event) => {
                  event.stopPropagation();
                  toggleSaved(row);
                }}
              >
                {row.isSaved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
                {row.isSaved ? "Guardado" : "Guardar"}
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
