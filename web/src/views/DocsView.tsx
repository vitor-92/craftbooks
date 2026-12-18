import { useEffect, useState } from 'react';
import { api } from '../api';
import { go } from '../appState';
import { t } from '../i18n';

export function DocsView({ slug }: { slug?: string }) {
  const [list, setList] = useState<{ slug: string; title: string }[]>([]);
  const [html, setHtml] = useState('');
  useEffect(() => {
    api.docs().then((l) => {
      setList(l);
      if (!slug && l[0]) go(`docs/${l[0].slug}`);
    });
  }, [slug]);
  useEffect(() => {
    if (!slug) return;
    api.doc(slug).then((d) => setHtml(d.html)).catch((e) => setHtml(`<p>${e.message}</p>`));
    document.querySelector('.main')?.scrollTo(0, 0);
  }, [slug]);
  const idx = list.findIndex((d) => d.slug === slug);
  return (
    <div className="main-inner">
      <div className="docs">
        <nav>
          <div className="section-label">{t('KDP Guide')}</div>
          {list.map((d) => (
            <button key={d.slug} className={d.slug === slug ? 'on' : ''} onClick={() => go(`docs/${d.slug}`)}>
              {d.title}
            </button>
          ))}
        </nav>
        <div>
          <article
            className="md"
            dangerouslySetInnerHTML={{ __html: html }}
            onClick={(e) => {
              // relative links between documents (e.g. 03-kdp-account-and-taxes.md)
              const a = (e.target as HTMLElement).closest('a');
              const href = a?.getAttribute('href');
              if (href && /^[\w-]+\.md(#.*)?$/.test(href)) {
                e.preventDefault();
                go(`docs/${href.replace(/\.md.*$/, '')}`);
              } else if (href && /^https?:/.test(href)) {
                a!.setAttribute('target', '_blank');
                a!.setAttribute('rel', 'noreferrer');
              }
            }}
          />
          <div className="row between" style={{ maxWidth: 820, marginTop: 30 }}>
            {idx > 0 ? (
              <button className="btn" onClick={() => go(`docs/${list[idx - 1].slug}`)}>
                ← {list[idx - 1].title}
              </button>
            ) : (
              <span />
            )}
            {idx >= 0 && idx < list.length - 1 && (
              <button className="btn primary" onClick={() => go(`docs/${list[idx + 1].slug}`)}>
                {list[idx + 1].title} →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
