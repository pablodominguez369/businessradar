"use client";

import { useState, useTransition } from "react";

import type { ActionResult } from "@/lib/crm/actions";

/** Runs a server action in a transition and keeps its error message. */
export function useAction() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) onSuccess?.();
      else setError(result.error);
    });
  }

  return { run, isPending, error };
}
