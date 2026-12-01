import { ExternalLink, Globe, Mail, MapPin, Phone, Share2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SERVICES, type ServiceId } from "@/lib/domain/services";
import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import { SCORE_LEVEL_LABELS, scoreLevel } from "@/lib/scoring/score";
import { CONFIDENCE_LABELS } from "@/lib/search/results";
import { SOURCES, type SourceId } from "@/lib/sources/catalog";

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });

function Unverified({ field, unverified }: { field: string; unverified: string[] }) {
  return unverified.includes(field) ? (
    <Badge variant="warning" className="ml-2">
      sin verificar
    </Badge>
  ) : null;
}

export function ContactCard({
  company,
}: {
  company: {
    name: string;
    phone: string | null;
    email: string | null;
    website: string | null;
    socials: string[];
    address: string | null;
    city: string | null;
    province: string | null;
    postalCode: string | null;
    openedAt: string | null;
    rating: number | null;
    reviewCount: number | null;
    unverified: string[];
  };
}) {
  const location = [company.address, company.postalCode, company.city, company.province].filter(Boolean).join(", ");
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Contacto</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 text-muted-foreground" />
          {location || <span className="text-muted-foreground">Sin dirección</span>}
        </p>
        <p className="flex items-center gap-2">
          <Phone className="size-4 text-muted-foreground" />
          {company.phone ? <a href={`tel:${company.phone.replace(/\s/g, "")}`} className="hover:text-primary">{company.phone}</a> : <span className="text-muted-foreground">No disponible</span>}
          <Unverified field="phone" unverified={company.unverified} />
        </p>
        <p className="flex items-center gap-2">
          <Mail className="size-4 text-muted-foreground" />
          {company.email ? <a href={`mailto:${company.email}`} className="hover:text-primary">{company.email}</a> : <span className="text-muted-foreground">No disponible</span>}
          <Unverified field="email" unverified={company.unverified} />
        </p>
        <p className="flex items-center gap-2">
          <Globe className="size-4 text-muted-foreground" />
          {company.website ? (
            <a href={company.website} target="_blank" rel="noopener noreferrer nofollow" className="truncate hover:text-primary">
              {company.website.replace(/^https?:\/\//, "")}
            </a>
          ) : (
            <span className="text-muted-foreground">
              Sin web conocida ·{" "}
              <a
                href={`https://www.google.com/search?q=${encodeURIComponent([company.name, company.city ?? company.province].filter(Boolean).join(" "))}`}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                comprobar en Google <ExternalLink className="size-3" />
              </a>
            </span>
          )}
          <Unverified field="website" unverified={company.unverified} />
        </p>
        {company.socials.length > 0 && (
          <div className="flex items-start gap-2">
            <Share2 className="mt-0.5 size-4 text-muted-foreground" />
            <div className="grid gap-1">
              {company.socials.map((url) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer nofollow" className="truncate hover:text-primary">
                  {url.replace(/^https?:\/\/(www\.)?/, "")}
                </a>
              ))}
            </div>
          </div>
        )}
        <dl className="grid grid-cols-3 gap-2 border-t pt-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Apertura</dt>
            <dd>{company.openedAt ?? "No disponible"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Valoración</dt>
            <dd>{company.rating ?? "No disponible"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Reseñas</dt>
            <dd>{company.reviewCount ?? "No disponible"}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

export function SourcesCard({
  sources,
  checkedAt,
  confidence,
}: {
  sources: Array<{ source: string; ref: string; checked_at: string; url?: string }>;
  checkedAt: string;
  confidence: "high" | "medium" | "low";
}) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Fuentes consultadas</CardTitle>
        <CardDescription>
          Última comprobación: {dateFormat.format(new Date(checkedAt))} · Confianza {CONFIDENCE_LABELS[confidence].toLowerCase()}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 text-sm">
          {sources.map((item, index) => (
            <li key={`${item.source}-${item.ref}-${index}`} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p>{SOURCES[item.source as SourceId]?.label ?? item.source}</p>
                <p className="text-xs text-muted-foreground">{dateFormat.format(new Date(item.checked_at))}</p>
              </div>
              {item.url && (
                <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="text-muted-foreground hover:text-primary" aria-label="Abrir fuente">
                  <ExternalLink className="size-4" />
                </a>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function SignalList({ signals, empty }: { signals: Signal[]; empty: string }) {
  if (signals.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="grid gap-3">
      {signals.map((signal, index) => (
        <li key={`${signal.code}-${index}`} className="text-sm">
          <p className="font-medium">{signal.label}</p>
          <p className="text-muted-foreground">{signal.evidence}</p>
        </li>
      ))}
    </ul>
  );
}

export function SignalsCard({ signals }: { signals: Signal[] }) {
  const facts = signals.filter((signal) => signal.kind === "fact");
  const inferences = signals.filter((signal) => signal.kind === "inference");
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Señales detectadas</CardTitle>
        <CardDescription>Los indicios son deducciones a partir de información pública, no hechos confirmados.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 md:grid-cols-2">
        <div className="grid content-start gap-3">
          <Badge variant="success">Hechos comprobados</Badge>
          <SignalList signals={facts} empty="Ningún hecho comprobado todavía." />
        </div>
        <div className="grid content-start gap-3">
          <Badge variant="secondary">Indicios</Badge>
          <SignalList signals={inferences} empty="Sin indicios." />
        </div>
      </CardContent>
    </Card>
  );
}

export function ScoreCard({ score, factors }: { score: number; factors: ScoreFactor[] }) {
  const level = scoreLevel(score);
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Puntuación: {score}/100</CardTitle>
        <CardDescription>
          Prioridad {SCORE_LEVEL_LABELS[level].toLowerCase()}. Calculada automáticamente con los pesos globales de Ajustes; no se
          puede editar a mano.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {factors.length === 0 && <p className="text-sm text-muted-foreground">No se detectaron factores de oportunidad.</p>}
        {factors.map((factor) => (
          <div key={factor.code} className="grid gap-1 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span>
                {factor.label}
                <span className="ml-2 text-xs text-muted-foreground">{factor.kind === "fact" ? "hecho" : "indicio"}</span>
              </span>
              <span className="tabular-nums text-muted-foreground">+{factor.points.toLocaleString("es-ES")}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, factor.points)}%` }} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function RecommendationCard({ services, reason }: { services: ServiceId[]; reason: string | null }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Servicio recomendado</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {services.length === 0 ? (
          <p className="text-muted-foreground">{reason ?? "No hay señales suficientes para recomendar un servicio."}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1">
              {services.map((service, index) => (
                <Badge key={service} variant={index === 0 ? "default" : "secondary"}>
                  {SERVICES[service].label}
                </Badge>
              ))}
            </div>
            {reason && <p className="text-muted-foreground">{reason}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
