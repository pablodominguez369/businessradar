import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";

import { DuplicatesReview, type DuplicateView } from "@/components/crm/duplicates-review";
import { ListsManager, type ListView } from "@/components/crm/lists-manager";
import { StageSelect } from "@/components/crm/stage-select";
import { TasksBoard, type TaskView } from "@/components/crm/tasks-board";
import { PageHeader } from "@/components/layout/page-header";
import { ContactIcons } from "@/components/results/contact-icons";
import { ScoreBadge } from "@/components/results/score-badge";
import { requireUser } from "@/lib/auth";
import { STAGE_LABELS, toResultRow } from "@/lib/search/results";
import type { Enums } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "CRM" };

const TABS = [
  { id: "prospectos", label: "Prospectos" },
  { id: "listas", label: "Listas" },
  { id: "tareas", label: "Tareas" },
  { id: "duplicados", label: "Duplicados" },
] as const;

type Tab = (typeof TABS)[number]["id"];
type Supabase = Awaited<ReturnType<typeof createClient>>;

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export default async function CrmPage({ searchParams }: PageProps<"/crm">) {
  const user = await requireUser();
  const params = await searchParams;
  const tab = (TABS.find((item) => item.id === param(params.tab))?.id ?? "prospectos") as Tab;
  const supabase = await createClient();

  const { count: pendingDuplicates } = await supabase
    .from("duplicate_candidates")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <>
      <PageHeader title="CRM" description="Seguimiento comercial de tus prospectos." />
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-lg bg-muted p-1 text-sm" aria-label="Secciones del CRM">
        {TABS.map((item) => (
          <Link
            key={item.id}
            href={`/crm?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 whitespace-nowrap text-muted-foreground",
              tab === item.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {item.label}
            {item.id === "duplicados" && (pendingDuplicates ?? 0) > 0 && (
              <span className="ml-1.5 rounded bg-warning/20 px-1.5 text-xs text-warning">{pendingDuplicates}</span>
            )}
          </Link>
        ))}
      </nav>

      {tab === "prospectos" && (
        <ProspectsTab supabase={supabase} userId={user.id} stage={param(params.stage)} listId={param(params.list)} favorites={param(params.fav) === "1"} />
      )}
      {tab === "listas" && <ListsTab supabase={supabase} userId={user.id} />}
      {tab === "tareas" && <TasksTab supabase={supabase} />}
      {tab === "duplicados" && <DuplicatesTab supabase={supabase} />}
    </>
  );
}

async function ProspectsTab({
  supabase,
  userId,
  stage,
  listId,
  favorites,
}: {
  supabase: Supabase;
  userId: string;
  stage?: string;
  listId?: string;
  favorites: boolean;
}) {
  const [{ data: favoriteRows }, { data: lists }] = await Promise.all([
    supabase.from("favorites").select("company_id").eq("user_id", userId),
    supabase.from("lists").select("id, name").order("name"),
  ]);
  const favoriteIds = new Set((favoriteRows ?? []).map((row) => row.company_id));

  // The CRM shows prospects the user has acted on: saved, moved past "pending", favorites or in a list.
  let query = supabase.from("companies").select("*").is("merged_into", null).order("score", { ascending: false }).limit(500);
  if (listId) {
    const { data: items } = await supabase.from("list_items").select("company_id").eq("list_id", listId);
    query = query.in("id", (items ?? []).map((item) => item.company_id));
  } else if (favorites) {
    query = query.in("id", [...favoriteIds]);
  } else {
    const favoriteFilter = favoriteIds.size ? `,id.in.(${[...favoriteIds].join(",")})` : "";
    query = query.or(`is_saved.eq.true,stage.neq.pending${favoriteFilter}`);
  }
  if (stage && stage in STAGE_LABELS) query = query.eq("stage", stage as Enums<"prospect_stage">);

  const { data: companies } = await query;
  const rows = (companies ?? []).map((company) => toResultRow(company, { was_saved: false, was_contacted: false }));

  const { data: pipeline } = await supabase
    .from("companies")
    .select("stage")
    .is("merged_into", null)
    .or("is_saved.eq.true,stage.neq.pending");
  const stageCounts = Object.fromEntries(Object.keys(STAGE_LABELS).map((key) => [key, 0])) as Record<string, number>;
  for (const row of pipeline ?? []) stageCounts[row.stage]++;

  const link = (changes: Record<string, string | undefined>) => {
    const search = new URLSearchParams({ tab: "prospectos" });
    const next = { stage, list: listId, fav: favorites ? "1" : undefined, ...changes };
    for (const [key, value] of Object.entries(next)) if (value) search.set(key, value);
    return `/crm?${search.toString()}`;
  };

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {Object.entries(STAGE_LABELS).map(([key, label]) => (
          <Link
            key={key}
            href={link({ stage: stage === key ? undefined : key })}
            className={cn("rounded-xl border bg-card p-3 transition-colors hover:border-primary/40", stage === key && "border-primary")}
          >
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tabular-nums">{stageCounts[key]}</p>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <Link
          href={link({ fav: favorites ? undefined : "1", list: undefined })}
          className={cn("flex items-center gap-1 rounded-full border px-3 py-1", favorites && "border-primary bg-primary/15")}
        >
          <Star className="size-3.5" />
          Favoritos
        </Link>
        {(lists ?? []).map((list) => (
          <Link
            key={list.id}
            href={link({ list: listId === list.id ? undefined : list.id, fav: undefined })}
            className={cn("rounded-full border px-3 py-1", listId === list.id && "border-primary bg-primary/15")}
          >
            {list.name}
          </Link>
        ))}
      </div>

      <div className="relative overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-medium">Puntuación</th>
              <th className="px-3 py-2.5 font-medium">Empresa</th>
              <th className="px-3 py-2.5 font-medium">Ubicación</th>
              <th className="px-3 py-2.5 font-medium">Contacto</th>
              <th className="px-3 py-2.5 font-medium">Etapa</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                  No hay prospectos aquí. Guarda prospectos desde los resultados de búsqueda.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-3 py-2.5">
                  <ScoreBadge score={row.score} />
                </td>
                <td className="px-3 py-2.5">
                  <Link href={`/prospectos/${row.id}`} className="font-medium hover:text-primary hover:underline">
                    {row.name}
                  </Link>
                  {favoriteIds.has(row.id) && <Star className="ml-1.5 inline size-3.5 fill-primary text-primary" />}
                  <p className="text-xs text-muted-foreground">{row.sector}</p>
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{row.city ?? "—"}</td>
                <td className="px-3 py-2.5">
                  <ContactIcons row={row} />
                </td>
                <td className="px-3 py-2.5">
                  <StageSelect companyId={row.id} stage={row.stage} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function ListsTab({ supabase, userId }: { supabase: Supabase; userId: string }) {
  const [{ data: lists }, { data: profiles }, { data: members }, { data: items }, { data: me }] = await Promise.all([
    supabase.from("lists").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, email"),
    supabase.from("list_members").select("list_id, user_id, permission"),
    supabase.from("list_items").select("list_id"),
    supabase.from("profiles").select("role").eq("id", userId).single(),
  ]);
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name || profile.email]));
  const isAdmin = me?.role === "admin";

  const views: ListView[] = (lists ?? []).map((list) => ({
    id: list.id,
    name: list.name,
    description: list.description,
    kind: list.kind,
    expiresAt: list.expires_at,
    ownerName: names.get(list.owner_id) ?? "Otro usuario",
    isOwner: list.owner_id === userId,
    canManage: list.owner_id === userId || isAdmin,
    itemCount: (items ?? []).filter((item) => item.list_id === list.id).length,
    members: (members ?? [])
      .filter((member) => member.list_id === list.id)
      .map((member) => ({ userId: member.user_id, name: names.get(member.user_id) ?? "Usuario", permission: member.permission })),
  }));

  const users = (profiles ?? []).filter((profile) => profile.id !== userId).map((profile) => ({ id: profile.id, name: profile.full_name || profile.email }));
  return <ListsManager lists={views} users={users} />;
}

async function TasksTab({ supabase }: { supabase: Supabase }) {
  const { data } = await supabase
    .from("tasks")
    .select("id, title, due_at, remind_at, done, companies(id, name)")
    .order("done")
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(300);
  const tasks: TaskView[] = (data ?? []).map((task) => ({
    id: task.id,
    title: task.title,
    dueAt: task.due_at,
    remindAt: task.remind_at,
    done: task.done,
    company: task.companies ? { id: task.companies.id, name: task.companies.name } : null,
  }));
  return <TasksBoard tasks={tasks} />;
}

async function DuplicatesTab({ supabase }: { supabase: Supabase }) {
  const { data: candidates } = await supabase
    .from("duplicate_candidates")
    .select("id, reason, similarity, company_a, company_b")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  const ids = [...new Set((candidates ?? []).flatMap((item) => [item.company_a, item.company_b]))];
  const { data: companies } = ids.length
    ? await supabase.from("companies").select("id, name, city, address, phone, website").in("id", ids)
    : { data: [] };
  const byId = new Map((companies ?? []).map((company) => [company.id, company]));

  const items: DuplicateView[] = (candidates ?? [])
    .filter((item) => byId.has(item.company_a) && byId.has(item.company_b))
    .map((item) => ({
      id: item.id,
      reason: item.reason,
      similarity: item.similarity,
      a: byId.get(item.company_a)!,
      b: byId.get(item.company_b)!,
    }));
  return <DuplicatesReview items={items} />;
}
