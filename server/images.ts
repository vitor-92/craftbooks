import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MIN_DPI } from './kdp.js';
import { t } from './i18n.js';

export async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(t('download failed ({status}) {url}', { status: res.status, url: url.slice(0, 120) }));
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error(t('downloaded file is empty/too small'));
  return buf;
}

/**
 * Line art for print: grayscale, white background, stretched levels (clean white / solid black),
 * upscaled to the live area at 300 DPI. With `threshold`, it becomes pure black and white (visually 1-bit).
 */
export async function processLineArt(input: Buffer, opts: { maxWIn: number; maxHIn: number; threshold: boolean }) {
  const targetW = Math.round(opts.maxWIn * MIN_DPI);
  const targetH = Math.round(opts.maxHIn * MIN_DPI);
  let img = sharp(input, { failOn: 'none' })
    .rotate()
    .flatten({ background: '#ffffff' })
    .grayscale()
    .resize({ width: targetW, height: targetH, fit: 'inside', kernel: 'lanczos3', withoutEnlargement: false })
    .linear(1.25, -20) // contrast: light grays → white, lines → darker
    .normalise({ lower: 2, upper: 98 });
  if (opts.threshold) img = img.threshold(170);
  const out = await img.png({ compressionLevel: 9 }).withMetadata({ density: MIN_DPI }).toBuffer();
  const meta = await sharp(out).metadata();
  return { buffer: out, width: meta.width ?? 0, height: meta.height ?? 0 };
}

/** Margins (in) that the whole art must respect inside the cover panel. */
export interface CoverInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Front cover art (full color, 300 DPI, panel including bleed).
 * Without `inset`: fills the panel (crops the excess), for art uploaded by the user.
 * With `inset`: the whole art (title, characters) fits inside the KDP safe area and the strip left
 * up to the bleed is filled with a mirrored, blurred extension of the art itself.
 * That way nothing important is lost at trimming, even if the AI puts the title against the edge.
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
    // background: the art itself mirrored at the edges and blurred (continues the colors without repeating details)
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
