import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DeepAnalysisCard } from "@/components/ai/deep-analysis-card";
import { HistoryPanel } from "@/components/prospect/history-panel";
import { ContactCard, RecommendationCard, ScoreCard, SignalsCard, SourcesCard } from "@/components/prospect/info-cards";
import { ListsPanel } from "@/components/prospect/lists-panel";
import { ProposalEditor } from "@/components/prospect/proposal-editor";
import { ProspectHeader } from "@/components/prospect/prospect-header";
import { geminiConfig } from "@/lib/ai/gemini";
import { normalizeAiConfig } from "@/lib/ai/ollama";
import type { DeepAnalysis } from "@/lib/ai/schemas";
import { requireUser } from "@/lib/auth";
import type { ServiceId } from "@/lib/domain/services";
import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ficha de prospecto" };

export default async function ProspectPage({ params }: PageProps<"/prospectos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  // RLS returns nothing when the user cannot see this company.
  const { data: company } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!company) notFound();
  if (company.merged_into) {
    return (
      <p className="text-sm text-muted-foreground">
        Esta ficha se fusionó con otra.{" "}
        <Link href={`/prospectos/${company.merged_into}`} className="text-primary hover:underline">
          Ver la ficha resultante
        </Link>
      </p>
    );
  }

  const [canEditResult, favorite, notes, activities, tasks, listItems, lists, settings, profiles] = await Promise.all([
    supabase.rpc("can_edit_company", { target_company: id }),
    supabase.from("favorites").select("company_id").eq("user_id", user.id).eq("company_id", id).maybeSingle(),
    supabase.from("notes").select("id, body, created_at, author_id").eq("company_id", id).order("created_at", { ascending: false }),
    supabase.from("activities").select("id, type, summary, occurred_at, author_id").eq("company_id", id).order("occurred_at", { ascending: false }),
    supabase.from("tasks").select("id, title, due_at, remind_at, done").eq("company_id", id).order("due_at", { ascending: true }),
    supabase.from("list_items").select("list_id").eq("company_id", id),
    supabase.from("lists").select("id, name, owner_id"),
    supabase.from("app_settings").select("ai").eq("id", 1).single(),
    supabase.from("profiles").select("id, full_name, email"),
  ]);

  const canEdit = canEditResult.data === true;
  const authorName = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.full_name || profile.email]));

  // Edit permission per list is resolved in the database (list_access) to match RLS exactly.
  const listOptions = await Promise.all(
    (lists.data ?? []).map(async (list) => {
      const { data: access } = await supabase.rpc("list_access", { target_list: list.id });
      return { id: list.id, name: list.name, canEdit: access === "edit" };
    }),
  );
  const inListIds = new Set((listItems.data ?? []).map((item) => item.list_id));

  const timeline = [
    ...(notes.data ?? []).map((note) => ({
      kind: "note" as const,
      id: note.id,
      body: note.body,
      at: note.created_at,
      author: authorName.get(note.author_id) ?? "Usuario",
      mine: note.author_id === user.id,
    })),
    ...(activities.data ?? []).map((activity) => ({
      kind: "activity" as const,
      id: activity.id,
      type: activity.type,
      summary: activity.summary,
      at: activity.occurred_at,
      author: authorName.get(activity.author_id) ?? "Usuario",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const signals = (company.signals as unknown as Signal[]) ?? [];
  const aiConfigured = geminiConfig().configured;

  return (
    <div className="grid gap-6">
      <Link href="/resultados" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Resultados
      </Link>

      <ProspectHeader
        canEdit={canEdit}
        isFavorite={Boolean(favorite.data)}
        company={{
          id: company.id,
          name: company.name,
          sector: company.sector,
          city: company.city,
          score: company.score,
          stage: company.stage,
          isSaved: company.is_saved,
          possiblyInactive: company.possibly_inactive,
          verified: company.verified,
        }}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-6">
          <SignalsCard signals={signals} />
          <DeepAnalysisCard
            companyId={company.id}
            initial={(company.ai_analysis as unknown as DeepAnalysis | null) ?? null}
            canEdit={canEdit}
            aiConfigured={aiConfigured}
          />
          <ProposalEditor
            canEdit={canEdit}
            company={{ id: company.id, name: company.name, sector: company.sector, city: company.city, email: company.email }}
            savedProposal={company.proposal}
            recommended={company.recommended_services as ServiceId[]}
            signals={signals}
            ai={normalizeAiConfig(settings.data?.ai)}
            senderName={user.profile.full_name}
            hasMockup={Boolean(company.mockup)}
            aiConfigured={aiConfigured}
          />
          <HistoryPanel
            companyId={company.id}
            stage={company.stage}
            canEdit={canEdit}
            timeline={timeline}
            tasks={(tasks.data ?? []).map((task) => ({
              id: task.id,
              title: task.title,
              dueAt: task.due_at,
              remindAt: task.remind_at,
              done: task.done,
            }))}
          />
        </div>
        <div className="grid content-start gap-6">
          <ContactCard
            company={{
              name: company.name,
              phone: company.phone,
              email: company.email,
              website: company.website,
              socials: company.socials,
              address: company.address,
              city: company.city,
              province: company.province,
              postalCode: company.postal_code,
              openedAt: company.opened_at,
              rating: company.rating,
              reviewCount: company.review_count,
              unverified: company.unverified_fields,
            }}
          />
          <ScoreCard score={company.score} factors={(company.score_factors as unknown as ScoreFactor[]) ?? []} />
          <RecommendationCard services={company.recommended_services as ServiceId[]} reason={company.recommendation_reason} />
          <ListsPanel
            companyId={company.id}
            inLists={listOptions.filter((list) => inListIds.has(list.id))}
            available={listOptions}
          />
          <SourcesCard
            sources={(company.sources as unknown as Array<{ source: string; ref: string; checked_at: string; url?: string }>) ?? []}
            checkedAt={company.checked_at}
            confidence={company.confidence}
          />
        </div>
      </div>
    </div>
  );
}
