import { useState, type ReactNode } from 'react';
import { api, fileUrl } from '../api';
import { latest, reviewItems, type ReviewItem } from './review';
import { go } from '../appState';
import { Icon, inch, usd, useAction } from '../components/ui';
import { useProject } from './projectState';
import { KV, sanitizeHtml } from './PublishTabs';
import { locale, t } from '../i18n';

/** IP issues are already shown in the "Rights" section; match them in English or the UI language. */
const IP_ISSUE_PREFIXES = ['Intellectual property', 'Metadata'];
const isIpIssue = (text: string) => IP_ISSUE_PREFIXES.some((k) => text.includes(k) || text.includes(t(k)));

// ------------------------------------------------------------------ tab
export function ReviewTab() {
  const { p, summary: s, patch, reload } = useProject();
  const { run, busy } = useAction();
  const items = reviewItems(p, s);
  const state = (it: ReviewItem) => {
    const r = p.review?.[it.id];
    if (it.blocked) return 'blocked';
    if (!r) return 'todo';
    return r.sig === it.sig ? 'ok' : 'stale';
  };
  const ok = items.filter((it) => state(it) === 'ok').length;

  const mark = (it: ReviewItem, on: boolean) => {
    patch({ review: { [it.id]: on ? { sig: it.sig } : null } });
    if (on) {
      // jump to the next pending item
      const next = items.find((x) => x.id !== it.id && state(x) !== 'ok');
      if (next) setTimeout(() => document.getElementById(`rv-${next.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  };
  const genPdfs = () =>
    run(async () => {
      await api.exportPdf(p.id, 'interior');
      await api.exportPdf(p.id, 'cover');
      reload();
    }, t('PDFs generated for review'));

  return (
    <div className="review">
      <aside className="review-nav card">
        <h3>{t('Review')}</h3>
        <div className="sub">{t('Check each part and mark it. If something changes later, the mark clears itself.')}</div>
        <div className="progress">
          <div style={{ width: `${(ok / items.length) * 100}%` }} />
        </div>
        <div className="hint" style={{ marginBottom: 8 }}>
          {t(ok === items.length ? '{ok}/{total} reviewed · all set to export 🎉' : '{ok}/{total} reviewed', { ok, total: items.length })}
        </div>
        {items.map((it, i) => {
          const st = state(it);
          return (
            <button key={it.id} className={`rv-link ${st}`} onClick={() => document.getElementById(`rv-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <span className="rv-dot">{st === 'ok' ? <Icon name="check" /> : i + 1}</span>
              <span>
                {it.title}
                {st === 'stale' && <small>{t('changed since review')}</small>}
                {st === 'blocked' && <small>{it.blocked}</small>}
              </span>
            </button>
          );
        })}
        <button className="btn sm" style={{ marginTop: 10, width: '100%' }} disabled={busy} onClick={genPdfs}>
          <Icon name="file" /> {busy ? t('Generating PDFs…') : t('Generate PDFs again')}
        </button>
        {ok === items.length && (
          <button className="btn primary sm" style={{ marginTop: 6, width: '100%' }} onClick={() => go(`b/${p.id}/export`)}>
            {t('Go to Export →')}
          </button>
        )}
      </aside>

      <div className="stack">
        {items.map((it, i) => (
          <Section key={it.id} n={i + 1} it={it} st={state(it)} onMark={(on) => mark(it, on)} reviewedAt={p.review?.[it.id]?.at}>
            {it.id === 'title' && <TitleReview />}
            {it.id === 'pages' && <PagesReview />}
            {(it.id === 'interior' || it.id === 'cover') && <PdfReview kind={it.id} blocked={it.blocked} onGenerate={genPdfs} busy={busy} />}
            {it.id === 'listing' && <ListingReview />}
            {it.id === 'kdp' && <KdpReview />}
            {it.id === 'rights' && <RightsReview />}
          </Section>
        ))}
      </div>
    </div>
  );
}

function Section(props: { n: number; it: ReviewItem; st: string; reviewedAt?: string; onMark: (on: boolean) => void; children: ReactNode }) {
  const { n, it, st, reviewedAt, onMark, children } = props;
  return (
    <div id={`rv-${it.id}`} className={`card rv-section ${st}`}>
      <div className="row between" style={{ alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <div>
          <h3>
            {n}. {it.title}
          </h3>
          <div className="sub" style={{ margin: 0 }}>
            {it.hint}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {st === 'ok' ? (
            <button className="btn sm rv-done" onClick={() => onMark(false)} title={t('Click to unmark')}>
              <Icon name="check" /> {t('Reviewed')}
            </button>
          ) : (
            <button className="btn sm primary" disabled={st === 'blocked'} onClick={() => onMark(true)}>
              <Icon name="check" /> {st === 'stale' ? t('Review again') : t('Mark as reviewed')}
            </button>
          )}
          <div className="hint" style={{ marginTop: 4 }}>
            {st === 'ok' && reviewedAt && t('on {date}', { date: new Date(reviewedAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) })}
            {st === 'stale' && <span style={{ color: 'var(--sun)' }}>{t('changed since review')}</span>}
            {st === 'blocked' && <span style={{ color: 'var(--sun)' }}>{it.blocked}</span>}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

const EditLink = ({ tab, label = t('edit') }: { tab: string; label?: string }) => {
  const { p } = useProject();
  return (
    <button className="btn xs ghost" onClick={() => go(`b/${p.id}/${tab}`)}>
      <Icon name="edit" /> {label}
    </button>
  );
};

function TitleReview() {
  const { p } = useProject();
  const b = p.book;
  const ageInTitle = /\bages?\s*\d/i.test(b.title) || /\bfor (kids|toddlers|adults|teens)\b/i.test(b.title);
  const len = (p.listing.title || b.title).length + (p.listing.subtitle || b.subtitle).length;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="rv-title">
        <div className="t">{b.title || <i>{t('untitled')}</i>}</div>
        {b.subtitle && <div className="s">{b.subtitle}</div>}
        <div className="a">by {b.author || <span style={{ color: 'var(--pink)' }}>{t('author not set')}</span>}</div>
      </div>
      <ul className="issues">
        <li className={ageInTitle ? 'error' : 'ok'}>
          <span className="dot" /> {ageInTitle ? t('The title mentions age/audience: move that to the subtitle.') : t('Title has no age/audience.')}
        </li>
        <li className={b.ageRange ? 'ok' : 'warn'}>
          <span className="dot" /> {b.ageRange ? t(p.cover.ageBadge ? 'Cover badge: AGES {range}' : 'Cover badge: AGES {range} (badge turned off in the Cover tab)', { range: b.ageRange }) : t('No age range set.')}
        </li>
        <li className={len > 199 ? 'error' : 'ok'}>
          <span className="dot" /> {t('Title + subtitle: {n}/200 characters', { n: len })}.
        </li>
        <li className={b.title === p.listing.title || !p.listing.title ? 'ok' : 'warn'}>
          <span className="dot" />
          {b.title === p.listing.title || !p.listing.title ? t('Book title matches the listing.') : t('The listing uses a different title: “{title}”. On KDP the title must match the cover.', { title: p.listing.title })}
        </li>
      </ul>
      <div>
        <EditLink tab="book" />
      </div>
    </div>
  );
}

function PagesReview() {
  const { p, set } = useProject();
  const pages = p.pages.filter((x) => x.image);
  const approved = pages.filter((x) => x.status === 'approved').length;
  const toggle = (id: string, on: boolean) => api.bulkPages(p.id, on ? 'approve' : 'unapprove', [id]).then(set);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row between">
        <span className="hint">
          {t('Click a drawing to approve/unapprove · {n}/{total} approved', { n: approved, total: pages.length })}
        </span>
        <span className="row" style={{ gap: 6 }}>
          {approved < pages.length && (
            <button className="btn xs" onClick={() => api.bulkPages(p.id, 'approve', pages.map((x) => x.id)).then(set)}>
              {t('Approve all')}
            </button>
          )}
          <EditLink tab="pages" label={t('redo/edit pages')} />
        </span>
      </div>
      <div className="rv-pages">
        {pages.map((pg) => {
          const n = p.pages.indexOf(pg) + 1;
          const on = pg.status === 'approved';
          return (
            <div key={pg.id} className={`rv-page ${on ? 'on' : ''}`}>
              <button className="img" onClick={() => toggle(pg.id, !on)} title={on ? t('Approved: click to unapprove') : t('Click to approve')}>
                <img src={fileUrl(p.id, pg.image!, 420)} alt="" loading="lazy" />
                <span className="badge">{on ? <Icon name="check" /> : n}</span>
              </button>
              <div className="cap">
                <span>
                  {n}. {pg.caption || <i style={{ color: 'var(--muted)' }}>{t('no caption')}</i>}
                </span>
                <a href={fileUrl(p.id, pg.image!)} target="_blank" rel="noreferrer" title={t('View full size')}>
                  <Icon name="eye" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PdfReview({ kind, blocked, onGenerate, busy }: { kind: 'interior' | 'cover'; blocked?: string; onGenerate: () => void; busy: boolean }) {
  const { p } = useProject();
  const e = latest(p, kind);
  return (
    <div className="stack" style={{ gap: 10 }}>
      {blocked && (
        <div className="row between rv-warn">
          <span>⚠ {blocked}.</span>
          <button className="btn sm primary" disabled={busy} onClick={onGenerate}>
            <Icon name="file" /> {busy ? t('Generating…') : t('Generate PDFs')}
          </button>
        </div>
      )}
      {e && (
        <>
          <iframe className={`rv-pdf ${kind}`} src={`${fileUrl(p.id, e.file)}?v=${encodeURIComponent(e.at)}#view=${kind === 'cover' ? 'Fit' : 'FitH'}`} title={kind} />
          <div className="row between">
            <span className="hint">
              <span className="mono">{e.file.replace('exports/', '')}</span> · {t('{n} pages · generated {date}', { n: e.pageCount ?? '', date: new Date(e.at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) })}
            </span>
            <a className="btn xs" href={fileUrl(p.id, e.file)} target="_blank" rel="noreferrer">
              <Icon name="eye" /> {t('open in new tab')}
            </a>
          </div>
          {e.warnings?.map((w, i) => (
            <div key={i} className="hint" style={{ color: 'var(--sun)' }}>
              ⚠ {w}
            </div>
          ))}
        </>
      )}
      <div>
        <EditLink tab={kind === 'cover' ? 'cover' : 'book'} label={kind === 'cover' ? t('edit cover') : t('interior extra pages')} />
      </div>
    </div>
  );
}

function ListingReview() {
  const { p, summary: s } = useProject();
  const L = p.listing;
  if (!L.description) return <EditLink tab="listing" label={t('create the listing')} />;
  const kw = L.keywords.filter(Boolean);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="rv-title">
        <div className="t">{L.title}</div>
        {L.subtitle && <div className="s">{L.subtitle}</div>}
      </div>
      <div className="md rv-desc" dangerouslySetInnerHTML={{ __html: sanitizeHtml(L.description) }} />
      <div>
        <div className="k-label">{t('Keywords ({n}/7)', { n: kw.length })}</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {kw.map((k) => (
            <span key={k} className="chip">
              {k}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="k-label">{t('Categories ({n}/3)', { n: L.categories.filter(Boolean).length })}</div>
        {L.categories.filter(Boolean).map((c) => (
          <div key={c} className="hint">
            {c}
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 18 }}>
        <span>
          <span className="k-label">{t('Price')}</span> <b>{usd(L.price || 0)}</b>
          {s && <span className="hint"> · {t('royalty {royalty} · suggested {price}', { royalty: usd(s.royalty.amazon), price: usd(s.suggested.price) })}</span>}
        </span>
        <span>
          <span className="k-label">{t('Age (reading age)')}</span> <b>{L.readingAge || p.book.ageRange || '—'}</b>
        </span>
      </div>
      <div>
        <EditLink tab="listing" />
      </div>
    </div>
  );
}

function KdpReview() {
  const { p, summary: s } = useProject();
  if (!s) return null;
  const issues = s.issues.filter((i) => i.level !== 'ok' && !isIpIssue(i.text));
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <table className="md" style={{ width: '100%', fontSize: 12.5 }}>
        <tbody>
          <KV k="Ink and paper" v={`Black & white interior with ${p.book.paper} paper`} />
          <KV k="Trim size" v={`${s.trim.w} x ${s.trim.h} in`} />
          <KV k="Bleed settings" v={p.book.bleed ? 'Bleed (PDF only)' : 'No Bleed'} />
          <KV k="Cover finish" v="Matte" />
          <KV k={t('PDF pages')} v={String(s.pageCount)} />
          <KV k={t('Spine')} v={inch(s.spineIn, 4)} />
          <KV k={t('Cover (PDF)')} v={`${inch(s.cover.w)} × ${inch(s.cover.h, 2)}`} />
        </tbody>
      </table>
      <ul className="issues" style={{ margin: 0 }}>
        {issues.length ? (
          issues.map((i, k) => (
            <li key={k} className={i.level}>
              <span className="dot" /> {i.text}
            </li>
          ))
        ) : (
          <li className="ok">
            <span className="dot" /> {t('No pre-check warnings.')}
          </li>
        )}
      </ul>
    </div>
  );
}

function RightsReview() {
  const { summary: s } = useProject();
  const [open, setOpen] = useState(false);
  const hits = s?.ip ?? [];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <ul className="issues" style={{ margin: 0 }}>
        {hits.length ? (
          hits.map((h, i) => (
            <li key={i} className={h.level}>
              <span className="dot" /> {t('“{term}” in {where} ({kind})', { term: h.term, where: h.where, kind: h.kind })}
            </li>
          ))
        ) : (
          <li className="ok">
            <span className="dot" /> {t('No protected brand/character terms in the texts and prompts.')}
          </li>
        )}
        <li className="warn">
          <span className="dot" /> {t('The scan only reads text: look over the drawings and the cover for known characters, logos or brands.')}
        </li>
        <li className="warn">
          <span className="dot" /> {t('On KDP, declare “AI-generated content: Yes” for the images (text: as applicable).')}
        </li>
      </ul>
      <div>
        <button className="btn xs ghost" onClick={() => setOpen(!open)}>
          {open ? t('hide') : t('what to check?')}
        </button>{' '}
        <a className="btn xs ghost" href="#/docs/08-rules-rights-and-ai">
          {t('rights and AI guide')}
        </a>
      </div>
      {open && (
        <ul className="hint" style={{ margin: 0, paddingLeft: 18 }}>
          <li>{t('No characters resembling Disney, Pixar, Pokémon, Bluey, Peppa, Sanrio, Marvel, etc.')}</li>
          <li>{t('No recognizable logos, product brands, teams or cars.')}</li>
          <li>{t('Title, subtitle and keywords without brands or character names.')}</li>
          <li>{t('No “best seller”, “free”, “Amazon” or promises in the listing.')}</li>
        </ul>
      )}
    </div>
  );
}
