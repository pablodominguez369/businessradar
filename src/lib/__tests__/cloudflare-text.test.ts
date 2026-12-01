import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ HttpError: class extends Error {} }));

import { parseJsonAnswer } from "@/lib/ai/cloudflare-text";

describe("parseJsonAnswer", () => {
  it("accepts already parsed objects", () => {
    expect(parseJsonAnswer({ a: 1 })).toEqual({ a: 1 });
  });
  it("strips code fences", () => {
    expect(parseJsonAnswer('```json\n{"a":2}\n```')).toEqual({ a: 2 });
  });
  it("extracts the object from surrounding text", () => {
    expect(parseJsonAnswer('Aquí tienes: {"a":3} ¡suerte!')).toEqual({ a: 3 });
  });
  it("throws on non JSON", () => {
    expect(() => parseJsonAnswer("nada")).toThrow();
  });
});

describe("lenient AI schemas", async () => {
  const { deepAnalysisSchema, unwrapAnswer } = await import("@/lib/ai/schemas");

  it("unwraps a nested answer", () => {
    expect(unwrapAnswer({ analysis: { summary: "x" } }, "summary")).toEqual({ summary: "x" });
    expect(unwrapAnswer('{"summary":"y"}', "summary")).toEqual({ summary: "y" });
  });

  it("accepts string problems and drops invalid items", () => {
    const parsed = deepAnalysisSchema.safeParse({
      summary: "Restaurante sin web",
      problems: ["No tiene web", { title: "Sin email", detail: null }, 42],
      sales_arguments: ["a", 3, "b"],
      confidence: "Alta",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.problems.map((p) => p.title)).toEqual(["No tiene web", "Sin email"]);
    expect(parsed.data.sales_arguments).toEqual(["a", "b"]);
    expect(parsed.data.confidence).toBe("alta");
  });

  it("fails only when nothing is usable", () => {
    expect(deepAnalysisSchema.safeParse({}).success).toBe(false);
  });
});
