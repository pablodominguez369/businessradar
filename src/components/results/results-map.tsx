"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import "leaflet/dist/leaflet.css";

import { scoreLevel } from "@/lib/scoring/score";
import type { ResultRow } from "@/lib/search/results";
import { useResults } from "./results-context";

const LEVEL_COLORS = { high: "#8b5cf6", medium: "#a78bfa", low: "#6b6880" } as const;
const JEREZ: [number, number] = [36.6866, -6.1371];

function FitBounds({ rows }: { rows: ResultRow[] }) {
  const map = useMap();
  // Refit only when the set of visible companies changes, not on every render (avoids fighting flyTo).
  const key = rows.map((row) => row.id).join(",");
  const bounds = useMemo<LatLngBoundsExpression | null>(() => {
    const points = rows.map((row) => [row.lat!, row.lng!] as [number, number]);
    return points.length ? points : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15, animate: false });
  }, [bounds, map]);
  return null;
}

function FlyToSelected({ row }: { row: ResultRow | undefined }) {
  const map = useMap();
  const lat = row?.lat ?? null;
  const lng = row?.lng ?? null;
  useEffect(() => {
    if (lat === null || lng === null) return;
    map.stop();
    map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: false });
  }, [lat, lng, map]);
  return null;
}

export default function ResultsMap() {
  const { rows, selectedId, hoveredId, select, hover } = useResults();
  const located = useMemo(() => rows.filter((row) => row.lat !== null && row.lng !== null), [rows]);
  const selected = located.find((row) => row.id === selectedId);

  return (
    <div className="relative h-full min-h-[360px] overflow-hidden rounded-xl border">
      <MapContainer center={JEREZ} zoom={11} scrollWheelZoom className="h-full min-h-[360px] w-full bg-muted" attributionControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <FitBounds rows={located} />
        <FlyToSelected row={selected} />
        {located.map((row) => {
          const active = row.id === selectedId || row.id === hoveredId;
          return (
            <CircleMarker
              key={row.id}
              center={[row.lat!, row.lng!]}
              radius={active ? 10 : 7}
              pathOptions={{
                color: active ? "#ffffff" : "#14121c",
                weight: 2,
                fillColor: LEVEL_COLORS[scoreLevel(row.score)],
                fillOpacity: 0.95,
              }}
              eventHandlers={{
                click: () => select(row.id, "map"),
                mouseover: () => hover(row.id),
                mouseout: () => hover(null),
              }}
            >
              <Popup>
                <div className="grid gap-0.5 text-sm">
                  <strong>{row.name}</strong>
                  <span>
                    {row.score}/100 · {row.sector ?? "Sin sector"}
                  </span>
                  <Link href={`/prospectos/${row.id}`}>Ver ficha</Link>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
      {located.length < rows.length && (
        <p className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded bg-background/90 px-2 py-1 text-xs text-muted-foreground">
          {rows.length - located.length} sin coordenadas
        </p>
      )}
    </div>
  );
}
