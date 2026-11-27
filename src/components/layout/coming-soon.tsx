import { Construction } from "lucide-react";

export function ComingSoon({ phase, items }: { phase: number; items: string[] }) {
  return (
    <div className="rounded-xl border border-dashed p-8">
      <div className="flex items-center gap-2 text-sm font-medium text-primary">
        <Construction className="size-4" />
        En construcción · Fase {phase}
      </div>
      <ul className="mt-4 grid gap-1.5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item}>• {item}</li>
        ))}
      </ul>
    </div>
  );
}
