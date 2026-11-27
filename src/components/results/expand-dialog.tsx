"use client";

import { useState } from "react";
import { Expand } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChipToggle } from "@/components/ui/chip-toggle";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SECTORS } from "@/lib/domain/sectors";

/**
 * "Ampliar búsqueda": the brief requires asking for permission before expanding.
 * The user picks how to expand and must explicitly confirm the extra queries.
 */
export function ExpandDialog({
  shortfall,
  currentSectorIds,
  isRadiusSearch,
  disabled,
  onConfirm,
}: {
  shortfall: number;
  currentSectorIds: string[];
  isRadiusSearch: boolean;
  disabled?: boolean;
  onConfirm: (options: { radiusFactor: number; extraSectorIds: string[] }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [radiusFactor, setRadiusFactor] = useState(isRadiusSearch ? 2 : 1);
  const [extraSectorIds, setExtraSectorIds] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(false);
  const nothingToExpand = radiusFactor === 1 && extraSectorIds.length === 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled}>
          <Expand />
          Ampliar búsqueda
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ampliar búsqueda</DialogTitle>
          <DialogDescription>
            Faltan {shortfall} prospectos para llegar a tu objetivo. Elige cómo ampliar; se harán nuevas consultas a las fuentes.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {isRadiusSearch ? (
            <div className="grid gap-2">
              <Label htmlFor="radiusFactor">Radio</Label>
              <NativeSelect id="radiusFactor" value={radiusFactor} onChange={(event) => setRadiusFactor(Number(event.target.value))}>
                <option value={1}>Mantener el radio</option>
                <option value={1.5}>Ampliar ×1,5</option>
                <option value={2}>Ampliar ×2</option>
                <option value={3}>Ampliar ×3</option>
              </NativeSelect>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Esta búsqueda ya cubre el área administrativa completa: para ampliarla, añade sectores.
            </p>
          )}
          <div className="grid gap-2">
            <Label>Añadir sectores</Label>
            <div className="flex flex-wrap gap-2">
              {SECTORS.filter((sector) => !currentSectorIds.includes(sector.id)).map((sector) => (
                <ChipToggle
                  key={sector.id}
                  selected={extraSectorIds.includes(sector.id)}
                  onToggle={() =>
                    setExtraSectorIds((current) =>
                      current.includes(sector.id) ? current.filter((id) => id !== sector.id) : [...current, sector.id],
                    )
                  }
                >
                  {sector.label}
                </ChipToggle>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={accepted} onCheckedChange={(checked) => setAccepted(checked === true)} className="mt-0.5" />
            Autorizo nuevas consultas a OpenStreetMap y el análisis de las webs encontradas.
          </label>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!accepted || nothingToExpand}
            onClick={() => {
              setOpen(false);
              setAccepted(false);
              onConfirm({ radiusFactor, extraSectorIds });
            }}
          >
            Ampliar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
