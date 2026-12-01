import { WifiOff } from "lucide-react";

export const metadata = { title: "Sin conexión" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <WifiOff className="size-10 text-primary" />
      <h1 className="text-xl font-semibold">Sin conexión</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Business Radar necesita conexión para consultar y guardar prospectos. Vuelve a intentarlo cuando tengas red.
      </p>
    </main>
  );
}
