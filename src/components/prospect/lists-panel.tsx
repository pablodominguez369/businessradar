"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import { addToList, removeFromList } from "@/lib/crm/actions";

type ListOption = { id: string; name: string; canEdit: boolean };

export function ListsPanel({ companyId, inLists, available }: { companyId: string; inLists: ListOption[]; available: ListOption[] }) {
  const { run, isPending, error } = useAction();
  const options = available.filter((list) => list.canEdit && !inLists.some((item) => item.id === list.id));
  const [selected, setSelected] = useState("");

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Listas</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          {inLists.length === 0 && <p className="text-sm text-muted-foreground">No está en ninguna lista.</p>}
          {inLists.map((list) => (
            <Badge key={list.id} variant="secondary" className="gap-1 pr-1">
              {list.name}
              {list.canEdit && (
                <button
                  type="button"
                  aria-label={`Quitar de ${list.name}`}
                  className="rounded hover:text-destructive"
                  onClick={() => run(() => removeFromList(list.id, companyId))}
                >
                  <X className="size-3" />
                </button>
              )}
            </Badge>
          ))}
        </div>
        {options.length > 0 ? (
          <div className="flex gap-2">
            <NativeSelect aria-label="Lista" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Añadir a una lista…</option>
              {options.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </NativeSelect>
            <Button size="sm" variant="outline" className="h-9" disabled={!selected || isPending} onClick={() => run(() => addToList(selected, companyId), () => setSelected(""))}>
              Añadir
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Crea listas desde el CRM para organizar prospectos.</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
