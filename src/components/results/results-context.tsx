"use client";

import { createContext, useContext } from "react";

import type { ResultRow, SortState } from "@/lib/search/results";

export type ResultsContextValue = {
  rows: ResultRow[];
  selectedId: string | null;
  hoveredId: string | null;
  sort: SortState;
  /** source tells the other views whether to scroll into view */
  select: (id: string | null, source: "table" | "cards" | "map") => void;
  hover: (id: string | null) => void;
  setSort: (sort: SortState) => void;
  toggleSaved: (row: ResultRow) => void;
  lastSelectSource: "table" | "cards" | "map" | null;
};

export const ResultsContext = createContext<ResultsContextValue | null>(null);

export function useResults() {
  const value = useContext(ResultsContext);
  if (!value) throw new Error("useResults must be used inside <ResultsContext>");
  return value;
}
