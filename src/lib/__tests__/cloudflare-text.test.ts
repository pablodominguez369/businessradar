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
