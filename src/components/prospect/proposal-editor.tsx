"use client";

import { useState } from "react";
import { Mail, RotateCcw, Save, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { MockupDialog } from "@/components/ai/mockup-dialog";
import { useAction } from "@/hooks/use-action";
import { buildProposalPrompt, checkOllama, generateWithOllama, type OllamaConfig } from "@/lib/ai/ollama";
import { saveProposal } from "@/lib/crm/actions";
import { SERVICES, SERVICE_IDS, type ServiceId } from "@/lib/domain/services";
import type { Signal } from "@/lib/domain/signals";
import { buildProposal, mailtoHref } from "@/lib/proposals/template";

export function ProposalEditor({
  company,
  savedProposal,
  recommended,
  signals,
  ai,
  senderName,
  canEdit,
  hasMockup,
  aiConfigured,
}: {
  company: { id: string; name: string; sector: string | null; city: string | null; email: string | null };
  savedProposal: string | null;
  recommended: ServiceId[];
  signals: Signal[];
  ai: OllamaConfig;
  senderName: string | null;
  canEdit: boolean;
  hasMockup: boolean;
  aiConfigured: boolean;
}) {
  const [service, setService] = useState<ServiceId>(recommended[0] ?? "web_development");
  const generated = buildProposal({ companyName: company.name, sector: company.sector, city: company.city, signals, service, senderName });
  const [subject, setSubject] = useState(generated.subject);
  const [body, setBody] = useState(savedProposal ?? generated.body);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const { run, isPending, error } = useAction();
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const regenerate = (next: ServiceId) => {
    setService(next);
    const proposal = buildProposal({ companyName: company.name, sector: company.sector, city: company.city, signals, service: next, senderName });
    setSubject(proposal.subject);
    setBody(proposal.body);
  };

  const improveWithAi = async () => {
    setAiBusy(true);
    setAiStatus(null);
    const status = await checkOllama(ai);
    if (!status.ok) {
      setAiStatus(`IA local no disponible: ${status.reason}. Se mantiene la plantilla.`);
      setAiBusy(false);
      return;
    }
    try {
      const prompt = buildProposalPrompt(
        body,
        signals.filter((signal) => signal.kind === "fact").map((signal) => signal.label),
        signals.filter((signal) => signal.kind === "inference").map((signal) => signal.label),
      );
      setBody(await generateWithOllama(ai, prompt));
      setAiStatus(`Texto mejorado con ${ai.model} (local). Revísalo antes de enviarlo.`);
    } catch (cause) {
      setAiStatus(`La IA local falló (${cause instanceof Error ? cause.message : "error"}). Se mantiene el texto anterior.`);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Propuesta comercial</CardTitle>
        <CardDescription>
          Edítala y ábrela en tu aplicación de correo para revisarla y enviarla tú. La app nunca envía emails.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
          <div className="grid gap-2">
            <Label htmlFor="proposal-service">Servicio</Label>
            <NativeSelect id="proposal-service" value={service} onChange={(event) => regenerate(event.target.value as ServiceId)}>
              {SERVICE_IDS.map((id) => (
                <option key={id} value={id}>
                  {SERVICES[id].short}
                  {recommended.includes(id) ? " (recomendado)" : ""}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="proposal-subject">Asunto</Label>
            <Input id="proposal-subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="proposal-body">Mensaje</Label>
          <Textarea id="proposal-body" value={body} onChange={(event) => setBody(event.target.value)} className="min-h-72" />
        </div>
        {aiStatus && <p className="text-sm text-muted-foreground">{aiStatus}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href={mailtoHref(company.email, subject, body)}>
              <Mail />
              Abrir en mi correo
            </a>
          </Button>
          <Button
            variant="outline"
            disabled={!canEdit || isPending}
            onClick={() => run(() => saveProposal(company.id, body), () => setSavedAt(new Date()))}
          >
            <Save />
            Guardar texto
          </Button>
          <Button variant="ghost" onClick={() => regenerate(service)}>
            <RotateCcw />
            Restaurar plantilla
          </Button>
          {ai.enabled && (
            <Button variant="ghost" disabled={aiBusy} onClick={() => void improveWithAi()}>
              <Sparkles />
              {aiBusy ? "Generando…" : "Mejorar con IA local"}
            </Button>
          )}
          <MockupDialog
            companyId={company.id}
            companyName={company.name}
            hasMockup={hasMockup}
            canEdit={canEdit}
            aiConfigured={aiConfigured}
          />
        </div>
        {!company.email && (
          <p className="text-xs text-muted-foreground">No hay email publicado: el correo se abrirá sin destinatario.</p>
        )}
        {savedAt && <p className="text-xs text-muted-foreground">Guardado a las {savedAt.toLocaleTimeString("es-ES")}.</p>}
      </CardContent>
    </Card>
  );
}
