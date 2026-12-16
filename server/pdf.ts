import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument, PDFFont, PDFPage, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  BARCODE_BOX,
  BLEED,
  MIN_DPI,
  MIN_PAGES,
  PT,
  SPINE_TEXT_MARGIN,
  SPINE_TEXT_MIN_PAGES,
  coverSize,
  getTrim,
  insideMargin,
  interiorPageSize,
  outsideMargin,
} from './kdp.js';
import { ROOT, projectDir } from './paths.js';
import type { Project } from './types.js';

type Lang = 'en' | 'pt' | 'es';
const T: Record<Lang, Record<string, string>> = {
  en: {
    rights: 'All rights reserved. No part of this publication may be reproduced, distributed, or transmitted in any form or by any means without the prior written permission of the publisher, except for brief quotations in reviews.',
    ai: 'Illustrations were created with the assistance of AI tools and curated by the author.',
    belongs: 'This book belongs to:',
    test: 'Test your colors',
    thanks: 'Thank you!',
    thanksBody: 'We hope you had fun coloring! If you enjoyed this book, please consider leaving a review on Amazon — it helps us a lot.',
    by: 'by',
  },
  pt: {
    rights: 'Todos os direitos reservados. Nenhuma parte desta publicação pode ser reproduzida, distribuída ou transmitida por qualquer meio sem autorização prévia por escrito do editor, exceto citações breves em resenhas.',
    ai: 'As ilustrações foram criadas com auxílio de ferramentas de IA e selecionadas pelo autor.',
    belongs: 'Este livro pertence a:',
    test: 'Teste suas cores',
    thanks: 'Obrigado!',
    thanksBody: 'Esperamos que você tenha se divertido colorindo! Se gostou do livro, deixe uma avaliação na Amazon — isso ajuda muito.',
    by: 'por',
  },
  es: {
    rights: 'Todos los derechos reservados. Ninguna parte de esta publicación puede ser reproducida, distribuida o transmitida por ningún medio sin el permiso previo por escrito del editor, salvo citas breves en reseñas.',
    ai: 'Las ilustraciones se crearon con ayuda de herramientas de IA y fueron seleccionadas por el autor.',
    belongs: 'Este libro pertenece a:',
    test: 'Prueba tus colores',
    thanks: '¡Gracias!',
    thanksBody: '¡Esperamos que te hayas divertido coloreando! Si te gustó este libro, deja una reseña en Amazon: nos ayuda mucho.',
    by: 'por',
  },
};

type Slot =
  | { kind: 'title' }
  | { kind: 'copyright' }
  | { kind: 'belongs' }
  | { kind: 'test' }
  | { kind: 'thanks' }
  | { kind: 'drawing'; file: string; caption?: string; pageId: string }
  | { kind: 'blank'; back?: boolean; pad?: boolean };

export interface ExportResult {
  file: string;
  pageCount: number;
  warnings: string[];
}

/** Monta a sequência de páginas do miolo (cada desenho na página da direita, verso em branco). */
export function interiorPlan(p: Project): Slot[] {
  const e = p.book.extras;
  const slots: Slot[] = [];
  if (e.titlePage) slots.push({ kind: 'title' }, e.copyrightPage ? { kind: 'copyright' } : { kind: 'blank' });
  else if (e.copyrightPage) slots.push({ kind: 'copyright' }, { kind: 'blank' });
  if (e.belongsTo) slots.push({ kind: 'belongs' }, { kind: 'blank', back: true });
  const pages = p.pages.filter((pg) => pg.image && (pg.status === 'approved' || pg.status === 'done'));
  for (const pg of pages) slots.push({ kind: 'drawing', file: pg.image!, caption: pg.caption, pageId: pg.id }, { kind: 'blank', back: true });
  if (e.testColors) slots.push({ kind: 'test' }, { kind: 'blank', back: true });
  if (e.thankYou) slots.push({ kind: 'thanks' }, { kind: 'blank' });
  while (slots.length < MIN_PAGES) slots.push({ kind: 'blank', back: true, pad: true });
  if (slots.length % 2) slots.push({ kind: 'blank' });
  return slots;
}

/** Nº de páginas do PDF se o livro tivesse N desenhos (mesmas páginas extras do projeto). */
export function pageCountForDrawings(p: Project, drawings: number): number {
  const e = p.book.extras;
  let n = drawings * 2;
  if (e.titlePage || e.copyrightPage) n += 2;
  if (e.belongsTo) n += 2;
  if (e.testColors) n += 2;
  if (e.thankYou) n += 2;
  n = Math.max(n, MIN_PAGES);
  return n % 2 ? n + 1 : n;
}

export function interiorPageCount(p: Project): number {
  return interiorPlan(p).length;
}

export async function buildInterior(p: Project): Promise<ExportResult> {
  const dir = projectDir(p.id);
  const lang = (p.book.language ?? 'en') as Lang;
  const t = T[lang];
  const trim = getTrim(p.book.trim);
  const bleed = p.book.bleed;
  const slots = interiorPlan(p);
  const n = slots.length;
  const size = interiorPageSize(trim, bleed);
  const gutter = insideMargin(n);
  const outer = outsideMargin(bleed);
  const warnings: string[] = [];

  const drawings = slots.filter((s) => s.kind === 'drawing').length;
  if (drawings === 0) warnings.push('Nenhum desenho aprovado/pronto — o PDF terá só páginas extras.');
  const padded = slots.filter((s) => s.kind === 'blank' && s.pad).length;
  if (padded) warnings.push(`${padded} página(s) em branco adicionadas para atingir o mínimo de ${MIN_PAGES} páginas do KDP.`);

  const doc = await PDFDocument.create();
  doc.setTitle(p.book.title);
  doc.setAuthor(p.book.author || 'Unknown');
  doc.setCreator('ColorForge');
  const { font, bold } = await embedFonts(doc);

  for (let i = 0; i < n; i++) {
    const slot = slots[i];
    const page = doc.addPage([size.w * PT, size.h * PT]);
    const recto = i % 2 === 0; // página 1 (índice 0) é a da direita
    // retângulo do corte (trim) dentro da página com sangria
    const trimX = bleed && !recto ? BLEED : 0;
    const trimY = bleed ? BLEED : 0;
    const safe = Math.max(p.book.safeMargin, outer);
    const box = {
      x: trimX + (recto ? Math.max(gutter, p.book.safeMargin) : safe),
      y: trimY + safe,
      w: trim.w - Math.max(gutter, p.book.safeMargin) - safe,
      h: trim.h - 2 * safe,
    };
    const cx = box.x + box.w / 2;

    switch (slot.kind) {
      case 'title': {
        let y = trimY + trim.h * 0.62;
        y = centerWrapped(page, bold, p.book.title, cx, y, box.w, 30, 1.15);
        if (p.book.subtitle) y = centerWrapped(page, font, p.book.subtitle, cx, y - 0.25, box.w * 0.9, 15, 1.3);
        if (p.book.author) centerWrapped(page, font, `${t.by} ${p.book.author}`, cx, trimY + trim.h * 0.22, box.w, 13, 1.3);
        break;
      }
      case 'copyright': {
        const lines = [
          `${p.book.title}`,
          `Copyright © ${p.book.year} ${p.book.author}`.trim(),
          '',
          t.rights,
          '',
          t.ai,
        ];
        let y = box.y + 2.2;
        for (const l of lines) y = leftWrapped(page, font, l, box.x, y, box.w, 8.5, 1.4) - 0.05;
        break;
      }
      case 'belongs': {
        centerWrapped(page, bold, t.belongs, cx, trimY + trim.h * 0.6, box.w, 26, 1.2);
        const lineY = (trimY + trim.h * 0.45) * PT;
        page.drawLine({ start: { x: (box.x + 0.6) * PT, y: lineY }, end: { x: (box.x + box.w - 0.6) * PT, y: lineY }, thickness: 1.5 });
        page.drawRectangle({ x: (box.x + 0.2) * PT, y: (trimY + trim.h * 0.3) * PT, width: (box.w - 0.4) * PT, height: trim.h * 0.42 * PT, borderWidth: 2, borderColor: rgb(0, 0, 0), opacity: 0 });
        break;
      }
      case 'test': {
        const top = box.y + box.h - 0.2;
        centerWrapped(page, bold, t.test, cx, top, box.w, 22, 1.2);
        const cols = 4;
        const rows = 6;
        const gw = box.w / cols;
        const gh = (box.h - 1.2) / rows;
        const r = Math.min(gw, gh) * 0.36;
        for (let ry = 0; ry < rows; ry++)
          for (let cxI = 0; cxI < cols; cxI++)
            page.drawCircle({ x: (box.x + gw * (cxI + 0.5)) * PT, y: (box.y + gh * (ry + 0.5)) * PT, size: r * PT, borderWidth: 1.6, borderColor: rgb(0, 0, 0), opacity: 0 });
        break;
      }
      case 'thanks': {
        let y = centerWrapped(page, bold, t.thanks, cx, trimY + trim.h * 0.6, box.w, 30, 1.2);
        centerWrapped(page, font, t.thanksBody, cx, y - 0.2, box.w * 0.8, 13, 1.45);
        break;
      }
      case 'drawing': {
        const file = path.join(dir, slot.file);
        if (!fs.existsSync(file)) {
          warnings.push(`Imagem não encontrada: ${slot.file}`);
          break;
        }
        const capH = slot.caption ? 0.45 : 0;
        const img = await embedImage(doc, file);
        const availW = box.w;
        const availH = box.h - capH;
        const scale = Math.min(availW / img.width, availH / img.height); // polegadas por pixel
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dpi = 1 / scale;
        if (dpi < MIN_DPI - 1) warnings.push(`Página ${i + 1}: resolução ${Math.round(dpi)} DPI (< ${MIN_DPI}). Regenere ou use imagem maior.`);
        page.drawImage(img.ref, { x: (box.x + (availW - dw) / 2) * PT, y: (box.y + capH + (availH - dh) / 2) * PT, width: dw * PT, height: dh * PT });
        if (slot.caption) centerWrapped(page, bold, slot.caption, cx, box.y + 0.3, box.w, 16, 1.2);
        break;
      }
      case 'blank': {
        if (slot.back && p.book.extras.backText) centerWrapped(page, font, p.book.extras.backText, cx, trimY + 0.6, box.w, 7, 1.3, rgb(0.6, 0.6, 0.6));
        break;
      }
    }
  }

  const out = path.join(dir, 'exports', `interior-${p.book.trim}-${n}p${bleed ? '-bleed' : ''}.pdf`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, await doc.save());
  return { file: path.relative(dir, out).replace(/\\/g, '/'), pageCount: n, warnings };
}

export async function buildCover(p: Project): Promise<ExportResult> {
  const dir = projectDir(p.id);
  const trim = getTrim(p.book.trim);
  const pageCount = interiorPageCount(p);
  const { w, h, spine } = coverSize(trim, pageCount, p.book.paper);
  const warnings: string[] = [];
  const doc = await PDFDocument.create();
  doc.setTitle(`${p.book.title} — cover`);
  const { font, bold } = await embedFonts(doc);
  const page = doc.addPage([w * PT, h * PT]);
  const bg = hex(p.cover.backColor || '#ffffff');
  const fg = hex(p.cover.textColor || '#222222');

  // fundo inteiro (contracapa + lombada)
  page.drawRectangle({ x: 0, y: 0, width: w * PT, height: h * PT, color: bg });

  const frontX = BLEED + trim.w + spine;
  // capa (arte cobre o painel frontal + sangria)
  if (p.cover.image && fs.existsSync(path.join(dir, p.cover.image))) {
    const fw = trim.w + BLEED;
    const buf = await sharp(path.join(dir, p.cover.image))
      .resize({ width: Math.round(fw * MIN_DPI), height: Math.round(h * MIN_DPI), fit: 'cover', position: 'attention' })
      .jpeg({ quality: 93 })
      .toBuffer();
    const img = await doc.embedJpg(buf);
    page.drawImage(img, { x: frontX * PT, y: 0, width: fw * PT, height: h * PT });
  } else warnings.push('Capa sem arte — gere ou envie a imagem da capa.');

  if (p.cover.overlayTitle || !p.cover.image) {
    const boxW = trim.w - 1;
    const badgeOn = p.cover.ageBadge && !!p.book.ageRange?.trim();
    const top = h - BLEED - 0.55 - (badgeOn ? 1.1 : 0); // abaixo do selo de idade
    const titleSize = 34;
    const lines = wrap(bold, p.book.title, boxW * PT, titleSize);
    const subLines = p.book.subtitle ? wrap(font, p.book.subtitle, boxW * PT, 15) : [];
    const boxH = lines.length * titleSize * 1.15 + subLines.length * 15 * 1.3 + 48;
    page.drawRectangle({ x: (frontX + 0.5) * PT, y: top * PT - boxH, width: boxW * PT, height: boxH, color: rgb(1, 1, 1), opacity: 0.86 });
    let y = top - 0.35;
    y = centerWrapped(page, bold, p.book.title, frontX + trim.w / 2, y, boxW - 0.3, titleSize, 1.15, fg);
    if (p.book.subtitle) centerWrapped(page, font, p.book.subtitle, frontX + trim.w / 2, y - 0.05, boxW - 0.3, 15, 1.3, fg);
  }

  // selo de idade no canto superior direito da capa (dentro da área segura)
  if (p.cover.ageBadge && p.book.ageRange?.trim()) {
    const r = 0.62;
    const cx = frontX + trim.w - 0.4 - r;
    const cy = h - BLEED - 0.4 - r;
    const white = rgb(1, 1, 1);
    page.drawCircle({ x: cx * PT, y: cy * PT, size: r * PT, color: hex(p.cover.badgeColor || '#FF5C8A'), borderColor: white, borderWidth: 4 });
    const label = 'AGES';
    const range = sanitize(bold, p.book.ageRange.trim());
    const ls = 11;
    let rs = 26;
    while (rs > 12 && bold.widthOfTextAtSize(range, rs) > r * 1.6 * PT) rs -= 1;
    page.drawText(label, { x: cx * PT - bold.widthOfTextAtSize(label, ls) / 2, y: cy * PT + rs * 0.42, size: ls, font: bold, color: white });
    page.drawText(range, { x: cx * PT - bold.widthOfTextAtSize(range, rs) / 2, y: cy * PT - rs * 0.62, size: rs, font: bold, color: white });
  }

  // lombada
  if (pageCount >= SPINE_TEXT_MIN_PAGES) {
    const spineX = BLEED + trim.w;
    const usable = spine - 2 * SPINE_TEXT_MARGIN;
    const size = Math.min(14, usable * PT * 0.8);
    const text = sanitize(bold, `${p.book.title}${p.book.author ? '   ·   ' + p.book.author : ''}`);
    const tw = bold.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: (spineX + spine / 2) * PT - size * 0.35,
      y: (h / 2) * PT + tw / 2,
      size,
      font: bold,
      color: fg,
      rotate: degrees(-90),
    });
  } else warnings.push(`Lombada sem texto: o KDP só permite texto com ${SPINE_TEXT_MIN_PAGES}+ páginas (este livro tem ${pageCount}).`);

  // contracapa: amostras + texto, deixando livre a área do código de barras
  const backX = BLEED + 0.375;
  const backW = trim.w - 0.75;
  let y = h - BLEED - 0.6;
  const samples = p.pages.filter((pg) => pg.image && (pg.status === 'approved' || pg.status === 'done')).slice(0, 3);
  if (samples.length) {
    const gap = 0.2;
    const tw = (backW - gap * (samples.length - 1)) / samples.length;
    const thH = tw * (trim.h / trim.w);
    for (let i = 0; i < samples.length; i++) {
      const buf = await sharp(path.join(dir, samples[i].image!)).resize({ width: Math.round(tw * 200) }).jpeg({ quality: 85 }).toBuffer();
      const img = await doc.embedJpg(buf);
      const sc = Math.min(tw / (img.width / 200), thH / (img.height / 200));
      const iw = (img.width / 200) * sc;
      const ih = (img.height / 200) * sc;
      const x = backX + i * (tw + gap);
      page.drawRectangle({ x: x * PT, y: (y - thH) * PT, width: tw * PT, height: thH * PT, color: rgb(1, 1, 1), borderColor: fg, borderWidth: 1 });
      page.drawImage(img, { x: (x + (tw - iw) / 2) * PT, y: (y - thH + (thH - ih) / 2) * PT, width: iw * PT, height: ih * PT });
    }
    y -= thH + 0.4;
  }
  const barcodeTop = BLEED + 0.25 + BARCODE_BOX.h + 0.15;
  const backText = p.cover.backText || stripHtml(p.listing.description);
  if (backText) {
    const end = leftWrapped(page, font, backText, backX, y, backW, 12, 1.45, fg, barcodeTop);
    if (end < barcodeTop) warnings.push('Texto da contracapa foi cortado para não invadir a área do código de barras.');
  }
  // A área do código de barras (2" × 1,2", canto inferior direito da contracapa) fica livre: o KDP imprime o código ali.

  const out = path.join(dir, 'exports', `cover-${p.book.trim}-${pageCount}p-spine${spine.toFixed(3)}in.pdf`);
  fs.writeFileSync(out, await doc.save());
  return { file: path.relative(dir, out).replace(/\\/g, '/'), pageCount, warnings };
}

// ---------------------------------------------------------------------------
/**
 * Fontes embutidas no PDF (Poppins, licença OFL, em server/fonts). As fontes padrão do PDF
 * (Helvetica) não são embutidas e o Previewer do KDP reclama ("Fonts are not properly embedded").
 */
async function embedFonts(doc: PDFDocument) {
  doc.registerFontkit(fontkit);
  const dir = path.join(ROOT, 'server', 'fonts');
  const font = await doc.embedFont(fs.readFileSync(path.join(dir, 'Poppins-Regular.ttf')), { subset: true });
  const bold = await doc.embedFont(fs.readFileSync(path.join(dir, 'Poppins-Bold.ttf')), { subset: true });
  return { font, bold };
}

async function embedImage(doc: PDFDocument, file: string) {
  // PNG em escala de cinza/1 canal: pdf-lib embute bem; garantimos PNG 8-bit sem alpha
  const buf = await sharp(file).flatten({ background: '#ffffff' }).grayscale().png({ compressionLevel: 9, palette: false }).toBuffer();
  const ref = await doc.embedPng(buf);
  return { ref, width: ref.width, height: ref.height };
}

function sanitize(font: PDFFont, s: string): string {
  // fonte TrueType embutida: pergunta ao fontkit se o glifo existe (encodeText não falha nela)
  const fk = (font as any).embedder?.font as { hasGlyphForCodePoint?: (c: number) => boolean } | undefined;
  const has = (ch: string) => {
    if (fk?.hasGlyphForCodePoint) {
      if (!/\s/.test(ch) && !fk.hasGlyphForCodePoint(ch.codePointAt(0)!)) throw new Error('sem glifo');
    } else font.encodeText(ch);
  };
  let out = '';
  for (const ch of s) {
    try {
      has(ch);
      out += ch;
    } catch {
      // caractere fora do WinAnsi (emoji, CJK…): tenta sem acento, senão descarta
      const plain = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      try {
        has(plain);
        out += plain;
      } catch {
        /* descarta */
      }
    }
  }
  return out;
}

function wrap(font: PDFFont, text: string, maxWidthPt: number, size: number): string[] {
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const para = sanitize(font, raw);
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = cur ? `${cur} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidthPt || !cur) cur = test;
      else {
        lines.push(cur);
        cur = word;
      }
    }
    lines.push(cur);
  }
  return lines;
}

/** Desenha texto centralizado com quebra; y = topo (in). Retorna y após o texto (in). */
function centerWrapped(page: PDFPage, font: PDFFont, text: string, cx: number, y: number, maxW: number, size: number, lh: number, color = rgb(0, 0, 0)) {
  let yy = y * PT;
  for (const line of wrap(font, text, maxW * PT, size)) {
    yy -= size;
    page.drawText(line, { x: cx * PT - font.widthOfTextAtSize(line, size) / 2, y: yy, size, font, color });
    yy -= size * (lh - 1);
  }
  return yy / PT;
}

function leftWrapped(page: PDFPage, font: PDFFont, text: string, x: number, y: number, maxW: number, size: number, lh: number, color = rgb(0, 0, 0), minY = 0) {
  let yy = y * PT;
  for (const line of wrap(font, text, maxW * PT, size)) {
    if (yy - size < minY * PT) return minY - 0.01;
    yy -= size;
    if (line) page.drawText(line, { x: x * PT, y: yy, size, font, color });
    yy -= size * (lh - 1);
  }
  return yy / PT;
}

function hex(h: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export function stripHtml(s: string) {
  return (s || '')
    .replace(/<\/(p|li|h4|h5|h6)>|<br\s*\/?>/gi, '\n')
    .replace(/<li>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
