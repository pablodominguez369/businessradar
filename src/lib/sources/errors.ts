import type { SourceId } from "./catalog";

export type SourceErrorCode = "rate_limited" | "timeout" | "unavailable" | "bad_response" | "daily_limit" | "not_found";

/** Thrown when a source fails or hits a limit. The search stops and asks the user how to proceed. */
export class SourceError extends Error {
  constructor(
    public source: SourceId,
    public code: SourceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export function describeSourceError(error: SourceError): string {
  const prefix = {
    rate_limited: "La fuente ha limitado las consultas",
    timeout: "La fuente no respondió a tiempo",
    unavailable: "La fuente no está disponible",
    bad_response: "La fuente devolvió una respuesta inesperada",
    daily_limit: "Se ha alcanzado el límite diario configurado para esta fuente",
    not_found: "No se encontró la zona indicada",
  }[error.code];
  return `${prefix}: ${error.message}`;
}
