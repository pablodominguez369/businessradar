"use client";

import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { SERVICES, SERVICE_IDS, type ServiceId } from "@/lib/domain/services";
import { OPPORTUNITY_TYPES, OPPORTUNITY_TYPE_IDS, type OpportunityType } from "@/lib/domain/signals";
import { activeFilterCount, EMPTY_FILTERS, type ResultFilters } from "@/lib/search/results";

export function FilterBar({
  filters,
  onChange,
  total,
  shown,
}: {
  filters: ResultFilters;
  onChange: (filters: ResultFilters) => void;
  total: number;
  shown: number;
}) {
  const set = <K extends keyof ResultFilters>(key: K, value: ResultFilters[K]) => onChange({ ...filters, [key]: value });
  const active = activeFilterCount(filters);

  return (
    <div className="grid gap-3 rounded-xl border bg-card p-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.text}
            onChange={(event) => set("text", event.target.value)}
            placeholder="Buscar por nombre, sector o ciudad"
            className="pl-8"
            aria-label="Buscar en los resultados"
          />
        </div>
        <NativeSelect
          aria-label="Tipo de oportunidad"
          value={filters.opportunityTypes[0] ?? ""}
          onChange={(event) => set("opportunityTypes", event.target.value ? [event.target.value as OpportunityType] : [])}
        >
          <option value="">Cualquier oportunidad</option>
          {OPPORTUNITY_TYPE_IDS.map((type) => (
            <option key={type} value={type}>
              {OPPORTUNITY_TYPES[type]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Servicio recomendado"
          value={filters.recommendedService ?? ""}
          onChange={(event) => set("recommendedService", (event.target.value || null) as ServiceId | null)}
        >
          <option value="">Cualquier servicio</option>
          {SERVICE_IDS.map((service) => (
            <option key={service} value={service}>
              {SERVICES[service].short}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Presencia de web"
          value={filters.website}
          onChange={(event) => set("website", event.target.value as ResultFilters["website"])}
        >
          <option value="any">Con o sin web</option>
          <option value="without">Sin web</option>
          <option value="with">Con web</option>
        </NativeSelect>
        <NativeSelect
          aria-label="Puntuación mínima"
          value={String(filters.scoreMin)}
          onChange={(event) => set("scoreMin", Number(event.target.value))}
        >
          {[0, 20, 40, 60, 80].map((value) => (
            <option key={value} value={value}>
              {value === 0 ? "Cualquier puntuación" : `Puntuación ≥ ${value}`}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Mostrando {shown} de {total} prospectos{active > 0 && ` · ${active} filtro${active > 1 ? "s" : ""} activo${active > 1 ? "s" : ""}`}
        </span>
        {active > 0 && (
          <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_FILTERS)}>
            <X />
            Quitar filtros
          </Button>
        )}
      </div>
    </div>
  );
}
