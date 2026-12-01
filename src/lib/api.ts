import "server-only";

import { NextResponse } from "next/server";

import { HttpError } from "@/lib/auth";

export function jsonError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "Error inesperado. Inténtalo de nuevo." }, { status: 500 });
}
