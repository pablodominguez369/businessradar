"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAction } from "@/hooks/use-action";
import { dismissDuplicate, mergeDuplicate } from "@/lib/crm/actions";

type Side = { id: string; name: string; city: string | null; address: string | null; phone: string | null; website: string | null };
export type DuplicateView = { id: string; reason: string; similarity: number | null; a: Side; b: Side };

function Column({ side, label }: { side: Side; label: string }) {
  return (
    <div className="grid gap-1 rounded-lg border p-3 text-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Link href={`/prospectos/${side.id}`} className="font-medium hover:text-primary hover:underline">
        {side.name}
      </Link>
      <p className="text-muted-foreground">{[side.address, side.city].filter(Boolean).join(", ") || "Sin dirección"}</p>
      <p className="text-muted-foreground">{side.phone ?? "Sin teléfono"}</p>
      <p className="truncate text-muted-foreground">{side.website ?? "Sin web"}</p>
    </div>
  );
}

function DuplicateCard({ item }: { item: DuplicateView }) {
  const { run, isPending, error } = useAction();
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">{item.reason}</CardTitle>
        {item.similarity !== null && <CardDescription>Similitud del nombre: {Math.round(item.similarity * 100)} %</CardDescription>}
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Column side={item.a} label="Se conserva" />
          <Column side={item.b} label="Se fusiona en la anterior" />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={isPending} onClick={() => run(() => dismissDuplicate(item.id))}>
            Son empresas distintas
          </Button>
          <Button disabled={isPending} onClick={() => run(() => mergeDuplicate(item.id))}>
            Fusionar
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

export function DuplicatesReview({ items }: { items: DuplicateView[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay posibles duplicados pendientes. Las coincidencias claras se fusionan solas.</p>;
  }
  return (
    <div className="grid gap-4">
      {items.map((item) => (
        <DuplicateCard key={item.id} item={item} />
      ))}
    </div>
  );
}
