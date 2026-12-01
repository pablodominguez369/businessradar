/**
 * Imports the OpenStreetMap businesses of a region into public.osm_pois.
 *
 * Input: a GeoJSON Text Sequence produced by `osmium export -f geojsonseq -a type,id`
 * (see .github/workflows/import-osm-pois.yml).
 *
 * Usage: node scripts/import-osm-pois.mjs pois.geojsonseq
 * Env:   SUPABASE_URL, SUPABASE_SECRET_KEY (never the publishable key), OSM_REGION (label only)
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

import { createClient } from "@supabase/supabase-js";

const CATEGORY_KEYS = ["amenity", "shop", "tourism", "office", "healthcare", "leisure", "craft"];
const LEISURE_VALUES = new Set(["fitness_centre", "sports_centre", "dance"]);
// Tags kept besides the categories: what src/lib/sources/osm-mapper.ts reads.
const KEPT_TAGS = /^(name|brand|brand:wikidata|operator|website|url|phone|mobile|email|facebook|instagram|start_date|opening_date|end_date|opening_hours|contact:.+|addr:.+|(disused|was|abandoned|demolished):.+)$/;
const BATCH_SIZE = 500;
// Safety net: a broken extract must never wipe the table.
const MIN_ROWS_TO_PRUNE = 5000;

const [file] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_SECRET_KEY, OSM_REGION = "unknown" } = process.env;
if (!file || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Usage: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/import-osm-pois.mjs <file.geojsonseq>");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const runId = new Date().toISOString();

/** Center of the bounding box of any GeoJSON geometry (good enough to place a business). */
function representativePoint(geometry) {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  const visit = (coords) => {
    if (typeof coords[0] === "number") {
      minLng = Math.min(minLng, coords[0]);
      maxLng = Math.max(maxLng, coords[0]);
      minLat = Math.min(minLat, coords[1]);
      maxLat = Math.max(maxLat, coords[1]);
      return;
    }
    for (const item of coords) visit(item);
  };
  if (!geometry?.coordinates) return null;
  visit(geometry.coordinates);
  if (!Number.isFinite(minLng)) return null;
  return { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
}

function toRow(feature) {
  const props = feature.properties ?? {};
  const type = props["@type"];
  const id = Number(props["@id"]);
  const name = typeof props.name === "string" ? props.name.trim() : "";
  if (!["node", "way", "relation"].includes(type) || !Number.isSafeInteger(id) || !name) return null;

  const categories = Object.fromEntries(CATEGORY_KEYS.map((key) => [key, typeof props[key] === "string" ? props[key] : null]));
  if (categories.leisure && !LEISURE_VALUES.has(categories.leisure)) categories.leisure = null;
  if (!CATEGORY_KEYS.some((key) => categories[key])) return null;

  const point = representativePoint(feature.geometry);
  if (!point) return null;

  const tags = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value !== "string" || key.startsWith("@")) continue;
    if (CATEGORY_KEYS.includes(key) || KEPT_TAGS.test(key)) tags[key] = value.slice(0, 500);
  }

  return {
    osm_type: type,
    osm_id: id,
    name: name.slice(0, 300),
    lat: Math.round(point.lat * 1e7) / 1e7,
    lng: Math.round(point.lng * 1e7) / 1e7,
    ...categories,
    tags,
    import_run: runId,
    updated_at: runId,
  };
}

async function upsert(rows) {
  for (let attempt = 1; ; attempt++) {
    const { error } = await supabase.from("osm_pois").upsert(rows, { onConflict: "osm_type,osm_id" });
    if (!error) return;
    if (attempt >= 4) throw new Error(`Upsert failed: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}

async function logRun(fields) {
  const { error } = await supabase.from("osm_import_runs").upsert({ id: runId, region: OSM_REGION, ...fields });
  if (error) console.warn("Could not write the import log:", error.message);
}

async function main() {
  await logRun({ status: "running" });

  const seen = new Set();
  let batch = [];
  let imported = 0;
  const lines = createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });

  for await (const rawLine of lines) {
    // GeoJSON Text Sequences prefix each record with an ASCII record separator.
    const line = rawLine.replace(/^\u001e/, "").trim();
    if (!line) continue;
    let feature;
    try {
      feature = JSON.parse(line);
    } catch {
      continue;
    }
    const row = toRow(feature);
    if (!row) continue;
    // A closed way can be exported twice (line and area): keep the first one.
    const key = `${row.osm_type}/${row.osm_id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    batch.push(row);
    if (batch.length >= BATCH_SIZE) {
      await upsert(batch);
      imported += batch.length;
      batch = [];
      if (imported % 10000 === 0) console.log(`${imported} rows imported…`);
    }
  }
  if (batch.length) {
    await upsert(batch);
    imported += batch.length;
  }
  console.log(`${imported} rows imported.`);

  let deleted = 0;
  if (imported >= MIN_ROWS_TO_PRUNE) {
    // Businesses that disappeared from OSM since the previous import.
    const { count, error } = await supabase.from("osm_pois").delete({ count: "exact" }).neq("import_run", runId);
    if (error) throw new Error(`Prune failed: ${error.message}`);
    deleted = count ?? 0;
    console.log(`${deleted} stale rows deleted.`);
  } else {
    console.warn(`Only ${imported} rows: stale rows are kept (safety threshold ${MIN_ROWS_TO_PRUNE}).`);
  }

  await logRun({ status: "completed", rows_imported: imported, rows_deleted: deleted, finished_at: new Date().toISOString() });
}

main().catch(async (error) => {
  console.error(error);
  await logRun({ status: "failed", message: String(error?.message ?? error).slice(0, 1000), finished_at: new Date().toISOString() });
  process.exit(1);
});
