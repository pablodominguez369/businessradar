"use client";

import { useCallback, useRef, useState } from "react";

import type { SearchApiOutcome } from "@/lib/search/client-types";
import type { SourceId } from "@/lib/sources/catalog";
import { runOverpassInBrowser } from "@/lib/sources/overpass-client";

const BATCH_SIZE = 6;

export type RunnerState =
  | { phase: "idle" }
  | { phase: "querying"; step?: "planning" | "overpass" | "saving" }
  | { phase: "analyzing"; searchId: string; done: number; total: number; notices: string[] }
  | { phase: "stopped"; searchId: string | null; source: SourceId; reason: string; found: number; pending?: string[] }
  | { phase: "done"; searchId: string; found: number; incomplete: number; shortfall: number; notices: string[] }
  | { phase: "error"; message: string };

async function postJson<T>(url: string, body: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T;
  return { status: response.status, data };
}

/**
 * Drives a search: one request to query the sources, then small batches of website analysis.
 * Stops and reports whenever a source fails or a limit is reached, so the user decides how to continue.
 */
export function useSearchRunner() {
  const [state, setState] = useState<RunnerState>({ phase: "idle" });
  const cancelled = useRef(false);

  const analyze = useCallback(
    async (searchId: string, ids: string[], base: { found: number; incomplete: number; shortfall: number; notices: string[] }) => {
      let done = 0;
      setState({ phase: "analyzing", searchId, done, total: ids.length, notices: base.notices });

      for (let index = 0; index < ids.length; index += BATCH_SIZE) {
        if (cancelled.current) break;
        const batch = ids.slice(index, index + BATCH_SIZE);
        const { status, data } = await postJson<{ stopped?: true; source?: SourceId; reason?: string; error?: string }>(
          `/api/searches/${searchId}/analyze`,
          { companyIds: batch },
        );
        if (status === 409 && data.stopped) {
          setState({
            phase: "stopped",
            searchId,
            source: data.source ?? "website_check",
            reason: data.reason ?? "Límite alcanzado",
            found: base.found,
            pending: ids.slice(index),
          });
          return;
        }
        if (status >= 400) {
          setState({
            phase: "stopped",
            searchId,
            source: "website_check",
            reason: data.error ?? `El análisis web falló (HTTP ${status})`,
            found: base.found,
            pending: ids.slice(index),
          });
          return;
        }
        done += batch.length;
        setState({ phase: "analyzing", searchId, done, total: ids.length, notices: base.notices });
      }

      setState({ phase: "done", searchId, ...base });
    },
    [],
  );

  const handleOutcome = useCallback(
    async (status: number, outcome: SearchApiOutcome | { error?: string }) => {
      if ("status" in outcome && outcome.status === "stopped") {
        setState({ phase: "stopped", searchId: outcome.searchId, source: outcome.source, reason: outcome.reason, found: outcome.found });
        return;
      }
      if (!("status" in outcome) || status >= 400 || outcome.status === "overpass_required") {
        setState({ phase: "error", message: ("error" in outcome && outcome.error) || `Error HTTP ${status}` });
        return;
      }
      const base = {
        found: outcome.found,
        incomplete: outcome.incomplete,
        shortfall: outcome.shortfall,
        notices: outcome.notices,
      };
      if (outcome.toAnalyze.length > 0) {
        await analyze(outcome.searchId, outcome.toAnalyze, base);
      } else {
        setState({ phase: "done", searchId: outcome.searchId, ...base });
      }
    },
    [analyze],
  );

  /**
   * Two-call protocol: the server geocodes and builds the Overpass query, the browser runs it
   * (Overpass does not answer Vercel's servers) and sends the elements back to be scored and saved.
   */
  const runWithOverpass = useCallback(
    async (url: string, body: Record<string, unknown>) => {
      cancelled.current = false;
      setState({ phase: "querying", step: "planning" });
      try {
        const plan = await postJson<SearchApiOutcome | { error?: string }>(url, body);
        if (!("status" in plan.data) || plan.data.status !== "overpass_required") {
          await handleOutcome(plan.status, plan.data);
          return;
        }

        setState({ phase: "querying", step: "overpass" });
        const result = await runOverpassInBrowser(plan.data.query);
        if (cancelled.current) {
          setState({ phase: "idle" });
          return;
        }
        if (!result.ok) {
          setState({ phase: "stopped", searchId: null, source: "osm_overpass", reason: result.reason, found: 0 });
          return;
        }

        setState({ phase: "querying", step: "saving" });
        const saved = await postJson<SearchApiOutcome | { error?: string }>(url, {
          ...body,
          overpass: { label: plan.data.label, elements: result.elements, radius: plan.data.radius },
        });
        await handleOutcome(saved.status, saved.data);
      } catch {
        setState({ phase: "error", message: "No se pudo conectar con el servidor" });
      }
    },
    [handleOutcome],
  );

  const start = useCallback((request: Record<string, unknown>) => runWithOverpass("/api/searches", request), [runWithOverpass]);

  const expand = useCallback(
    (searchId: string, body: { radiusFactor: number; extraSectorIds: string[] }) =>
      runWithOverpass(`/api/searches/${searchId}/expand`, { ...body, confirmed: true }),
    [runWithOverpass],
  );

  /** Continue analyzing the websites that were pending when the run stopped. */
  const resume = useCallback(
    async (searchId: string, pending: string[], found: number) => {
      cancelled.current = false;
      await analyze(searchId, pending, { found, incomplete: 0, shortfall: 0, notices: [] });
    },
    [analyze],
  );

  const cancel = useCallback(() => {
    cancelled.current = true;
  }, []);

  const reset = useCallback(() => setState({ phase: "idle" }), []);

  return { state, start, expand, resume, cancel, reset };
}
