// Smoke test: creates a project with synthetic drawings, exports interior + cover and checks the dimensions.
// Usage: COLORFORGE_DATA=<temp folder> npx tsx scripts/smoke-pdf.ts [drawings]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { createProject, mutateProject, readProject, newId, now } from '../server/store.js';
import { projectDir } from '../server/paths.js';
import { processLineArt, processCover } from '../server/images.js';
import { buildCover, buildInterior } from '../server/pdf.js';
import { coverSize, getTrim, interiorPageSize, PT } from '../server/kdp.js';

const svg = (i: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024">
  <rect width="100%" height="100%" fill="white"/>
  <circle cx="384" cy="420" r="${180 + i * 10}" fill="none" stroke="black" stroke-width="14"/>
  <rect x="200" y="700" width="368" height="200" rx="40" fill="none" stroke="black" stroke-width="14"/>
  <path d="M120 980 Q384 ${820 - i * 20} 648 980" fill="none" stroke="black" stroke-width="12"/>
</svg>`);

async function main() {
  const drawings = Number(process.argv[2] ?? 42);
  const p0 = createProject({ name: `Smoke Test ${Date.now()}`, theme: 'shapes' });
  const trim = getTrim(p0.book.trim);
  for (let i = 0; i < drawings; i++) {
    const png = await sharp(svg(i % 8)).png().toBuffer();
    const out = await processLineArt(png, { maxWIn: trim.w - 1, maxHIn: trim.h - 1, threshold: true });
    const rel = `pages/smoke-${i}.png`;
    fs.writeFileSync(path.join(projectDir(p0.id), rel), out.buffer);
    await mutateProject(p0.id, (p) => {
      p.pages.push({ id: newId('pg_'), prompt: `shape ${i}`, caption: i % 3 ? '' : `Shape ${i + 1}`, status: 'approved', image: rel, versions: [{ file: rel, source: 'upload', at: now() }], widthPx: out.width, heightPx: out.height });
    });
  }
  const coverPng = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#ff8a3d' } }).png().toBuffer();
  fs.writeFileSync(path.join(projectDir(p0.id), 'cover/front.jpg'), await processCover(coverPng, trim.w + 0.125, trim.h + 0.25));
  await mutateProject(p0.id, (p) => {
    p.cover.image = 'cover/front.jpg';
    p.cover.overlayTitle = true;
    p.book.author = 'Test Author';
    p.book.subtitle = 'A smoke test coloring book for kids';
    p.cover.backText = 'Fun shapes to color! '.repeat(20);
  });

  const p = readProject(p0.id);
  const interior = await buildInterior(p);
  const cover = await buildCover(p);

  const iDoc = await PDFDocument.load(fs.readFileSync(path.join(projectDir(p.id), interior.file)));
  const cDoc = await PDFDocument.load(fs.readFileSync(path.join(projectDir(p.id), cover.file)));
  const exp = interiorPageSize(trim, p.book.bleed);
  const pg = iDoc.getPage(0).getSize();
  const cs = coverSize(trim, interior.pageCount, p.book.paper);
  const cp = cDoc.getPage(0).getSize();
  const ok = (a: number, b: number) => Math.abs(a - b) < 0.01;
  console.log('interior:', interior.file, `${iDoc.getPageCount()} pages`, `${(pg.width / PT).toFixed(3)}×${(pg.height / PT).toFixed(3)} in`, ok(pg.width / PT, exp.w) && ok(pg.height / PT, exp.h) ? 'OK' : 'WRONG SIZE');
  console.log('cover:', cover.file, `${(cp.width / PT).toFixed(3)}×${(cp.height / PT).toFixed(3)} in (spine ${cs.spine.toFixed(4)} in)`, ok(cp.width / PT, cs.w) && ok(cp.height / PT, cs.h) ? 'OK' : 'WRONG SIZE');
  console.log('warnings:', [...interior.warnings, ...cover.warnings]);
  console.log('interior size:', (fs.statSync(path.join(projectDir(p.id), interior.file)).size / 1e6).toFixed(2), 'MB');
  console.log('folder:', projectDir(p.id));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
