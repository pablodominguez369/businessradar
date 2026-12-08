"use client";

import { useRef, useState } from "react";
import { Download, ImagePlus, Loader2, MonitorSmartphone, RefreshCw, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BrandDisplay } from "@/lib/brand/service";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Error HTTP ${response.status}`);
  return data;
}

/** Website mockup built from the business's logo, colors and photos plus texts written by the AI. */
export function MockupDialog({
  companyId,
  companyName,
  hasMockup,
  canEdit,
  aiConfigured,
}: {
  companyId: string;
  companyName: string;
  hasMockup: boolean;
  canEdit: boolean;
  aiConfigured: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [brand, setBrand] = useState<BrandDisplay | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exists, setExists] = useState(hasMockup);
  const [designNotes, setDesignNotes] = useState<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const step = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Algo ha fallado");
    } finally {
      setBusy(null);
    }
  };

  const loadPreview = async () => {
    // Cache-busting query so a regenerated preview is not served from the browser cache.
    setImage(`/api/companies/${companyId}/mockup/image?v=${Date.now()}`);
  };


  const runGeneration = async () => {
    const data = await call<{ mockup: { content: { design_notes?: string } } }>(`/api/companies/${companyId}/mockup`, { method: "POST" });
    setDesignNotes(data.mockup.content.design_notes || null);
    setExists(true);
    await loadPreview();
    const refreshed = await call<{ brand: BrandDisplay }>(`/api/companies/${companyId}/brand`);
    setBrand(refreshed.brand);
  };

  const openDialog = () => {
    setOpen(true);
    void step("Cargando…", async () => {
      const data = await call<{ brand: BrandDisplay }>(`/api/companies/${companyId}/brand`);
      setBrand(data.brand);
      if (exists) {
        await loadPreview();
        return;
      }
      // First open: build the whole simulation automatically (brand, texts and photos).
      if (canEdit && aiConfigured) {
        setBusy("La IA está creando la web y sus fotos… (hasta 1 minuto)");
        await runGeneration();
      }
    });
  };

  const extract = () =>
    step("Leyendo logo, colores y fotos de su web…", async () => {
      const data = await call<{ brand: BrandDisplay }>(`/api/companies/${companyId}/brand`, { method: "POST" });
      setBrand(data.brand);
    });

  const upload = (kind: "logo" | "photo", files: FileList | null) =>
    step(kind === "logo" ? "Subiendo logo y leyendo sus colores…" : "Subiendo fotos…", async () => {
      for (const file of Array.from(files ?? []).slice(0, kind === "logo" ? 1 : 6)) {
        const form = new FormData();
        form.set("kind", kind);
        form.set("file", file);
        const data = await call<{ brand: BrandDisplay }>(`/api/companies/${companyId}/brand/upload`, { method: "POST", body: form });
        setBrand(data.brand);
      }
    });

  const generate = () => step("La IA está creando la web y sus fotos… (hasta 1 minuto)", runGeneration);


  return (
    <>
      <Button variant="ghost" onClick={openDialog}>
        <MonitorSmartphone />
        Ver cómo quedaría su web
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Cómo quedaría la web de {companyName}</DialogTitle>
            <DialogDescription>
              Es solo una imagen de muestra para enseñársela al cliente: no se crea ni se publica ninguna web. La IA mira su logo y sus fotos reales (de su web, de Google Maps o las que subas) y lee su web para diseñar una página a su medida: elige la foto de portada, el estilo y las secciones (carta y reservas, tienda con carrito, servicios y cita…). Si faltan fotos, crea algunas de ejemplo. Si subes fotos nuevas, pulsa «Rehacer con IA» para que las tenga en cuenta.
            </DialogDescription>
          </DialogHeader>

          <section className="grid gap-3 rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-4">
              {brand?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={brand.logoUrl} alt="Logo" className="h-14 w-auto max-w-32 rounded bg-white object-contain p-1" />
              ) : (
                <span className="grid h-14 w-24 place-items-center rounded border border-dashed text-xs text-muted-foreground">Sin logo</span>
              )}
              <div className="flex items-center gap-1">
                {brand?.colors ? (
                  Object.entries(brand.colors).map(([key, color]) => (
                    <span key={key} title={`${key}: ${color}`} className="size-8 rounded-full border" style={{ background: color }} />
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">Sin colores todavía</span>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                {brand?.colorSource === "ai" ? "Colores sacados del logo por la IA" : brand?.colorSource === "logo" ? "Colores medidos en su logo" : brand?.colorSource === "website" ? "Colores de su web" : ""}
                {brand?.mood ? ` · Estilo: ${brand.mood}` : ""}
              </span>
            </div>
            {brand && brand.photoUrls.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {brand.photoUrls.map((url) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={url} src={url} alt="" className="h-20 w-28 shrink-0 rounded object-cover" />
                ))}
              </div>
            )}
            {brand?.notes.map((note) => (
              <p key={note} className="text-xs text-muted-foreground">
                {note}
              </p>
            ))}
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void extract()}>
                  <RefreshCw />
                  Leer de su web
                </Button>
                <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => logoInput.current?.click()}>
                  <ImagePlus />
                  Subir logo
                </Button>
                <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => photoInput.current?.click()}>
                  <ImagePlus />
                  Subir fotos
                </Button>
                <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void upload("logo", event.target.files)} />
                <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => void upload("photo", event.target.files)} />
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Facebook e Instagram no permiten leer sus páginas automáticamente: si el negocio solo tiene redes, guarda su logo y
              algunas fotos desde allí y súbelas aquí.
            </p>
          </section>

          {busy && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <Loader2 className="size-4 animate-spin" />
              {busy}
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {designNotes && <p className="text-sm text-muted-foreground">Por qué este diseño: {designNotes}</p>}

          <div className="flex flex-wrap gap-2">
            {canEdit && aiConfigured && (
              <Button disabled={Boolean(busy)} onClick={() => void generate()}>
                <Wand2 />
                {exists ? "Rehacer con IA" : "Crear vista previa"}
              </Button>
            )}
            {image && (
              <>
                <Button variant="outline" asChild>
                  <a href={image} target="_blank" rel="noopener">
                    <MonitorSmartphone />
                    Ver en grande
                  </a>
                </Button>
                <Button variant="outline" asChild>
                  <a href={`/api/companies/${companyId}/mockup/image?download=1`}>
                    <Download />
                    Descargar imagen
                  </a>
                </Button>
              </>
            )}
            {!aiConfigured && <p className="text-sm text-muted-foreground">Añade GEMINI_API_KEY en Vercel para crear la vista previa.</p>}
          </div>

          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={`Vista previa de cómo quedaría la web de ${companyName}`}
              className="w-full rounded-lg border bg-white"
              onError={() => setError("No se pudo dibujar la vista previa. Pulsa «Rehacer con IA» o inténtalo más tarde.")}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
