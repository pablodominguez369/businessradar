import { AlertTriangle, BookmarkCheck, PhoneCall } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { ResultRow } from "@/lib/search/results";

/** Flags shown next to a prospect: previously saved / contacted, possibly inactive. */
export function RowBadges({ row }: { row: ResultRow }) {
  return (
    <>
      {row.wasSaved && (
        <Badge variant="secondary" title="Ya estaba guardado antes de esta búsqueda">
          <BookmarkCheck />
          Ya guardado
        </Badge>
      )}
      {row.wasContacted && (
        <Badge variant="secondary" title="Ya estaba contactado antes de esta búsqueda">
          <PhoneCall />
          Ya contactado
        </Badge>
      )}
      {row.possiblyInactive && (
        <Badge variant="warning" title="Hay indicios de que podría estar cerrada. No se excluye sin tu confirmación.">
          <AlertTriangle />
          ¿Inactiva?
        </Badge>
      )}
    </>
  );
}
