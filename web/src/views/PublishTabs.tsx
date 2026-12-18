import { useEffect, useState } from 'react';
import { api, fileUrl } from '../api';
import { go } from '../appState';
import { FilePick, Icon, TextField, useAction, useToast, usd, inch } from '../components/ui';
import { IpBanner, SummaryCard } from './ProjectView';
import { reviewProgress } from './review';
import { useProject } from './projectState';
import { locale, t } from '../i18n';

/** IP hits that belong to the listing (server `where` labels, in English or the UI language). */
const LISTING_WHERE = ['listing', 'keywords', 'description', 'book title'];
const isListingWhere = (w: string) => LISTING_WHERE.some((k) => w.includes(k) || w.includes(t(k)));

// ------------------------------------------------------------------ Cover
export function CoverTab() {
  const { p, set, patch, summary, startJob, jobs } = useProject();
  const { run } = useAction();
  const [full, setFull] = useState('');
  const c = p.cover;
  const [thenGenerate, setThenGenerate] = useState(!c.image);
  const filling = jobs.some((j) => j.kind === 'cover-auto' && (j.status === 'running' || j.status === 'queued'));
  const lastFill = jobs.find((j) => j.kind === 'cover-auto' && j.status === 'done')?.result as { notes?: string } | undefined;
  const ready = p.pages.filter((x) => x.image && (x.status === 'approved' || x.status === 'done')).length;
  const generating = c.status === 'queued' || c.status === 'generating' || jobs.some((j) => j.kind === 'generate-cover' && j.status === 'running');
  useEffect(() => void api.coverPrompt(p.id).then((r) => setFull(r.prompt)), [p.id, c.prompt, c.overlayTitle, c.ageBadge, p.book.ageRange, p.book.title, p.book.subtitle]);

  const H = 320;
  const s = summary;
  const nDrawings = p.pages.filter((x) => x.image && (x.status === 'approved' || x.status === 'done')).length || p.pages.length;
  const scale = s ? H / s.cover.h : 1;
  const trimW = s?.trim.w ?? 8.5;
  const back = (trimW + 0.125) * scale;
  const spine = (s?.spineIn ?? 0.1) * scale;
  const samples = p.pages.filter((x) => x.image && (x.status === 'approved' || x.status === 'done')).slice(0, 3);

  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.25fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="cover-wrap">
          <div className="cover-prev" style={{ height: H }}>
            <div className="back" style={{ width: back, background: c.backColor, color: c.textColor }}>
              <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                {samples.map((x) => (
                  <img key={x.id} src={fileUrl(p.id, x.image!, 160)} style={{ width: `${100 / 3}%`, background: '#fff', border: `1px solid ${c.textColor}` }} alt="" />
                ))}
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{c.backText || stripHtml(p.listing.description) || t('Back cover text…')}</div>
              <div className="barcode" style={{ width: 2 * scale, height: 1.2 * scale }}>
                {t('barcode (KDP)')}
              </div>
            </div>
            <div className="spine" style={{ width: Math.max(spine, 2), background: c.backColor }} title={t('Spine {w}"', { w: s?.spineIn.toFixed(3) ?? '' })} />
            <div className="front" style={{ width: back }}>
              {c.image ? <img src={fileUrl(p.id, c.image, 900)} alt="" /> : <div className="empty-front">{t('cover without art')}</div>}
              {(c.overlayTitle || !c.image) && <div className="title-ovl">{p.book.title}</div>}
              {c.ageBadge && p.book.ageRange && (
                <div className="age-badge" style={{ background: c.badgeColor, width: 1.24 * scale, height: 1.24 * scale, right: 0.4 * scale, top: (0.4 + 0.125) * scale }}>
                  <small>AGES</small>
                  <b>{p.book.ageRange}</b>
                </div>
              )}
              {c.countBadge !== false && nDrawings > 0 && (
                <div className="count-badge" style={{ background: c.countBadgeColor || '#FFB020', width: 1.56 * scale, height: 1.56 * scale, right: 0.4 * scale, bottom: (0.4 + 0.125) * scale }}>
                  <b>{nDrawings}</b>
                  <small>COLORING</small>
                  <small>PAGES</small>
                </div>
              )}
            </div>
          </div>
          <div className="hint" style={{ marginTop: 10 }}>
            {t('Back cover · spine {spine} · front — final PDF {size} with 0.125" bleed', { spine: s ? inch(s.spineIn) : '', size: s ? `${inch(s.cover.w)} × ${inch(s.cover.h, 2)}` : '' })}
          </div>
        </div>
        {(() => {
          const cur = c.versions.find((v) => v.file === c.image);
          return cur && cur.raw && !cur.safe ? (
            <div className="card row between" style={{ borderColor: 'var(--sun)', gap: 12 }}>
              <div>
                <b style={{ color: 'var(--sun)' }}>⚠ {t('This art runs edge to edge')}</b>
                <div className="hint">{t('The title or characters may be cut off when KDP trims the book. Fit it to the safe area (the border becomes a blurred extension of the art).')}</div>
              </div>
              <button className="btn primary sm" style={{ flexShrink: 0 }} onClick={() => run(() => api.coverRefit(p.id).then(set), t('Cover fitted to the safe area'))}>
                {t('Fit to safe area')}
              </button>
            </div>
          ) : null;
        })()}
        {c.versions.length > 0 && (
          <div className="card">
            <h3>{t('Art versions')}</h3>
            <div className="thumbs" style={{ marginTop: 10 }}>
              {c.versions.map((v) => (
                <button key={v.file} className={v.file === c.image ? 'on' : ''} onClick={() => api.coverVersion(p.id, v.file).then(set)}>
                  <img src={fileUrl(p.id, v.file, 200)} alt="" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="stack">
        <div className="card stack autofill">
          <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
            <div>
              <h3>{t('Fill everything with AI')}</h3>
              <div className="sub" style={{ margin: 0 }}>
                {t('Claude looks at {what}{art} and the book info, and fills in the cover prompt, the back cover text and the colors (background, text and badge).', {
                  what: ready ? t('{n} of the {total} finished drawings', { n: Math.min(ready, 6), total: ready }) : t('the theme (no finished drawings yet)'),
                  art: c.image ? t(', the current art') : '',
                })}
              </div>
            </div>
            <button className="btn magic" style={{ flexShrink: 0 }} disabled={filling || generating} onClick={() => startJob('cover-auto', { thenGenerate }, thenGenerate ? t('Claude filling in the cover; then Codex generates the art…') : t('Claude filling in the cover…'))}>
              <Icon name="sparkle" /> {filling ? t('Filling…') : t('Fill cover')}
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={thenGenerate} onChange={(e) => setThenGenerate(e.target.checked)} />
            <span>{c.image ? t('Generate the cover art right after (creates a new version)') : t('Generate the cover art right after')}</span>
          </label>
          {lastFill?.notes && <div className="hint" style={{ color: 'var(--teal)' }}>💡 {lastFill.notes}</div>}
        </div>
        <div className="card stack">
          <div>
            <h3>{t('Cover art (color)')}</h3>
            <div className="sub">{t('The cover is what sells: big characters, strong colors, readable as a thumbnail.')}</div>
          </div>
          <TextField label={t('Cover prompt')} multiline rows={4} value={c.prompt} onSave={(v) => patch({ cover: { prompt: v } })} placeholder={t('e.g.: {example}', { example: 'a cheerful group of baby dinosaurs playing in a colorful jungle, crayons scattered around' })} />
          <label className="check">
            <input type="checkbox" checked={!c.overlayTitle} onChange={(e) => patch({ cover: { overlayTitle: !e.target.checked } })} />
            <span>
              {t('The AI writes the title on the art')}
              <div className="hint">{t('Models like GPT Image write text well. Uncheck to have the app overlay the title on a white band.')}</div>
            </span>
          </label>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <label className="check" style={{ flex: 1 }}>
              <input type="checkbox" checked={!!c.ageBadge} onChange={(e) => patch({ cover: { ageBadge: e.target.checked } })} />
              <span>
                {t('Age badge in the cover corner')} {p.book.ageRange ? `(“AGES ${p.book.ageRange}”)` : ''}
                <div className="hint">{p.book.ageRange ? t('The age range stays out of the title. Edit the range in the Book tab.') : t('Set the age range in the Book tab to show the badge.')}</div>
              </span>
            </label>
            {c.ageBadge && <input type="color" className="input" title={t('Badge color')} style={{ width: 46, height: 34, padding: 3 }} value={c.badgeColor || '#FF5C8A'} onChange={(e) => patch({ cover: { badgeColor: e.target.value } })} />}
          </div>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <label className="check" style={{ flex: 1 }}>
              <input type="checkbox" checked={c.countBadge !== false} onChange={(e) => patch({ cover: { countBadge: e.target.checked } })} />
              <span>
                {t('Drawing-count badge in the bottom-right corner (“{n} COLORING PAGES”)', { n: nDrawings })}
                <div className="hint">{t('The number follows the book on its own: if pages are added or removed, the badge and the texts (subtitle, back cover, listing) update.')}</div>
              </span>
            </label>
            {c.countBadge !== false && <input type="color" className="input" title={t('Badge color')} style={{ width: 46, height: 34, padding: 3 }} value={c.countBadgeColor || '#FFB020'} onChange={(e) => patch({ cover: { countBadgeColor: e.target.value } })} />}
          </div>
          {full && <div className="mono" style={{ background: 'var(--rail)', padding: 10, borderRadius: 8, color: 'var(--text-2)', fontSize: 11 }}>{full}</div>}
          <div className="row">
            <button className="btn primary" disabled={generating} onClick={() => startJob('generate-cover', {}, t('Cover queued'))}>
              <Icon name="sparkle" /> {generating ? t('Generating cover…') : c.image ? t('Generate another version') : t('Generate cover')}
            </button>
            <FilePick className="btn" accept="image/*" onFiles={([f]) => run(() => api.uploadCover(p.id, f).then(set), t('Cover uploaded'))}>
              <Icon name="upload" /> {t('Upload art')}
            </FilePick>
          </div>
          {c.error && <div className="perr">{c.error}</div>}
        </div>
        <div className="card stack">
          <div>
            <h3>{t('Back cover and spine')}</h3>
            <div className="sub">{t('The app builds the back cover with 3 sample pages + text, leaving the barcode area clear.')}</div>
          </div>
          <div className="grid2">
            <div className="field">
              <label>{t('Background color')}</label>
              <input type="color" className="input" style={{ height: 38, padding: 3 }} value={c.backColor} onChange={(e) => patch({ cover: { backColor: e.target.value } })} />
            </div>
            <div className="field">
              <label>{t('Text color')}</label>
              <input type="color" className="input" style={{ height: 38, padding: 3 }} value={c.textColor} onChange={(e) => patch({ cover: { textColor: e.target.value } })} />
            </div>
          </div>
          <TextField label={t('Back cover text (English)')} multiline rows={5} value={c.backText} onSave={(v) => patch({ cover: { backText: v } })} placeholder={t('Empty = uses the listing description.')} />
          {s && s.pageCount < 80 && <div className="hint">{t('Spine without text: KDP only allows spine text with 80+ pages (currently {n}).', { n: s.pageCount })}</div>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Listing
export function ListingTab() {
  const { p, patch, summary, startJob, jobs } = useProject();
  const toast = useToast();
  const L = p.listing;
  const running = jobs.some((j) => j.kind === 'listing' && (j.status === 'running' || j.status === 'queued'));
  const setL = (listing: any) => patch({ listing });
  const kw = [...L.keywords, ...Array(7).fill('')].slice(0, 7);
  const cats = [...L.categories, ...Array(3).fill('')].slice(0, 3);
  const titleLen = (L.title + L.subtitle).length;

  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <IpBanner filter={isListingWhere} />
        <div className="card stack">
          <div className="row between">
            <div>
              <h3>{t('Amazon listing (amazon.com)')}</h3>
              <div className="sub" style={{ margin: 0 }}>{t('All in English. Use “copy” to paste straight into the KDP fields.')}</div>
            </div>
            <button className="btn magic" disabled={running} onClick={() => startJob('listing', {}, t('Claude writing the listing…'))}>
              <Icon name="sparkle" /> {running ? t('Writing…') : L.description ? t('Rewrite with Claude') : t('Create with Claude')}
            </button>
          </div>
          <TextField label={t('Title')} copy value={L.title} onSave={(v) => setL({ title: v })} />
          <TextField label={t('Subtitle')} copy value={L.subtitle} onSave={(v) => setL({ subtitle: v })} hint={<span className={titleLen > 199 ? 'perr' : ''}>{t('Title + subtitle: {n}/200 characters', { n: titleLen })}</span>} />
          <div className="row">
            <button
              className="btn xs"
              onClick={() => {
                patch({ book: { title: L.title, subtitle: L.subtitle } });
                toast(t('Title/subtitle applied to the book (cover and title page)'));
              }}
            >
              {t('use this title in the book')}
            </button>
          </div>
          <TextField label={t('Description (simple HTML)')} copy multiline rows={10} max={4000} value={L.description} onSave={(v) => setL({ description: v })} />
          {L.description && (
            <details>
              <summary className="hint" style={{ cursor: 'pointer' }}>{t('preview description')}</summary>
              <div className="md" style={{ fontSize: 13, background: 'var(--surface)', padding: 12, borderRadius: 8, marginTop: 8 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(L.description) }} />
            </details>
          )}
        </div>
        <div className="card stack">
          <div className="row between">
            <h3>{t('7 keywords')}</h3>
            <button
              className="btn xs ghost"
              onClick={() => {
                navigator.clipboard.writeText(kw.filter(Boolean).join('\n'));
                toast(t('Keywords copied'));
              }}
            >
              <Icon name="copy" /> {t('copy all')}
            </button>
          </div>
          <div className="grid2">
            {kw.map((k, i) => (
              <TextField key={i} max={50} value={k} onSave={(v) => setL({ keywords: kw.map((x, j) => (j === i ? v : x)) })} placeholder={t('keyword {n}', { n: i + 1 })} />
            ))}
          </div>
          <h3 style={{ marginTop: 8 }}>{t('Categories (up to 3)')}</h3>
          {cats.map((c, i) => (
            <TextField key={i} copy value={c} onSave={(v) => setL({ categories: cats.map((x, j) => (j === i ? v : x)) })} placeholder="Books › Children's Books › Activities, Crafts & Games › Coloring Books" />
          ))}
        </div>
      </div>
      <div className="stack">
        <div className="card stack">
          <h3>{t('Price & age')}</h3>
          <div className="grid2">
            <div className="field">
              <label>{t('List price (US$)')}</label>
              <input className="input" type="number" step={0.01} min={0} defaultValue={L.price} key={L.price} onBlur={(e) => setL({ price: Number(e.target.value) })} />
            </div>
            <TextField label={t('Age range')} value={L.readingAge} onSave={(v) => setL({ readingAge: v })} placeholder="4 - 8 years" />
          </div>
          {summary && (
            <div className="hint">
              {t('Printing {cost} · royalty 60% ≈', { cost: usd(summary.royalty.cost) })} <b style={{ color: summary.royalty.amazon > 0 ? 'var(--leaf)' : 'var(--pink)' }}>{usd(summary.royalty.amazon)}</b> {t('per sale · minimum {min}', { min: usd(summary.royalty.minPrice) })}
            </div>
          )}
        </div>
        {L.notes && (
          <div className="card">
            <h3>{t('Notes from Claude')}</h3>
            <div className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{L.notes}</div>
          </div>
        )}
        {summary && <SummaryCard s={summary} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Export
// The language is fixed for the page's lifetime, so t() at module level is fine.
const CHECKLIST: { id: string; text: string; doc?: string }[] = [
  { id: 'kdp-details', text: t('KDP › Details: language English, title/subtitle, author, description, keywords, categories'), doc: '05-publishing-on-kdp' },
  { id: 'kdp-ai', text: t('KDP › Declared AI-generated content (images: yes)'), doc: '05-publishing-on-kdp' },
  { id: 'kdp-isbn', text: t('KDP › Content: free KDP ISBN assigned') },
  { id: 'kdp-print', text: t('KDP › Black ink, white paper, correct trim, no bleed if exported without it, matte cover') },
  { id: 'kdp-upload', text: t('Uploaded the interior PDF and the cover PDF; the Previewer showed no errors') },
  { id: 'kdp-price', text: t('KDP › Price set (amazon.com) and territories: all (you can sell only in the US without restricting)'), doc: '07-pricing-and-royalties' },
  { id: 'proof', text: t('Ordered a proof copy before promoting') },
  { id: 'published', text: t('Published! (approval takes up to 72h)') },
];

export function ExportTab() {
  const { p, set, summary, reload } = useProject();
  const { run, busy } = useAction();
  const s = summary;
  const rv = reviewProgress(p, s);
  const exp = async (kind: 'interior' | 'cover') => {
    const r = await run(() => api.exportPdf(p.id, kind), kind === 'interior' ? t('Interior PDF generated') : t('Cover PDF generated'));
    if (r) {
      reload();
      window.open(fileUrl(p.id, r.file), '_blank');
    }
  };
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="card">
          <h3>{t('KDP pre-check')}</h3>
          <div className="sub">{t('Fix the red items before uploading.')}</div>
          <ul className="issues">
            <li className={rv.done ? 'ok' : 'warn'}>
              <span className="dot" />
              <span>
                {t('Review: {ok}/{total} items reviewed.', { ok: rv.ok, total: rv.total })}{' '}
                {!rv.done && (
                  <a href={`#/b/${p.id}/review`} onClick={(e) => (e.preventDefault(), go(`b/${p.id}/review`))}>
                    {t('Open review →')}
                  </a>
                )}
              </span>
            </li>
            {s?.issues.map((i, k) => (
              <li key={k} className={i.level}>
                <span className="dot" />
                {i.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="card stack">
          <div>
            <h3>{t('Generate files')}</h3>
            <div className="sub">{t('Only approved or finished pages go in, in the order of the Pages tab.')}</div>
          </div>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => exp('interior')}>
              <Icon name="file" /> {t('Interior PDF')}
            </button>
            <button className="btn primary" disabled={busy} onClick={() => exp('cover')}>
              <Icon name="file" /> {t('Cover PDF')}
            </button>
          </div>
          {p.exports.length > 0 && (
            <ul className="issues">
              {p.exports.map((e) => (
                <li key={e.file} className="ok">
                  <span className="dot" />
                  <div style={{ flex: 1 }}>
                    <div className="row between">
                      <span>
                        <b>{e.kind === 'interior' ? t('Interior') : t('Cover')}</b> · <span className="mono">{e.file.replace('exports/', '')}</span>
                      </span>
                      <span className="row" style={{ gap: 4 }}>
                        <a className="btn xs" href={fileUrl(p.id, e.file)} target="_blank" rel="noreferrer">
                          <Icon name="eye" />
                        </a>
                        <a className="btn xs" href={`${fileUrl(p.id, e.file)}?download=1`}>
                          <Icon name="download" />
                        </a>
                      </span>
                    </div>
                    <div className="hint">
                      {new Date(e.at).toLocaleString(locale())} · {t('{n} pages', { n: e.pageCount ?? '' })}
                    </div>
                    {e.warnings?.map((w, i) => (
                      <div key={i} className="hint" style={{ color: 'var(--sun)' }}>
                        ⚠ {w}
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3>{t('Publishing checklist')}</h3>
          <div className="sub">
            {t('Full step-by-step in the')} <a href="#/docs/05-publishing-on-kdp">{t('guide')}</a>.
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <label className="check" onClick={(e) => (e.preventDefault(), go(`b/${p.id}/review`))} style={{ cursor: 'pointer' }}>
              <input type="checkbox" readOnly checked={rv.done} />
              <span>
                {t('Review complete in the app ({ok}/{total})', { ok: rv.ok, total: rv.total })}{' '}
                <a href={`#/b/${p.id}/review`}>{rv.done ? t('(view)') : t('(review)')}</a>
              </span>
            </label>
            {CHECKLIST.map((c) => (
              <label key={c.id} className="check">
                <input type="checkbox" checked={!!p.checklist[c.id]} onChange={(e) => api.patchProject(p.id, { checklist: { [c.id]: e.target.checked } }).then(set)} />
                <span>
                  {c.text}
                  {c.doc && (
                    <>
                      {' '}
                      <a href={`#/docs/${c.doc}`} onClick={(e) => (e.preventDefault(), go(`docs/${c.doc}`))}>
                        {t('(how?)')}
                      </a>
                    </>
                  )}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="stack">
        {s && (
          <div className="card">
            <h3>{t('What to select on KDP')}</h3>
            <div className="sub">{t('On the “Paperback Content” screen.')}</div>
            <table className="md" style={{ width: '100%', fontSize: 12.5 }}>
              <tbody>
                <KV k="Ink and paper" v={`Black & white interior with ${p.book.paper} paper`} />
                <KV k="Trim size" v={`${s.trim.w} x ${s.trim.h} in`} />
                <KV k="Bleed settings" v={p.book.bleed ? 'Bleed (PDF only)' : 'No Bleed'} />
                <KV k="Paperback cover finish" v={t('Matte (recommended for coloring)')} />
                <KV k={t('PDF pages')} v={String(s.pageCount)} />
                <KV k={t('Spine')} v={inch(s.spineIn, 4)} />
                <KV k="AI-generated content" v={t('Yes — images (see guide)')} />
              </tbody>
            </table>
          </div>
        )}
        {s && <SummaryCard s={s} />}
      </div>
    </div>
  );
}

export function KV({ k, v }: { k: string; v: string }) {
  return (
    <tr>
      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{k}</td>
      <td style={{ color: 'var(--text)', fontWeight: 700 }}>{v}</td>
    </tr>
  );
}

export function stripHtml(s: string) {
  return (s || '').replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
}
/** Only the tags KDP accepts. */
export function sanitizeHtml(html: string) {
  return html.replace(/<(?!\/?(b|i|u|br|p|ul|ol|li|h4|h5|h6)\b)[^>]*>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
}
