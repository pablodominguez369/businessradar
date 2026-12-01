"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import { checkOllama } from "@/lib/ai/ollama";
import type { ReportCompany } from "@/lib/export/records";
import { SCORING_FACTORS, type ScoringFactorId, type ScoringWeights } from "@/lib/scoring/weights";
import type { SourceInfo } from "@/lib/search/client-types";
import { deleteMyData, deleteUser, inviteUser, resetWeights, saveAi, saveSources, saveWeights, setUserRole } from "@/lib/settings/actions";

function Feedback({ error, success }: { error: string | null; success?: string | null }) {
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (success) return <p className="text-sm text-success">{success}</p>;
  return null;
}

/* ----------------------------- Sources ----------------------------- */

export function SourcesForm({ sources, isAdmin }: { sources: SourceInfo[]; isAdmin: boolean }) {
  const [config, setConfig] = useState<Record<string, boolean>>(Object.fromEntries(sources.map((source) => [source.id, source.enabled])));
  const { run, isPending, error } = useAction();
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Fuentes de datos</CardTitle>
        <CardDescription>Solo se consultan las fuentes activas. Si una falla o llega a su límite, la búsqueda se detiene y te pregunta.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {sources.map((source) => (
          <label key={source.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <Checkbox
              checked={config[source.id]}
              disabled={!isAdmin}
              onCheckedChange={(checked) => setConfig((current) => ({ ...current, [source.id]: checked === true }))}
              className="mt-0.5"
            />
            <span className="grid gap-1">
              <span className="font-medium">
                {source.label} {source.required && <Badge variant="secondary">necesaria para buscar</Badge>}
              </span>
              <span className="text-muted-foreground">{source.description}</span>
              <span className="text-xs text-muted-foreground">
                Límites: {source.limits} Límite diario de la app: {source.dailySoftLimit}. Usadas hoy: {source.usedToday}.
                {source.policyUrl && (
                  <>
                    {" "}
                    <a href={source.policyUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      Política de uso
                    </a>
                  </>
                )}
              </span>
            </span>
          </label>
        ))}
        {isAdmin && (
          <Button className="justify-self-start" disabled={isPending} onClick={() => run(() => saveSources(config), () => setSaved("Fuentes guardadas"))}>
            Guardar fuentes
          </Button>
        )}
        <Feedback error={error} success={saved} />
      </CardContent>
    </Card>
  );
}

/* ----------------------------- Weights ----------------------------- */

export function WeightsForm({ weights, isAdmin }: { weights: ScoringWeights; isAdmin: boolean }) {
  const [values, setValues] = useState<ScoringWeights>(weights);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (reset = false) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = reset ? await resetWeights() : await saveWeights(values);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else setMessage("rescored" in result && result.rescored !== undefined ? `Pesos guardados. ${result.rescored} prospectos recalculados.` : "Pesos guardados.");
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Pesos de puntuación</CardTitle>
        <CardDescription>
          Pesos globales (0 a 100) para calcular la puntuación de 0 a 100. Al guardar se recalculan todos los prospectos. Las
          puntuaciones individuales no se pueden editar.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(SCORING_FACTORS) as ScoringFactorId[]).map((factor) => (
            <div key={factor} className="grid grid-cols-[1fr_88px] items-center gap-3">
              <Label htmlFor={`weight-${factor}`} className="font-normal">
                {SCORING_FACTORS[factor]}
              </Label>
              <Input
                id={`weight-${factor}`}
                type="number"
                min={0}
                max={100}
                disabled={!isAdmin}
                value={values[factor]}
                onChange={(event) => setValues((current) => ({ ...current, [factor]: Math.max(0, Math.min(100, Number(event.target.value) || 0)) }))}
              />
            </div>
          ))}
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void submit()}>
              {busy && <Loader2 className="animate-spin" />}
              Guardar y recalcular
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void submit(true)}>
              Restaurar valores por defecto
            </Button>
          </div>
        )}
        <Feedback error={error} success={message} />
      </CardContent>
    </Card>
  );
}

/* ----------------------------- Local AI ----------------------------- */

export function AiForm({ config, isAdmin }: { config: { enabled: boolean; url: string; model: string }; isAdmin: boolean }) {
  const [values, setValues] = useState(config);
  const [test, setTest] = useState<string | null>(null);
  const { run, isPending, error } = useAction();
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>IA local (opcional)</CardTitle>
        <CardDescription>
          Ollama se ejecuta en tu ordenador y la app lo llama desde el navegador. Sin Ollama, las propuestas usan plantillas y reglas. No
          se usa ninguna API de pago.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={values.enabled} disabled={!isAdmin} onCheckedChange={(checked) => setValues((current) => ({ ...current, enabled: checked === true }))} />
          Activar mejora de propuestas con Ollama
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="ollama-url">URL de Ollama</Label>
            <Input id="ollama-url" value={values.url} disabled={!isAdmin} onChange={(event) => setValues((current) => ({ ...current, url: event.target.value }))} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ollama-model">Modelo</Label>
            <Input id="ollama-model" value={values.model} disabled={!isAdmin} onChange={(event) => setValues((current) => ({ ...current, model: event.target.value }))} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          En tu equipo: <code className="rounded bg-muted px-1">ollama pull {values.model}</code> y arranca Ollama permitiendo el origen de la
          app con <code className="rounded bg-muted px-1">OLLAMA_ORIGINS</code>.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              setTest("Probando…");
              const result = await checkOllama(values);
              setTest(result.ok ? `Conectado. Modelos: ${result.models.join(", ")}` : result.reason);
            }}
          >
            Probar conexión
          </Button>
          {isAdmin && (
            <Button disabled={isPending} onClick={() => run(() => saveAi(values), () => setSaved("Configuración guardada"))}>
              Guardar
            </Button>
          )}
        </div>
        {test && <p className="text-sm text-muted-foreground">{test}</p>}
        <Feedback error={error} success={saved} />
      </CardContent>
    </Card>
  );
}

/* ----------------------------- Users ----------------------------- */

export type UserRow = { id: string; email: string; name: string | null; role: "admin" | "collaborator"; activated: boolean };

export function UsersPanel({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const { run, isPending, error } = useAction();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"admin" | "collaborator">("collaborator");
  const [message, setMessage] = useState<string | null>(null);

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Usuarios y permisos</CardTitle>
        <CardDescription>
          Los colaboradores reciben un enlace de activación para fijar su contraseña. Los permisos por lista se gestionan en CRM → Listas.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_160px_auto] sm:items-end">
          <div className="grid gap-2">
            <Label htmlFor="invite-email">Email</Label>
            <Input id="invite-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invite-name">Nombre</Label>
            <Input id="invite-name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invite-role">Rol</Label>
            <NativeSelect id="invite-role" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
              <option value="collaborator">Colaborador</option>
              <option value="admin">Administrador</option>
            </NativeSelect>
          </div>
          <Button
            disabled={isPending || !email}
            onClick={() =>
              run(
                () => inviteUser({ email, fullName: fullName || undefined, role }),
                () => {
                  setMessage(`Invitación enviada a ${email}`);
                  setEmail("");
                  setFullName("");
                },
              )
            }
          >
            Invitar
          </Button>
        </div>
        <Feedback error={error} success={message} />
        <div className="relative overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Usuario</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Rol</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t">
                  <td className="px-3 py-2">
                    <p>{user.name ?? user.email}</p>
                    {user.name && <p className="text-xs text-muted-foreground">{user.email}</p>}
                  </td>
                  <td className="px-3 py-2">{user.activated ? <Badge variant="success">Activo</Badge> : <Badge variant="warning">Invitación pendiente</Badge>}</td>
                  <td className="px-3 py-2">
                    <NativeSelect
                      aria-label="Rol"
                      value={user.role}
                      disabled={user.id === currentUserId || isPending}
                      onChange={(event) => run(() => setUserRole(user.id, event.target.value as UserRow["role"]))}
                      className="h-8 w-40 text-xs"
                    >
                      <option value="collaborator">Colaborador</option>
                      <option value="admin">Administrador</option>
                    </NativeSelect>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {user.id !== currentUserId && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Borrar ${user.email}`}
                        onClick={() => {
                          if (window.confirm(`¿Borrar la cuenta de ${user.email}? También se borrarán los prospectos y el historial que le pertenecen.`)) {
                            run(() => deleteUser(user.id));
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ----------------------------- Export and backup ----------------------------- */

export function ExportPanel({ lists, searches }: { lists: Array<{ id: string; name: string }>; searches: Array<{ id: string; label: string }> }) {
  const [scope, setScope] = useState("all");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const href = (format: string) => `/api/export?format=${format}&scope=${encodeURIComponent(scope)}`;

  const downloadPdf = async () => {
    setPdfBusy(true);
    setError(null);
    try {
      const response = await fetch(href("report"));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { generatedAt: string; companies: ReportCompany[] };
      // jsPDF is loaded only when needed to keep the settings page light.
      const { buildReportPdf } = await import("@/lib/export/pdf");
      const selectedLabel =
        scope === "all" ? "Todos los prospectos" : scope === "saved" ? "Prospectos guardados" : (lists.find((list) => `list:${list.id}` === scope)?.name ?? searches.find((search) => `search:${search.id}` === scope)?.label ?? "Selección");
      const doc = buildReportPdf(data.companies, { title: `Informe · ${selectedLabel}`, generatedAt: data.generatedAt });
      doc.save(`business-radar-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch {
      setError("No se pudo generar el PDF");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Exportación y copia de seguridad</CardTitle>
        <CardDescription>Exporta los prospectos que puedes ver. El PDF incluye resumen, gráficos y fichas.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid max-w-md gap-2">
          <Label htmlFor="export-scope">Qué exportar</Label>
          <NativeSelect id="export-scope" value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="all">Todos los prospectos</option>
            <option value="saved">Solo guardados</option>
            {lists.length > 0 && (
              <optgroup label="Listas">
                {lists.map((list) => (
                  <option key={list.id} value={`list:${list.id}`}>
                    {list.name}
                  </option>
                ))}
              </optgroup>
            )}
            {searches.length > 0 && (
              <optgroup label="Búsquedas">
                {searches.map((search) => (
                  <option key={search.id} value={`search:${search.id}`}>
                    {search.label}
                  </option>
                ))}
              </optgroup>
            )}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={href("csv")}>
              <FileText />
              CSV
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={href("xlsx")}>
              <FileSpreadsheet />
              Excel
            </a>
          </Button>
          <Button variant="outline" disabled={pdfBusy} onClick={() => void downloadPdf()}>
            {pdfBusy ? <Loader2 className="animate-spin" /> : <FileText />}
            PDF con gráficos y fichas
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button asChild>
            <a href="/api/export?format=backup">
              <Download />
              Descargar copia de seguridad completa
            </a>
          </Button>
          <span className="text-xs text-muted-foreground">JSON con prospectos, listas, notas, actividad, tareas, búsquedas y ajustes.</span>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

/* ----------------------------- Privacy ----------------------------- */

export function PrivacyPanel() {
  const { run, isPending, error } = useAction();
  const [confirmation, setConfirmation] = useState("");
  const [done, setDone] = useState(false);

  return (
    <Card className="gap-4 border-destructive/30">
      <CardHeader>
        <CardTitle>Eliminar mis datos</CardTitle>
        <CardDescription>
          Borra todas tus búsquedas y los prospectos que te pertenecen, con sus notas, actividad y tareas. No se puede deshacer:
          descarga antes una copia de seguridad.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-2">
        <div className="grid gap-2">
          <Label htmlFor="delete-confirm">Escribe BORRAR para confirmar</Label>
          <Input id="delete-confirm" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-48" />
        </div>
        <Button variant="destructive" disabled={isPending || confirmation.trim().toUpperCase() !== "BORRAR"} onClick={() => run(() => deleteMyData(confirmation), () => setDone(true))}>
          Eliminar mis datos
        </Button>
        <Feedback error={error} success={done ? "Datos eliminados" : null} />
      </CardContent>
    </Card>
  );
}
