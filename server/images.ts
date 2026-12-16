import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MIN_DPI } from './kdp.js';

export async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download falhou (${res.status}) ${url.slice(0, 120)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error('arquivo baixado vazio/pequeno demais');
  return buf;
}

/**
 * Line art para impressão: escala de cinza, fundo branco, níveis puxados (branco limpo / preto sólido),
 * ampliado para a área útil em 300 DPI. Com `threshold`, vira preto e branco puro (1 bit visual).
 */
export async function processLineArt(input: Buffer, opts: { maxWIn: number; maxHIn: number; threshold: boolean }) {
  const targetW = Math.round(opts.maxWIn * MIN_DPI);
  const targetH = Math.round(opts.maxHIn * MIN_DPI);
  let img = sharp(input, { failOn: 'none' })
    .rotate()
    .flatten({ background: '#ffffff' })
    .grayscale()
    .resize({ width: targetW, height: targetH, fit: 'inside', kernel: 'lanczos3', withoutEnlargement: false })
    .linear(1.25, -20) // contraste: cinzas claros → branco, traço → mais escuro
    .normalise({ lower: 2, upper: 98 });
  if (opts.threshold) img = img.threshold(170);
  const out = await img.png({ compressionLevel: 9 }).withMetadata({ density: MIN_DPI }).toBuffer();
  const meta = await sharp(out).metadata();
  return { buffer: out, width: meta.width ?? 0, height: meta.height ?? 0 };
}

/** Arte de capa colorida: preenche (cover) o painel frontal com sangria, em 300 DPI. */
/** Margens (pol.) que a arte inteira precisa respeitar dentro do painel da capa. */
export interface CoverInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Capa frontal. Sem `inset`: preenche o painel (corta o excesso) — para artes enviadas pelo usuário.
 * Com `inset`: a arte inteira (título, personagens) cabe dentro da área segura do KDP e a faixa
 * que sobra até a sangria é preenchida com um prolongamento espelhado e desfocado da própria arte.
 * Assim nada importante é cortado no refile, mesmo que a IA encoste o título na borda.
 */
export async function processCover(input: Buffer, wIn: number, hIn: number, inset?: CoverInset) {
  const W = Math.round(wIn * MIN_DPI);
  const H = Math.round(hIn * MIN_DPI);
  if (inset) {
    const px = (v: number) => Math.round(v * MIN_DPI);
    const boxW = W - px(inset.left) - px(inset.right);
    const boxH = H - px(inset.top) - px(inset.bottom);
    const art = await sharp(input, { failOn: 'none' })
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({ width: boxW, height: boxH, fit: 'inside', kernel: 'lanczos3' })
      .toColourspace('srgb')
      .png()
      .toBuffer({ resolveWithObject: true });
    const { width: aw, height: ah } = art.info;
    const left = px(inset.left) + Math.floor((boxW - aw) / 2);
    const top = px(inset.top) + Math.floor((boxH - ah) / 2);
    const right = W - aw - left;
    const bottom = H - ah - top;
    // fundo: a própria arte espelhada nas bordas e desfocada (continua as cores sem repetir detalhes)
    const bg = await sharp(art.data)
      .extend({ top, bottom, left, right, extendWith: 'mirror' })
      .blur(45)
      .modulate({ brightness: 0.97 })
      .png()
      .toBuffer();
    return sharp(bg)
      .composite([{ input: art.data, left, top }])
      .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      .withMetadata({ density: MIN_DPI })
      .toBuffer();
  }
  const out = await sharp(input, { failOn: 'none' })
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize({ width: W, height: H, fit: 'cover', position: 'attention', kernel: 'lanczos3' })
    .toColourspace('srgb')
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .withMetadata({ density: MIN_DPI })
    .toBuffer();
  return out;
}

export async function thumb(file: string, width = 360): Promise<Buffer> {
  return sharp(file).resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
}

export async function imageInfo(file: string) {
  const m = await sharp(file).metadata();
  return { width: m.width ?? 0, height: m.height ?? 0 };
}

export function ensureDir(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}
