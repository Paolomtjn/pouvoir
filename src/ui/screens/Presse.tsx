// Revue de presse du matin (G-33) : les unes des journaux et les titres qui parlent de toi.
import { useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { PolPortrait } from '../components';

const MAST: Record<string, { font: string; color: string }> = {
  'Le Monde': { font: 'Georgia, serif', color: '#111' },
  'Le Figaro': { font: 'Georgia, serif', color: '#1f3a6b' },
  'Libération': { font: 'Impact, Arial Black, sans-serif', color: '#d31f26' },
  'Le Parisien': { font: 'Arial Black, sans-serif', color: '#0a5aa8' },
  'Les Échos': { font: 'Georgia, serif', color: '#b3262b' },
};

export default function Presse() {
  const ctx = useMe()!;
  const { s, pol } = ctx;
  const today = s.unes?.[0];
  const aboutMe = s.news.filter((n) => n.title.includes(pol.name)).slice(0, 15);
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Revue de presse</h1>
          <div className="sub">Les unes du {today ? fmtDay(s, today.day, true) : 'jour'}, et tout ce qui se dit sur toi.</div>
        </div>
      </div>
      {today ? (
        <div className="grid g3" style={{ marginBottom: 16 }}>
          {today.items.map((u) => {
            const m = MAST[u.media] ?? { font: 'Georgia, serif', color: '#111' };
            return (
              <div key={u.media} style={{ background: '#f4f1e8', color: '#151515', borderRadius: 8, padding: '14px 16px', minHeight: 170, boxShadow: '0 6px 20px rgba(0,0,0,.35)', border: u.about === pol.id ? '3px solid var(--gold)' : 'none' }}>
                <div style={{ fontFamily: m.font, color: m.color, fontSize: 24, fontWeight: 900, borderBottom: '2px solid #151515', paddingBottom: 4, marginBottom: 10, letterSpacing: '-.01em' }}>{u.media}</div>
                {u.about === pol.id && <div style={{ float: 'right', marginLeft: 8, filter: 'grayscale(.6) contrast(1.1)' }}><PolPortrait s={s} p={pol} size={64} /></div>}
                <div style={{ fontFamily: 'Georgia, serif', fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>{u.title}</div>
                <div style={{ fontSize: 11, color: '#555', marginTop: 10 }}>{fmtDay(s, today.day)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="muted">Les premières unes arrivent demain matin : appuie sur Continuer.</p>
      )}
      {(() => {
        const album = (s.unes ?? []).flatMap((d) => d.items.filter((u) => u.about === pol.id).map((u) => ({ ...u, day: d.day })));
        if (!album.length) return null;
        return (
          <div className="card" style={{ marginBottom: 14 }}>
            <h3>📚 L'album de tes unes ({album.length})</h3>
            <div className="row" style={{ gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
              {album.slice(0, 30).map((u, i) => {
                const m = MAST[u.media] ?? { font: 'Georgia, serif', color: '#111' };
                return <div key={i} style={{ background: '#f4f1e8', color: '#151515', borderRadius: 6, padding: '8px 10px', minWidth: 180, maxWidth: 180 }}><div style={{ fontFamily: m.font, color: m.color, fontWeight: 900, fontSize: 14, borderBottom: '1px solid #151515' }}>{u.media}</div><div style={{ fontFamily: 'Georgia, serif', fontSize: 12, fontWeight: 700, marginTop: 4 }}>{u.title}</div><div style={{ fontSize: 10, color: '#555', marginTop: 4 }}>{fmtDay(s, u.day)}</div></div>;
              })}
            </div>
          </div>
        );
      })()}
      <div className="grid g2">
        <div className="card">
          <h3>Ce qu'on dit de toi</h3>
          {aboutMe.map((n) => (
            <div key={n.id} className="newsitem">
              <span className="tiny dim" style={{ minWidth: 80 }}>{fmtDay(s, n.day)}</span>
              <span className="src">{n.media ?? ''}</span>
              <span className="small" style={{ color: n.tone === 'neg' ? '#fca5a5' : n.tone === 'pos' ? '#bbf7d0' : undefined }}>{n.title}</span>
            </div>
          ))}
          {!aboutMe.length && <p className="muted small">Personne ne parle de toi. Mauvais signe ?</p>}
        </div>
        <div className="card">
          <h3>Les unes des jours précédents</h3>
          {(s.unes ?? []).slice(1, 8).map((d) => (
            <div key={d.day} style={{ marginBottom: 10 }}>
              <div className="tiny gold">{fmtDay(s, d.day, true)}</div>
              {d.items.slice(0, 3).map((u) => <div key={u.media} className="small"><b>{u.media}</b> — {u.title}</div>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
