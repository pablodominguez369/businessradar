import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { EXPORT_COLUMNS, toCsv, toExportRecord, toReportCompany } from "@/lib/export/records";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * scope: "all" (every visible prospect), "saved", "list:<uuid>" or "search:<uuid>".
 * Everything goes through the user's client, so RLS decides what can be exported.
 */
async function loadCompanies(supabase: Supabase, scope: string) {
  const [kind, id] = scope.split(":");
  let ids: string[] | null = null;
  if (kind === "list" && id) {
    const { data } = await supabase.from("list_items").select("company_id").eq("list_id", id);
    ids = (data ?? []).map((row) => row.company_id);
  }
  if (kind === "search" && id) {
    const { data } = await supabase.from("search_results").select("company_id").eq("search_id", id);
    ids = (data ?? []).map((row) => row.company_id);
  }

  // Page through results: Supabase caps each response (1000 rows by default).
  const companies = [];
  for (let from = 0; from < 10_000; from += 1000) {
    let query = supabase.from("companies").select("*").is("merged_into", null).order("score", { ascending: false }).order("id");
    if (kind === "saved") query = query.eq("is_saved", true);
    if (ids) query = query.in("id", ids);
    const { data, error } = await query.range(from, from + 999);
    if (error) throw error;
    companies.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return companies;
}

function fileName(extension: string) {
  return `business-radar-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function attachment(body: BodyInit, type: string, name: string) {
  return new NextResponse(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

async function backup(supabase: Supabase, isAdmin: boolean) {
  const tables = [
    "companies",
    "favorites",
    "lists",
    "list_members",
    "list_items",
    "notes",
    "activities",
    "tasks",
    "searches",
    "search_results",
    "duplicate_candidates",
    "app_settings",
    ...(isAdmin ? (["profiles", "source_usage"] as const) : []),
  ] as const;

  const result: Record<string, unknown[]> = {};
  for (const table of tables) {
    // Page through each table: PostgREST caps responses (1000 rows by default on Supabase).
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select("*").range(from, from + 999);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    result[table] = rows;
  }
  return {
    app: "business-radar",
    version: 1,
    exportedAt: new Date().toISOString(),
    scope: isAdmin ? "Copia completa (administrador)" : "Datos accesibles para tu cuenta",
    tables: result,
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await assertUser();
    const supabase = await createClient();
    const format = request.nextUrl.searchParams.get("format") ?? "csv";
    const scope = request.nextUrl.searchParams.get("scope") ?? "all";

    if (format === "backup") {
      const data = await backup(supabase, user.profile.role === "admin");
      return attachment(JSON.stringify(data, null, 2), "application/json; charset=utf-8", fileName("backup.json"));
    }

    const companies = await loadCompanies(supabase, scope);

    if (format === "report") {
      return NextResponse.json({ generatedAt: new Date().toISOString(), companies: companies.map(toReportCompany) });
    }

    const records = companies.map(toExportRecord);

    if (format === "csv") {
      return attachment(toCsv(records), "text/csv; charset=utf-8", fileName("csv"));
    }

    if (format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Business Radar";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet("Prospectos", { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = EXPORT_COLUMNS.map((column) => ({ header: column.header, key: column.key, width: column.width }));
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7C3AED" } };
      sheet.addRows(records);
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPORT_COLUMNS.length } };
      const buffer = await workbook.xlsx.writeBuffer();
      return attachment(
        new Uint8Array(buffer as ArrayBuffer),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        fileName("xlsx"),
      );
    }

    return NextResponse.json({ error: "Formato no soportado" }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}
