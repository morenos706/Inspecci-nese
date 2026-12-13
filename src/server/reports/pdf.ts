import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { Cell, ReportSection, TableReport } from "@/server/reports/types";
import { PREBEL_LOGO_RATIO, PREBEL_LOGO_WHITE_PNG_BASE64 } from "@/server/reports/brand-assets";

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// Línea gráfica Prebel (manual de marca, igual que SIGBE)
const INK = hex("#1f2a33");
const MUTED = hex("#5f6b76");
const BRAND = hex("#40637d"); // Azul Prebel
const GRAY = hex("#55606b"); // Gris Prebel: encabezado de tablas
const LIGHT = hex("#f1eeea"); // fondo de etiquetas
const BORDER = hex("#d6d2c4");
const ZEBRA = hex("#f6f4f1");
const WHITE = rgb(1, 1, 1);
/** Barra de colores secundarios (1, 4, 2, 3, 5). */
const BRAND_BAR = ["#5e8ab4", "#6fa287", "#8dc8e8", "#5c7f71", "#ff8674"].map(hex);

const SYSTEM_NAME = "SISTEMA DE GESTIÓN DE AMENAZAS - SST";
const FOOTER_NOTE = "Documento con datos personales protegidos (Ley 1581 de 2012). Uso exclusivo de la organización.";

const MARGIN = 36;
const BAND_FIRST = 72; // encabezado de la primera página
const BAND_NEXT = 26; // encabezado de las páginas siguientes
const BAR = 4;

/**
 * Documento PDF con utilidades de maquetación: texto con ajuste de línea,
 * tablas con salto de página y encabezado repetido, imágenes y pie con
 * numeración, con la línea gráfica de Prebel (banda azul con logo, barra de
 * colores, tablas en gris Prebel). Tamaño carta. Usa las fuentes estándar (Helvetica, codificación WinAnsi):
 * cubre el español; los caracteres no representables se sustituyen.
 */
export class PdfBuilder {
  private doc!: PDFDocument;
  private font!: PDFFont;
  private bold!: PDFFont;
  private logo: PDFImage | null = null;
  page!: PDFPage;
  y = 0;
  private readonly size: [number, number];
  private charCache = new Map<string, string>();

  constructor(
    private readonly meta: { organization: string; title: string; generatedBy: string; generatedAt: string },
    landscape = false,
  ) {
    this.size = landscape ? [792, 612] : [612, 792];
  }

  static async create(meta: PdfBuilder["meta"], landscape = false) {
    const b = new PdfBuilder(meta, landscape);
    b.doc = await PDFDocument.create();
    b.doc.setTitle(meta.title);
    b.doc.setCreator("Sistema de Gestión de Amenazas - SST · Prebel");
    b.font = await b.doc.embedFont(StandardFonts.Helvetica);
    b.bold = await b.doc.embedFont(StandardFonts.HelveticaBold);
    b.logo = await b.doc.embedPng(Buffer.from(PREBEL_LOGO_WHITE_PNG_BASE64, "base64")).catch(() => null);
    b.addPage();
    return b;
  }

  get width() {
    return this.size[0] - MARGIN * 2;
  }

  /** Sustituye caracteres que Helvetica/WinAnsi no puede codificar. */
  safe(text: string): string {
    const replacements: Record<string, string> = { "≥": ">=", "≤": "<=", "✓": "OK", "→": "->", "–": "-", " ": " " };
    let out = "";
    for (const ch of text.replace(/\r/g, "")) {
      // Los saltos de línea se conservan: `wrap` los usa para separar párrafos.
      if (ch === "\n") {
        out += ch;
        continue;
      }
      let s = this.charCache.get(ch);
      if (s === undefined) {
        s = replacements[ch] ?? ch;
        try {
          this.font.encodeText(s);
        } catch {
          s = "?";
        }
        this.charCache.set(ch, s);
      }
      out += s;
    }
    return out;
  }

  private addPage() {
    const first = !this.page;
    this.page = this.doc.addPage(this.size);
    const [w, h] = this.size;
    const band = first ? BAND_FIRST : BAND_NEXT;
    this.page.drawRectangle({ x: 0, y: h - band, width: w, height: band, color: BRAND });
    BRAND_BAR.forEach((color, i) => this.page.drawRectangle({ x: (w / 5) * i, y: h - band - BAR, width: w / 5 + 0.5, height: BAR, color }));
    const right = (text: string, y: number, size: number, font = this.font) =>
      this.page.drawText(this.safe(text), { x: w - MARGIN - font.widthOfTextAtSize(this.safe(text), size), y, size, font, color: WHITE });
    if (first) {
      let x = MARGIN;
      if (this.logo) {
        const lh = 26;
        this.page.drawImage(this.logo, { x, y: h - band / 2 - lh / 2, width: lh * PREBEL_LOGO_RATIO, height: lh });
        x += lh * PREBEL_LOGO_RATIO + 18;
        this.page.drawLine({ start: { x: x - 9, y: h - 18 }, end: { x: x - 9, y: h - band + 18 }, thickness: 0.6, color: WHITE, opacity: 0.5 });
      }
      this.page.drawText(this.safe(this.meta.organization), { x, y: h - 32, size: 12, font: this.bold, color: WHITE });
      this.page.drawText(this.safe(SYSTEM_NAME), { x, y: h - 46, size: 7, font: this.font, color: WHITE, opacity: 0.85 });
      right(this.meta.title, h - 30, 8, this.bold);
      right(`Generado: ${this.meta.generatedAt}`, h - 42, 7);
      this.y = h - band - BAR - 16;
    } else {
      this.page.drawText(this.safe(this.meta.organization.toUpperCase()), { x: MARGIN, y: h - 16, size: 7.5, font: this.bold, color: WHITE });
      right(this.meta.title, h - 16, 7.5);
      this.y = h - band - BAR - 14;
    }
  }

  ensure(height: number) {
    if (this.y - height < MARGIN + 24) this.addPage();
  }

  wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of this.safe(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        // palabra más larga que el ancho: se corta
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
          let cut = rest.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }

  text(content: string, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; gap?: number; x?: number; width?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.bold ? this.bold : this.font;
    const lines = this.wrap(content, font, size, opts.width ?? this.width);
    for (const line of lines) {
      this.ensure(size + 3);
      this.page.drawText(line, { x: MARGIN + (opts.x ?? 0), y: this.y - size, size, font, color: opts.color ?? INK });
      this.y -= size + 3;
    }
    this.y -= opts.gap ?? 4;
  }

  heading(title: string, subtitle?: string) {
    this.text(title, { size: 15, bold: true, color: BRAND, gap: 2 });
    if (subtitle) this.text(subtitle, { size: 9, color: MUTED, gap: 8 });
    else this.y -= 4;
  }

  /** Título de sección: banda azul Prebel con texto blanco en mayúsculas. */
  section(title: string) {
    const h = 17;
    this.ensure(h + 40);
    this.y -= 4;
    this.page.drawRectangle({ x: MARGIN, y: this.y - h, width: this.width, height: h, color: BRAND });
    this.page.drawText(this.safe(title.toUpperCase()), { x: MARGIN + 6, y: this.y - h + 5.5, size: 8.5, font: this.bold, color: WHITE });
    this.y -= h + 8;
  }

  /** Pares etiqueta/valor en una cuadrícula con bordes (etiqueta en gris claro). */
  keyValues(pairs: [string, string][], columns = 3) {
    const colW = this.width / columns;
    const labelW = colW * 0.4;
    const valueW = colW - labelW;
    const pad = 4;
    for (let i = 0; i < pairs.length; i += columns) {
      const chunk = pairs.slice(i, i + columns);
      const cells = chunk.map(([label, value]) => ({
        label: this.wrap(label, this.bold, 7, labelW - pad * 2),
        value: this.wrap(value || "—", this.font, 8.5, valueW - pad * 2),
      }));
      const h = Math.max(16, ...cells.map((c) => Math.max(c.label.length * 9, c.value.length * 10.5) + pad * 2));
      this.ensure(h);
      cells.forEach((c, k) => {
        const x = MARGIN + k * colW;
        this.page.drawRectangle({ x, y: this.y - h, width: labelW, height: h, color: LIGHT });
        this.page.drawRectangle({ x, y: this.y - h, width: colW, height: h, borderColor: BORDER, borderWidth: 0.5 });
        c.label.forEach((line, li) => this.page.drawText(line, { x: x + pad, y: this.y - pad - 7 - li * 9, size: 7, font: this.bold, color: GRAY }));
        c.value.forEach((line, li) =>
          this.page.drawText(line, { x: x + labelW + pad, y: this.y - pad - 8.5 - li * 10.5, size: 8.5, font: this.font, color: INK }),
        );
      });
      this.y -= h;
    }
    this.y -= 10;
  }

  /**
   * Anchos proporcionales a `width`, pero ninguna columna queda más angosta
   * que su palabra más larga (códigos, fechas, encabezados), hasta un tope.
   * El espacio extra se toma de las columnas que tienen holgura.
   */
  private columnWidths(section: ReportSection, size: number, pad: number): number[] {
    const cap = 90;
    const longest = (text: string, font: PDFFont) =>
      Math.max(
        0,
        ...this.safe(text)
          .split(/\s+/)
          .map((w) => font.widthOfTextAtSize(w, size)),
      );
    const mins = section.columns.map((c, i) => {
      let m = longest(c.header, this.bold);
      for (const row of section.rows.slice(0, 500)) m = Math.max(m, longest(formatCell(row[i] ?? null), this.font));
      return Math.min(cap, m + pad * 2 + 1);
    });
    const total = section.columns.reduce((a, c) => a + c.width, 0);
    const widths = section.columns.map((c) => (c.width / total) * this.width);
    for (let pass = 0; pass < 5; pass++) {
      const deficit = widths.reduce((a, w, i) => a + Math.max(0, mins[i]! - w), 0);
      if (deficit < 0.5) break;
      const slack = widths.map((w, i) => Math.max(0, w - mins[i]!));
      const totalSlack = slack.reduce((a, b) => a + b, 0);
      if (totalSlack <= 0) break;
      const take = Math.min(deficit, totalSlack);
      widths.forEach((w, i) => {
        widths[i] = w < mins[i]! ? mins[i]! : w - (slack[i]! / totalSlack) * take;
      });
    }
    // normaliza por si no hubo holgura suficiente
    const sum = widths.reduce((a, b) => a + b, 0);
    return widths.map((w) => (w / sum) * this.width);
  }

  table(section: ReportSection) {
    const size = 8;
    const pad = 4;
    const widths = this.columnWidths(section, size, pad);
    const drawHeader = () => {
      const lines = section.columns.map((c, i) => this.wrap(c.header, this.bold, size, widths[i]! - pad * 2));
      const h = Math.max(...lines.map((l) => l.length)) * (size + 2) + pad * 2;
      this.ensure(h + 16);
      this.page.drawRectangle({ x: MARGIN, y: this.y - h, width: this.width, height: h, color: GRAY });
      let x = MARGIN;
      lines.forEach((ls, i) => {
        ls.forEach((line, li) =>
          this.page.drawText(line, { x: x + pad, y: this.y - pad - size - li * (size + 2), size, font: this.bold, color: WHITE }),
        );
        x += widths[i]!;
      });
      this.y -= h;
    };

    if (section.heading) this.section(section.heading);
    if (section.rows.length === 0) {
      this.text("Sin registros para los filtros seleccionados.", { size: 9, color: MUTED, gap: 10 });
      return;
    }
    drawHeader();
    section.rows.forEach((row, r) => {
      const cells = row.map((cell, i) => this.wrap(formatCell(cell), this.font, size, widths[i]! - pad * 2));
      const h = Math.max(...cells.map((c) => c.length)) * (size + 2) + pad * 2;
      if (this.y - h < MARGIN + 24) {
        this.addPage();
        drawHeader();
      }
      if (r % 2 === 1) this.page.drawRectangle({ x: MARGIN, y: this.y - h, width: this.width, height: h, color: ZEBRA });
      let x = MARGIN;
      cells.forEach((lines, i) => {
        const col = section.columns[i]!;
        lines.forEach((line, li) => {
          const tx = col.align === "right" ? x + widths[i]! - pad - this.font.widthOfTextAtSize(line, size) : x + pad;
          this.page.drawText(line, { x: tx, y: this.y - pad - size - li * (size + 2), size, font: this.font, color: INK });
        });
        x += widths[i]!;
      });
      this.y -= h;
      this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + this.width, y: this.y }, thickness: 0.4, color: BORDER });
    });
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + this.width, y: this.y }, thickness: 1, color: BRAND });
    this.y -= 14;
  }

  async embedImage(bytes: Uint8Array, mime: string): Promise<PDFImage | null> {
    try {
      if (mime === "image/jpeg") return await this.doc.embedJpg(bytes);
      if (mime === "image/png") return await this.doc.embedPng(bytes);
    } catch {
      /* imagen dañada o formato no soportado (webp) */
    }
    return null;
  }

  /** Fila de miniaturas (ajustadas a una caja de `box` puntos). */
  images(images: PDFImage[], box = 120) {
    const gap = 8;
    const perRow = Math.max(1, Math.floor((this.width + gap) / (box + gap)));
    for (let i = 0; i < images.length; i += perRow) {
      this.ensure(box + gap);
      images.slice(i, i + perRow).forEach((img, c) => {
        const scale = Math.min(box / img.width, box / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        this.page.drawImage(img, { x: MARGIN + c * (box + gap) + (box - w) / 2, y: this.y - box + (box - h) / 2, width: w, height: h });
      });
      this.y -= box + gap;
    }
  }

  spacer(h = 8) {
    this.y -= h;
  }

  /** Bloque de firmas: una línea por firmante, repartidas a lo ancho. */
  signatures(labels: string[]) {
    const gap = 18;
    const colW = (this.width - gap * (labels.length - 1)) / labels.length;
    this.ensure(52);
    const lineY = this.y - 32;
    labels.forEach((label, i) => {
      const x = MARGIN + i * (colW + gap);
      this.page.drawLine({ start: { x, y: lineY }, end: { x: x + colW, y: lineY }, thickness: 0.6, color: MUTED });
      this.page.drawText(this.safe(label), { x, y: lineY - 11, size: 8, font: this.font, color: MUTED });
    });
    this.y = lineY - 20;
  }

  /**
   * Firmas manuscritas: una columna por firma con la imagen del trazo sobre
   * la línea y los datos de verificación debajo.
   */
  signedBlocks(blocks: { label: string; image: PDFImage | null; lines: string[] }[]) {
    const gap = 18;
    const colW = (this.width - gap * (blocks.length - 1)) / blocks.length;
    const boxH = 56;
    const textH = Math.max(...blocks.map((b) => b.lines.length)) * 9 + 14;
    this.ensure(boxH + textH + 8);
    const lineY = this.y - boxH;
    blocks.forEach((b, i) => {
      const x = MARGIN + i * (colW + gap);
      if (b.image) {
        const scale = Math.min(colW / b.image.width, (boxH - 4) / b.image.height);
        const w = b.image.width * scale;
        const h = b.image.height * scale;
        this.page.drawImage(b.image, { x: x + (colW - w) / 2, y: lineY + 2, width: w, height: h });
      }
      this.page.drawLine({ start: { x, y: lineY }, end: { x: x + colW, y: lineY }, thickness: 0.6, color: MUTED });
      this.page.drawText(this.safe(b.label), { x, y: lineY - 10, size: 8, font: this.bold, color: INK });
      b.lines.forEach((line, j) => {
        const text = this.wrap(line, this.font, 7, colW)[0] ?? "";
        this.page.drawText(text, { x, y: lineY - 20 - j * 9, size: 7, font: this.font, color: MUTED });
      });
    });
    this.y = lineY - textH;
  }

  async save(): Promise<Uint8Array> {
    const pages = this.doc.getPages();
    pages.forEach((p, i) => {
      p.drawLine({ start: { x: MARGIN, y: 34 }, end: { x: this.size[0] - MARGIN, y: 34 }, thickness: 0.5, color: BORDER });
      const by = this.safe(`Generado el ${this.meta.generatedAt} por ${this.meta.generatedBy}`);
      p.drawText(this.wrap(by, this.font, 6.5, this.width - 80)[0] ?? "", { x: MARGIN, y: 24, size: 6.5, font: this.font, color: MUTED });
      p.drawText(this.wrap(FOOTER_NOTE, this.font, 6.5, this.width - 80)[0] ?? "", { x: MARGIN, y: 15, size: 6.5, font: this.font, color: MUTED });
      const num = `Página ${i + 1} de ${pages.length}`;
      p.drawText(this.safe(num), {
        x: this.size[0] - MARGIN - this.bold.widthOfTextAtSize(this.safe(num), 7),
        y: 20,
        size: 7,
        font: this.bold,
        color: BRAND,
      });
    });
    return this.doc.save();
  }
}

export function formatCell(cell: Cell): string {
  if (cell === null || cell === undefined || cell === "") return "—";
  if (typeof cell === "number") return cell.toLocaleString("es-CO", { maximumFractionDigits: 1 });
  return String(cell);
}

/** Reporte tabular completo a PDF. */
export async function renderTablePdf(report: TableReport, meta: { organization: string; generatedBy: string; generatedAt: string }) {
  const pdf = await PdfBuilder.create({ ...meta, title: report.title }, report.landscape ?? true);
  pdf.heading(report.title, report.subtitle);
  if (report.summary?.length) pdf.keyValues(report.summary, report.landscape === false ? 3 : 5);
  for (const section of report.sections) pdf.table(section);
  return pdf.save();
}
