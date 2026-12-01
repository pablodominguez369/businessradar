"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import { updateStage } from "@/lib/crm/actions";
import { STAGE_LABELS } from "@/lib/search/results";
import type { Enums } from "@/lib/supabase/database.types";

export function StageSelect({ companyId, stage }: { companyId: string; stage: Enums<"prospect_stage"> }) {
  const { run, isPending, error } = useAction();
  return (
    <div className="grid gap-1">
      <NativeSelect
        aria-label="Etapa"
        value={stage}
        disabled={isPending}
        onChange={(event) => run(() => updateStage(companyId, event.target.value as Enums<"prospect_stage">))}
        className="h-8 w-36 text-xs"
      >
        {Object.entries(STAGE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </NativeSelect>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
