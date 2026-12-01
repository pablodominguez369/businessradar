import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import { SCORING_FACTORS, WEBSITE_QUALITY_FACTORS, type ScoringFactorId, type ScoringWeights } from "./weights";

export type ScoreResult = {
  score: number;
  level: "high" | "medium" | "low";
  factors: ScoreFactor[];
};

export function scoreLevel(score: number): ScoreResult["level"] {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

export const SCORE_LEVEL_LABELS: Record<ScoreResult["level"], string> = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

/**
 * Score 0-100 = weighted share of the applicable factors that are present.
 * Website-quality factors are not applicable to companies without a website (and vice versa),
 * so both kinds of companies can reach the full range. Each factor's contribution is reported.
 */
export function computeScore(signals: Signal[], hasWebsite: boolean, weights: ScoringWeights): ScoreResult {
  const applicable = (Object.keys(weights) as ScoringFactorId[]).filter((factor) => {
    if (factor === "no_website") return !hasWebsite;
    if (WEBSITE_QUALITY_FACTORS.includes(factor)) return hasWebsite;
    return true;
  });

  const denominator = applicable.reduce((sum, factor) => sum + weights[factor], 0);
  if (denominator <= 0) return { score: 0, level: "low", factors: [] };

  const factors: ScoreFactor[] = [];
  let total = 0;

  for (const factor of applicable) {
    const matching = signals.filter((signal) => signal.code === factor);
    if (matching.length === 0) continue;
    // Strongest evidence wins; a fact outranks an inference of equal strength.
    const best = matching.reduce((a, b) =>
      b.strength > a.strength || (b.strength === a.strength && b.kind === "fact") ? b : a,
    );
    const strength = Math.max(0, Math.min(1, best.strength));
    const points = (100 * weights[factor] * strength) / denominator;
    total += points;
    factors.push({
      code: factor,
      label: SCORING_FACTORS[factor],
      weight: weights[factor],
      strength,
      points: Math.round(points * 10) / 10,
      kind: best.kind,
    });
  }

  const score = Math.max(0, Math.min(100, Math.round(total)));
  factors.sort((a, b) => b.points - a.points);
  return { score, level: scoreLevel(score), factors };
}
