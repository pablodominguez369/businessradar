import { scoreLevel } from "@/lib/scoring/score";
import { cn } from "@/lib/utils";

export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  const level = scoreLevel(score);
  return (
    <span
      title={`Puntuación ${score}/100 · prioridad ${level === "high" ? "alta" : level === "medium" ? "media" : "baja"}`}
      className={cn(
        "inline-flex h-7 min-w-10 items-center justify-center rounded-md px-1.5 text-sm font-semibold tabular-nums",
        level === "high" && "bg-primary text-primary-foreground",
        level === "medium" && "bg-primary/25 text-foreground",
        level === "low" && "bg-muted text-muted-foreground",
        className,
      )}
    >
      {score}
    </span>
  );
}
