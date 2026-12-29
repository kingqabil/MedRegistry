import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { REGION_NAME, VERIFICATION_STATUS_LABELS, type VerificationStatus } from "./constants";
import { formatDate } from "./format";

export interface ExportColumn {
  header: string;
  key: string;
  width?: number; // character width for PDF/XLSX
}

export type ExportRow = Record<string, string | number | null | undefined>;

function cell(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "";
  return String(value);
}

// ─── CSV ─────────────────────────────────────────────────────────────────────

export function toCsv(columns: ExportColumn[], rows: ExportRow[]) {
  const escape = (value: string | number | null | undefined) => {
    const text = cell(value);
    // Neutralize spreadsheet formula injection for values starting with = + - @
    const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [columns.map((c) => escape(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => escape(row[c.key])).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

// ─── Excel (.xlsx) ───────────────────────────────────────────────────────────

export async function toXlsx(sheetName: string, title: string, columns: ExportColumn[], rows: ExportRow[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MedRegistry";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const colCount = columns.length;

  // Title block
  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF0C372E" } };
  titleCell.alignment = { vertical: "middle" };

  sheet.mergeCells(2, 1, 2, colCount);
  const subtitleCell = sheet.getCell(2, 1);
  subtitleCell.value = `${REGION_NAME}  ·  Generated ${formatDate(new Date())} UTC  ·  ${rows.length} record${rows.length === 1 ? "" : "s"}`;
  subtitleCell.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
  sheet.getRow(1).height = 26;

  // Header row
  const headerRow = sheet.getRow(3);
  columns.forEach((column, index) => {
    const c = headerRow.getCell(index + 1);
    c.value = column.header;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF125646" } };
    c.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    c.border = {
      top: { style: "thin", color: { argb: "FF0C372E" } },
      bottom: { style: "thin", color: { argb: "FF0C372E" } },
    };
  });
  headerRow.height = 22;
  columns.forEach((column, idx) => {
    sheet.getColumn(idx + 1).width = Math.max(12, Math.min(52, column.width ?? 22));
  });

  rows.forEach((row, rowIndex) => {
    const r = sheet.addRow(columns.map((c) => row[c.key] ?? ""));
    r.font = { name: "Calibri", size: 10, color: { argb: "FF1F2937" } };
    r.alignment = { vertical: "top", wrapText: true };
    if (rowIndex % 2 === 1) {
      r.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8F6F0" } };
      });
    }
    r.eachCell((c) => {
      c.border = { bottom: { style: "hair", color: { argb: "FFE2DED2" } } };
    });
  });

  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: colCount } };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

// ─── PDF ─────────────────────────────────────────────────────────────────────

function pdfSafe(value: string) {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Hard-break very long single tokens (licence numbers, emails)
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export async function toPdf(input: {
  title: string;
  subtitle?: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  landscape?: boolean;
}) {
  const doc = await PDFDocument.create();
  doc.setTitle(input.title);
  doc.setAuthor("MedRegistry");
  doc.setSubject(input.subtitle ?? REGION_NAME);
  doc.setCreationDate(new Date());

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const landscape = input.landscape !== false;
  const pageSize: [number, number] = landscape ? [841.89, 595.28] : [595.28, 841.89];
  const margin = 34;
  const contentWidth = pageSize[0] - margin * 2;

  const brand = rgb(0.047, 0.216, 0.18); // #0C372E
  const green = rgb(0.071, 0.337, 0.275); // #125646
  const ink = rgb(0.11, 0.15, 0.2);
  const muted = rgb(0.42, 0.47, 0.53);
  const line = rgb(0.87, 0.85, 0.81);
  const sand = rgb(0.972, 0.967, 0.949);
  const white = rgb(1, 1, 1);

  const totalWeight = input.columns.reduce((sum, c) => sum + (c.width ?? 20), 0);
  const colWidths = input.columns.map((c) => ((c.width ?? 20) / totalWeight) * contentWidth);
  const colX: number[] = [];
  let cursor = margin;
  for (const w of colWidths) {
    colX.push(cursor);
    cursor += w;
  }

  let page = doc.addPage(pageSize);
  let pageNumber = 1;
  let y = 0;

  const drawFooter = (p: PDFPage, pageNo: number, totalPages: number) => {
    p.drawLine({
      start: { x: margin, y: 28 },
      end: { x: pageSize[0] - margin, y: 28 },
      thickness: 0.5,
      color: line,
    });
    p.drawText(pdfSafe(`${REGION_NAME} · Official registry extract · Generated ${formatDate(new Date())} UTC`), {
      x: margin,
      y: 17,
      size: 7.5,
      font: fontRegular,
      color: muted,
    });
    const label = `Page ${pageNo} of ${totalPages}`;
    p.drawText(label, {
      x: pageSize[0] - margin - fontRegular.widthOfTextAtSize(label, 7.5),
      y: 17,
      size: 7.5,
      font: fontRegular,
      color: muted,
    });
  };

  const drawPageHeader = (firstPage: boolean) => {
    page = doc.addPage(pageSize);
    // Top brand band
    page.drawRectangle({ x: 0, y: pageSize[1] - 8, width: pageSize[0], height: 8, color: green });
    if (firstPage) {
      page.drawText(pdfSafe("MEDREGISTRY"), {
        x: margin,
        y: pageSize[1] - 42,
        size: 8,
        font: fontBold,
        color: green,
      });
      page.drawText(pdfSafe(REGION_NAME.toUpperCase()), {
        x: margin,
        y: pageSize[1] - 54,
        size: 8,
        font: fontRegular,
        color: muted,
      });
      page.drawText(pdfSafe(input.title), {
        x: margin,
        y: pageSize[1] - 84,
        size: 20,
        font: fontBold,
        color: brand,
      });
      const sub = input.subtitle || `Generated ${formatDate(new Date())} UTC · ${input.rows.length} record${input.rows.length === 1 ? "" : "s"}`;
      page.drawText(pdfSafe(sub), {
        x: margin,
        y: pageSize[1] - 102,
        size: 9,
        font: fontRegular,
        color: muted,
      });
      y = pageSize[1] - 130;
    } else {
      page.drawText(pdfSafe(`${input.title} (continued)`), {
        x: margin,
        y: pageSize[1] - 44,
        size: 12,
        font: fontBold,
        color: brand,
      });
      y = pageSize[1] - 66;
    }
    drawTableHeader();
  };

  const drawTableHeader = () => {
    const headerHeight = 22;
    page.drawRectangle({ x: margin, y: y - headerHeight, width: contentWidth, height: headerHeight, color: green });
    input.columns.forEach((column, i) => {
      const label = pdfSafe(column.header).toUpperCase();
      page.drawText(label, {
        x: colX[i] + 5,
        y: y - headerHeight + 7.5,
        size: 6.8,
        font: fontBold,
        color: white,
        maxWidth: colWidths[i] - 10,
      });
    });
    y -= headerHeight;
  };

  const ensureSpace = (needed: number, firstPageRef: { value: boolean }) => {
    if (y - needed < 46) {
      firstPageRef.value = false;
      drawPageHeader(false);
      pageNumber += 1;
    }
  };

  const firstPageRef = { value: true };
  drawPageHeader(true);

  if (input.rows.length === 0) {
    page.drawText("No records match the selected filters.", {
      x: margin,
      y: y - 28,
      size: 11,
      font: fontRegular,
      color: muted,
    });
  }

  let rowIndex = 0;
  for (const row of input.rows) {
    const cellLines = input.columns.map((column, i) =>
      wrapText(cell(row[column.key]), fontRegular, 7.6, colWidths[i] - 10),
    );
    const maxLines = Math.max(...cellLines.map((l) => l.length), 1);
    const rowHeight = Math.max(20, maxLines * 9.6 + 8);

    ensureSpace(rowHeight, firstPageRef);

    if (rowIndex % 2 === 1) {
      page.drawRectangle({ x: margin, y: y - rowHeight, width: contentWidth, height: rowHeight, color: sand });
    }
    // Row separator
    page.drawLine({
      start: { x: margin, y: y - rowHeight },
      end: { x: margin + contentWidth, y: y - rowHeight },
      thickness: 0.4,
      color: line,
    });
    cellLines.forEach((lines, i) => {
      lines.forEach((textLine, li) => {
        page.drawText(textLine, {
          x: colX[i] + 5,
          y: y - 13 - li * 9.6,
          size: 7.6,
          font: fontRegular,
          color: ink,
        });
      });
    });
    y -= rowHeight;
    rowIndex += 1;
  }

  const pages = doc.getPages();
  pages.forEach((p, idx) => drawFooter(p, idx + 1, pages.length));

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

// ─── Row builders ────────────────────────────────────────────────────────────

export const DOCTOR_EXPORT_COLUMNS: ExportColumn[] = [
  { header: "Registration ID", key: "registrationNumber", width: 14 },
  { header: "Full name", key: "fullName", width: 24 },
  { header: "Specialization", key: "specialization", width: 20 },
  { header: "License no.", key: "licenseNumber", width: 16 },
  { header: "License expiry", key: "licenseExpiry", width: 12 },
  { header: "Status", key: "status", width: 12 },
  { header: "Qualifications", key: "qualifications", width: 24 },
  { header: "Clinics / facilities", key: "clinics", width: 28 },
  { header: "Phone", key: "phone", width: 15 },
  { header: "Email", key: "email", width: 22 },
  { header: "Registered", key: "createdAt", width: 12 },
];

export const CLINIC_EXPORT_COLUMNS: ExportColumn[] = [
  { header: "Registration ID", key: "registrationNumber", width: 14 },
  { header: "Facility name", key: "name", width: 26 },
  { header: "Type", key: "facilityType", width: 16 },
  { header: "License no.", key: "licenseNumber", width: 16 },
  { header: "License expiry", key: "licenseExpiry", width: 12 },
  { header: "Status", key: "status", width: 12 },
  { header: "District", key: "district", width: 14 },
  { header: "Address", key: "address", width: 28 },
  { header: "Doctors", key: "doctorCount", width: 9 },
  { header: "Fee range", key: "feeRange", width: 16 },
  { header: "Phone", key: "phone", width: 15 },
  { header: "Email", key: "email", width: 20 },
  { header: "Registered", key: "createdAt", width: 12 },
];

export function statusText(status: VerificationStatus) {
  return VERIFICATION_STATUS_LABELS[status] ?? status;
}

export function exportFilename(prefix: string, format: "csv" | "xlsx" | "pdf") {
  return `medregistry-${prefix}-${new Date().toISOString().slice(0, 10)}.${format}`;
}

export function exportContentType(format: "csv" | "xlsx" | "pdf") {
  switch (format) {
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "pdf":
      return "application/pdf";
    default:
      return "text/csv; charset=utf-8";
  }
}
