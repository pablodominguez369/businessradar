"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Gauge, Info, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ChipToggle } from "@/components/ui/chip-toggle";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSearchRunner } from "@/hooks/use-search-runner";
import { SECTORS } from "@/lib/domain/sectors";
import { SERVICES, SERVICE_IDS, type ServiceId } from "@/lib/domain/services";
import { OPPORTUNITY_TYPES, OPPORTUNITY_TYPE_IDS, type OpportunityType } from "@/lib/domain/signals";
import { ANDALUSIAN_PROVINCES, ZONE_PRESETS } from "@/lib/domain/zones";
import type { SourceInfo } from "@/lib/search/client-types";
import type { SearchRequestInput } from "@/lib/search/schema";
import { estimateUsage, type SourceId } from "@/lib/sources/catalog";
import { SearchProgress } from "./search-progress";

const formSchema = z
  .object({
    mode: z.enum(["quick", "advanced"]),
    zonePreset: z.string(),
    place: z.string().trim(),
    province: z.string(),
    radiusKm: z.string(),
    sectorIds: z.array(z.string()).min(1, { error: "Elige al menos un sector" }),
    targetCount: z.number({ error: "Indica una cantidad" }).int().min(1, { error: "Mínimo 1" }).max(500, { error: "Máximo 500" }),
    services: z.array(z.string()).min(1, { error: "Elige al menos un servicio" }),
    sources: z.array(z.string()),
    opportunityTypes: z.array(z.string()),
    scoreMin: z.number().min(0).max(100),
    scoreMax: z.number().min(0).max(100),
    recommendedService: z.string(),
    website: z.enum(["any", "with", "without"]),
    openedAfter: z.string(),
    ratingMin: z.string(),
    reviewsMin: z.string(),
    requirePhone: z.boolean(),
    requireEmail: z.boolean(),
    requireWebsite: z.boolean(),
    status: z.enum(["any", "new", "saved", "contacted"]),
    confidence: z.enum(["any", "high", "medium", "low"]),
  })
  .refine((value) => value.zonePreset !== "custom" || value.place.length >= 2, {
    error: "Escribe una ciudad o municipio",
    path: ["place"],
  })
  .refine((value) => value.scoreMin <= value.scoreMax, {
    error: "La puntuación mínima no puede superar la máxima",
    path: ["scoreMax"],
  });

type FormValues = z.infer<typeof formSchema>;

const DEFAULTS: FormValues = {
  mode: "quick",
  zonePreset: "jerez",
  place: "",
  province: "Cádiz",
  radiusKm: "",
  sectorIds: ["hospitality"],
  targetCount: 50,
  services: [...SERVICE_IDS],
  sources: [],
  opportunityTypes: [],
  scoreMin: 0,
  scoreMax: 100,
  recommendedService: "",
  website: "any",
  openedAfter: "",
  ratingMin: "",
  reviewsMin: "",
  requirePhone: false,
  requireEmail: false,
  requireWebsite: false,
  status: "any",
  confidence: "any",
};

function toRequest(values: FormValues, enabledSources: SourceId[]): SearchRequestInput {
  const radius = values.radiusKm ? Number(values.radiusKm) : null;
  const zone =
    values.zonePreset === "custom"
      ? { place: values.place, province: values.province || undefined, radiusKm: radius ?? 10 }
      : { presetId: values.zonePreset, radiusKm: values.mode === "advanced" ? radius : null };

  return {
    mode: values.mode,
    zone,
    sectorIds: values.sectorIds,
    targetCount: values.targetCount,
    services: values.services as ServiceId[],
    sources: values.mode === "advanced" && values.sources.length ? (values.sources as SourceId[]) : enabledSources,
    filters:
      values.mode === "advanced"
        ? {
            opportunityTypes: values.opportunityTypes as OpportunityType[],
            scoreMin: values.scoreMin,
            scoreMax: values.scoreMax,
            recommendedService: (values.recommendedService || null) as ServiceId | null,
            website: values.website,
            openedAfter: values.openedAfter || null,
            ratingMin: values.ratingMin ? Number(values.ratingMin) : null,
            reviewsMin: values.reviewsMin ? Number(values.reviewsMin) : null,
            requirePhone: values.requirePhone,
            requireEmail: values.requireEmail,
            requireWebsite: values.requireWebsite,
            status: values.status,
            confidence: values.confidence,
          }
        : undefined,
  };
}

function toggle<T extends string>(list: T[], value: T) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function SearchForm({ sources }: { sources: SourceInfo[] }) {
  const router = useRouter();
  const runner = useSearchRunner();
  const [lastRequest, setLastRequest] = useState<SearchRequestInput | null>(null);
  const [deepAi, setDeepAi] = useState(false);
  const enabledSources = useMemo(() => sources.filter((source) => source.enabled).map((source) => source.id), [sources]);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { ...DEFAULTS, sources: enabledSources },
  });

  const values = useWatch({ control });
  const mode = values.mode ?? "quick";
  const selectedSources = (mode === "advanced" ? values.sources : enabledSources) as SourceId[];
  const estimate = estimateUsage(values.targetCount || 0, selectedSources ?? []);
  const busy = runner.state.phase === "querying" || runner.state.phase === "analyzing";

  useEffect(() => {
    if (runner.state.phase === "done") {
      router.push(`/resultados?search=${runner.state.searchId}${deepAi ? "&ai=1" : ""}`);
    }
  }, [runner.state, router, deepAi]);

  const onSubmit = (formValues: FormValues) => {
    const request = toRequest(formValues, enabledSources);
    setLastRequest(request);
    void runner.start(request);
  };

  const missingRequired = sources.filter((source) => source.required && !source.enabled);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-6" noValidate>
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <Tabs value={field.value} onValueChange={(value) => field.onChange(value)}>
            <TabsList>
              <TabsTrigger value="quick">Búsqueda rápida</TabsTrigger>
              <TabsTrigger value="advanced">Búsqueda avanzada</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      />

      {missingRequired.length > 0 && (
        <p role="alert" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
          Fuentes necesarias desactivadas en Ajustes: {missingRequired.map((source) => source.label).join(", ")}. La búsqueda
          no podrá ejecutarse hasta que las actives.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Criterios</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="zonePreset">Zona</Label>
                  <NativeSelect id="zonePreset" {...register("zonePreset")}>
                    {ZONE_PRESETS.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label}
                      </option>
                    ))}
                    <option value="custom">Otra ciudad o municipio…</option>
                  </NativeSelect>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="targetCount">Cantidad objetivo</Label>
                  <Input
                    id="targetCount"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    aria-invalid={Boolean(errors.targetCount)}
                    {...register("targetCount", { valueAsNumber: true })}
                  />
                  {errors.targetCount && <p className="text-sm text-destructive">{errors.targetCount.message}</p>}
                </div>
              </div>

              {(values.zonePreset === "custom" || mode === "advanced") && (
                <div className="grid gap-4 sm:grid-cols-3">
                  {values.zonePreset === "custom" && (
                    <>
                      <div className="grid gap-2">
                        <Label htmlFor="place">Ciudad o municipio</Label>
                        <Input id="place" placeholder="Ej. Sanlúcar de Barrameda" aria-invalid={Boolean(errors.place)} {...register("place")} />
                        {errors.place && <p className="text-sm text-destructive">{errors.place.message}</p>}
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="province">Provincia</Label>
                        <NativeSelect id="province" {...register("province")}>
                          {ANDALUSIAN_PROVINCES.map((province) => (
                            <option key={province} value={province}>
                              {province}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    </>
                  )}
                  <div className="grid gap-2">
                    <Label htmlFor="radiusKm">Radio (km)</Label>
                    <Input
                      id="radiusKm"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      placeholder={values.zonePreset === "custom" ? "10" : "Área completa"}
                      {...register("radiusKm")}
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-2">
                <Label>Sector</Label>
                <Controller
                  control={control}
                  name="sectorIds"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {SECTORS.map((sector) => (
                        <ChipToggle
                          key={sector.id}
                          selected={field.value.includes(sector.id)}
                          onToggle={() => field.onChange(toggle(field.value, sector.id))}
                        >
                          {sector.label}
                        </ChipToggle>
                      ))}
                    </div>
                  )}
                />
                {errors.sectorIds && <p className="text-sm text-destructive">{errors.sectorIds.message}</p>}
              </div>

              <div className="grid gap-2">
                <Label>Servicios que quieres ofrecer</Label>
                <Controller
                  control={control}
                  name="services"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {SERVICE_IDS.map((service) => (
                        <ChipToggle
                          key={service}
                          selected={field.value.includes(service)}
                          onToggle={() => field.onChange(toggle(field.value, service))}
                        >
                          {SERVICES[service].label}
                        </ChipToggle>
                      ))}
                    </div>
                  )}
                />
                {errors.services && <p className="text-sm text-destructive">{errors.services.message}</p>}
              </div>
            </CardContent>
          </Card>

          {mode === "advanced" && (
            <Card>
              <CardHeader>
                <CardTitle>Filtros avanzados</CardTitle>
                <CardDescription>Se aplican sobre los resultados. Todo lo encontrado queda guardado y puedes quitar los filtros después.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5">
                <div className="grid gap-2">
                  <Label>Tipo de oportunidad</Label>
                  <Controller
                    control={control}
                    name="opportunityTypes"
                    render={({ field }) => (
                      <div className="flex flex-wrap gap-2">
                        {OPPORTUNITY_TYPE_IDS.map((type) => (
                          <ChipToggle key={type} selected={field.value.includes(type)} onToggle={() => field.onChange(toggle(field.value, type))}>
                            {OPPORTUNITY_TYPES[type]}
                          </ChipToggle>
                        ))}
                      </div>
                    )}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="grid gap-2">
                    <Label htmlFor="scoreMin">Puntuación mínima</Label>
                    <Input id="scoreMin" type="number" min={0} max={100} {...register("scoreMin", { valueAsNumber: true })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="scoreMax">Puntuación máxima</Label>
                    <Input id="scoreMax" type="number" min={0} max={100} aria-invalid={Boolean(errors.scoreMax)} {...register("scoreMax", { valueAsNumber: true })} />
                    {errors.scoreMax && <p className="text-sm text-destructive">{errors.scoreMax.message}</p>}
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="recommendedService">Servicio recomendado</Label>
                    <NativeSelect id="recommendedService" {...register("recommendedService")}>
                      <option value="">Cualquiera</option>
                      {SERVICE_IDS.map((service) => (
                        <option key={service} value={service}>
                          {SERVICES[service].short}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="website">Presencia de web</Label>
                    <NativeSelect id="website" {...register("website")}>
                      <option value="any">Indiferente</option>
                      <option value="without">Sin web</option>
                      <option value="with">Con web</option>
                    </NativeSelect>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="openedAfter">Abierta desde</Label>
                    <Input id="openedAfter" type="date" {...register("openedAfter")} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="ratingMin">Valoración mínima</Label>
                    <Input id="ratingMin" type="number" step="0.1" min={0} max={5} {...register("ratingMin")} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="reviewsMin">Reseñas mínimas</Label>
                    <Input id="reviewsMin" type="number" min={0} {...register("reviewsMin")} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="confidence">Nivel de confianza</Label>
                    <NativeSelect id="confidence" {...register("confidence")}>
                      <option value="any">Cualquiera</option>
                      <option value="high">Alto</option>
                      <option value="medium">Medio</option>
                      <option value="low">Bajo</option>
                    </NativeSelect>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="status">Estado</Label>
                    <NativeSelect id="status" {...register("status")}>
                      <option value="any">Todos</option>
                      <option value="new">Nuevos</option>
                      <option value="saved">Ya guardados</option>
                      <option value="contacted">Ya contactados</option>
                    </NativeSelect>
                  </div>
                </div>

                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                  Las fuentes gratuitas actuales (OpenStreetMap) no publican valoraciones ni reseñas, y casi nunca la fecha de
                  apertura. Si usas esos filtros, las empresas sin ese dato no se mostrarán.
                </p>

                <div className="grid gap-2">
                  <Label>Contacto disponible</Label>
                  <div className="flex flex-wrap gap-4 text-sm">
                    {(
                      [
                        ["requirePhone", "Teléfono"],
                        ["requireEmail", "Email"],
                        ["requireWebsite", "Web"],
                      ] as const
                    ).map(([name, label]) => (
                      <Controller
                        key={name}
                        control={control}
                        name={name}
                        render={({ field }) => (
                          <label className="flex items-center gap-2">
                            <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                            {label}
                          </label>
                        )}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="grid h-fit gap-4 lg:sticky lg:top-8">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Gauge className="size-4 text-primary" />
                Fuentes y consumo estimado
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {sources.map((source) => {
                const active = selectedSources?.includes(source.id);
                const needed = estimate[source.id] ?? 0;
                const overLimit = active && source.usedToday + needed > source.dailySoftLimit;
                return (
                  <div key={source.id} className="grid gap-1 rounded-lg border p-3 text-sm">
                    <div className="flex items-start gap-2">
                      {mode === "advanced" ? (
                        <Checkbox
                          checked={active}
                          disabled={!source.enabled || source.required}
                          onCheckedChange={() =>
                            setValue("sources", toggle((values.sources ?? []) as string[], source.id), { shouldDirty: true })
                          }
                          aria-label={source.label}
                          className="mt-0.5"
                        />
                      ) : null}
                      <span className={active ? "font-medium" : "text-muted-foreground line-through"}>{source.label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{source.limits}</p>
                    <p className={`text-xs ${overLimit ? "text-warning" : "text-muted-foreground"}`}>
                      Hoy: {source.usedToday} / {source.dailySoftLimit} · esta búsqueda: ~{active ? needed : 0}
                      {!source.enabled && " · desactivada en Ajustes"}
                    </p>
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">
                No se garantiza alcanzar la cantidad objetivo: se mostrará lo que encuentren las fuentes y podrás decidir si
                ampliar la búsqueda.
              </p>
            </CardContent>
          </Card>

          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <Checkbox checked={deepAi} onCheckedChange={(checked) => setDeepAi(checked === true)} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="font-medium">Análisis profundo con IA</span>
              <span className="text-xs text-muted-foreground">
                Al terminar, la IA (Gemini gratis) analiza los 10 mejores prospectos. Tarda 1–3 minutos más.
              </span>
            </span>
          </label>

          <Button type="submit" size="lg" disabled={busy || missingRequired.length > 0}>
            <Search />
            Buscar
          </Button>

          <SearchProgress
            state={runner.state}
            onCancel={runner.cancel}
            onDismiss={runner.reset}
            onRetry={() => lastRequest && void runner.start(lastRequest)}
            onResume={(searchId, pending, found) => void runner.resume(searchId, pending, found)}
            onViewResults={(searchId) => router.push(`/resultados?search=${searchId}`)}
          />
        </div>
      </div>
    </form>
  );
}
