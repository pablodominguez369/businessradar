import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

import type { ReportCompany } from "./records";

const VIOLET: [number, number, number] = [124, 58, 237];
const TEXT: [number, number, number] = [30, 27, 46];
const MUTED: [number, number, number] = [110, 106, 130];
const MARGIN = 14;

type Datum = { label: string; value: number };

function countBy(companies: ReportCompany[], key: (company: ReportCompany) => string | null, limit = 6): Datum[] {
  const counts = new Map<string, number>();
  for (const company of companies) {
    const label = key(company) ?? "Sin dato";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, value]) => ({ label, value }));
}

/** Horizontal bar chart drawn with vector primitives (crisp when printed). */
function barChart(doc: jsPDF, title: string, data: Datum[], x: number, y: number, width: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...TEXT);
  doc.text(title, x, y);
  const max = Math.max(1, ...data.map((datum) => datum.value));
  const labelWidth = 38;
  const barArea = width - labelWidth - 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  data.forEach((datum, index) => {
    const rowY = y + 6 + index * 7;
    const label = datum.label.length > 24 ? `${datum.label.slice(0, 23)}…` : datum.label;
    doc.setTextColor(...MUTED);
    doc.text(label, x, rowY + 3.2);
    doc.setFillColor(...VIOLET);
    const barWidth = Math.max(1, (barArea * datum.value) / max);
    doc.roundedRect(x + labelWidth, rowY, barWidth, 4.5, 1, 1, "F");
    doc.setTextColor(...TEXT);
    doc.text(String(datum.value), x + labelWidth + barWidth + 2, rowY + 3.4);
  });
  return y + 8 + data.length * 7;
}

function ensureSpace(doc: jsPDF, y: number, needed: number) {
  if (y + needed > doc.internal.pageSize.getHeight() - MARGIN) {
    doc.addPage();
    return MARGIN + 4;
  }
  return y;
}

function paragraph(doc: jsPDF, text: string, x: number, y: number, width: number, size = 9, color = TEXT) {
  doc.setFontSize(size);
  doc.setTextColor(...color);
  const lines = doc.splitTextToSize(text, width) as string[];
  doc.text(lines, x, y);
  return y + lines.length * (size * 0.42) + 1.5;
}

export function buildReportPdf(companies: ReportCompany[], options: { title: string; generatedAt: string }) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN * 2;

  // Cover and summary
  doc.setFillColor(...VIOLET);
  doc.rect(0, 0, pageWidth, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Business Radar", MARGIN, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(options.title, MARGIN, 22);

  let y = 38;
  const average = companies.length ? Math.round(companies.reduce((sum, company) => sum + company.score, 0) / companies.length) : 0;
  const high = companies.filter((company) => company.score >= 70).length;
  y = paragraph(
    doc,
    `Generado el ${new Date(options.generatedAt).toLocaleString("es-ES")}. ${companies.length} prospectos · puntuación media ${average} · ${high} con prioridad alta (70 o más).`,
    MARGIN,
    y,
    contentWidth,
    10,
  );
  y = paragraph(
    doc,
    "Los datos proceden de fuentes públicas gratuitas. Los indicios son deducciones, no hechos confirmados, y los campos marcados como sin verificar deben comprobarse antes de usarlos.",
    MARGIN,
    y + 1,
    contentWidth,
    8,
    MUTED,
  );

  // Charts (two columns)
  y += 6;
  const columnWidth = contentWidth / 2 - 4;
  const left = barChart(doc, "Por sector", countBy(companies, (company) => company.sector), MARGIN, y, columnWidth);
  const right = barChart(doc, "Por ubicación", countBy(companies, (company) => company.city), MARGIN + columnWidth + 8, y, columnWidth);
  y = Math.max(left, right) + 6;
  const buckets = ["0-19", "20-39", "40-59", "60-79", "80-100"].map((label, index) => ({
    label,
    value: companies.filter((company) => Math.min(4, Math.floor(company.score / 20)) === index).length,
  }));
  const needs = new Map<string, number>();
  for (const company of companies) {
    for (const item of [...company.facts, ...company.inferences]) {
      const label = item.split(":")[0];
      if (label === "Contacto disponible") continue;
      needs.set(label, (needs.get(label) ?? 0) + 1);
    }
  }
  const left2 = barChart(doc, "Por puntuación", buckets, MARGIN, y, columnWidth);
  const right2 = barChart(
    doc,
    "Por necesidad detectada",
    [...needs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value })),
    MARGIN + columnWidth + 8,
    y,
    columnWidth,
  );
  y = Math.max(left2, right2) + 6;

  // Summary table
  autoTable(doc, {
    startY: y,
    head: [["Punt.", "Empresa", "Sector", "Ciudad", "Servicio", "Etapa"]],
    body: companies.map((company) => [company.score, company.name, company.sector ?? "", company.city ?? "", company.services, company.stage]),
    styles: { fontSize: 8, cellPadding: 1.6, textColor: TEXT },
    headStyles: { fillColor: VIOLET, textColor: 255 },
    alternateRowStyles: { fillColor: [245, 243, 255] },
    margin: { left: MARGIN, right: MARGIN },
  });

  // Fichas: flow continuously, starting a new page when one would not fit.
  let cursor = doc.internal.pageSize.getHeight();
  for (const company of companies) {
    cursor = ensureSpace(doc, cursor + 10, 90);
    if (cursor > MARGIN + 4) {
      doc.setDrawColor(225, 222, 235);
      doc.line(MARGIN, cursor - 6, pageWidth - MARGIN, cursor - 6);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(...TEXT);
    doc.text(company.name, MARGIN, cursor);
    doc.setFillColor(...VIOLET);
    doc.roundedRect(pageWidth - MARGIN - 18, cursor - 6, 18, 9, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.text(String(company.score), pageWidth - MARGIN - 9, cursor, { align: "center" });
    doc.setFont("helvetica", "normal");
    cursor = paragraph(doc, [company.sector, company.city, `Etapa: ${company.stage}`, `Confianza: ${company.confidence}`].filter(Boolean).join(" · "), MARGIN, cursor + 6, contentWidth, 9, MUTED);

    const contact = [
      `Dirección: ${company.address ?? "no disponible"}`,
      `Teléfono: ${company.phone ?? "no disponible"}`,
      `Email: ${company.email ?? "no disponible"}`,
      `Web: ${company.website ?? "no disponible"}`,
      company.unverified ? `Sin verificar: ${company.unverified}` : "Datos de contacto verificados",
      `Fecha de consulta: ${company.checkedAt}`,
    ];
    cursor = paragraph(doc, contact.join("\n"), MARGIN, cursor + 3, contentWidth, 9);

    const section = (title: string, items: string[], empty: string) => {
      cursor = ensureSpace(doc, cursor + 4, 14);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...TEXT);
      doc.text(title, MARGIN, cursor);
      doc.setFont("helvetica", "normal");
      cursor += 5;
      for (const item of items.length ? items : [empty]) {
        cursor = ensureSpace(doc, cursor, 8);
        cursor = paragraph(doc, `• ${item}`, MARGIN + 2, cursor, contentWidth - 2, 9, items.length ? TEXT : MUTED);
      }
    };

    section("Hechos comprobados", company.facts, "Ninguno");
    section("Indicios (no confirmados)", company.inferences, "Ninguno");
    section(
      "Factores de la puntuación",
      company.factors.map((factor) => `${factor.label}: +${factor.points.toLocaleString("es-ES")}`),
      "Sin factores",
    );
    section("Servicio recomendado", [company.services ? `${company.services}${company.reason ? `. ${company.reason}` : ""}` : ""].filter(Boolean), "Sin recomendación");
  }

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`${page} / ${pages}`, pageWidth - MARGIN, doc.internal.pageSize.getHeight() - 6, { align: "right" });
  }

  return doc;
}
