import { jingle } from '../sound';
// La mémoire de la partie : encyclopédie (2K-01), journal de bord (T-04), courbes qui se souviennent (T-05, 2A-48),
// succès (W-13), statistiques de carrière (2K-06), musée des petites phrases (2A-42, 2K-07), album des unes (2K-04),
// manuel d'histoire (2K-09) et livre de ta vie à exporter (2K-02).
import { useState } from 'react';
import { useMe } from '../../store';
import { isHeadOfState } from '../../engine/core';
import { ideoLabel } from '../../engine/ideology';
import { encyclopedia, ACHIEVEMENTS } from '../../engine/vie';
import { fmtDay } from '../../engine/core';
import { PolPortrait, Tabs } from '../components';

type T = 'wiki' | 'journal' | 'carnet' | 'courbes' | 'succes' | 'phrases' | 'musee' | 'stats';
/** Qui tu es : ta fonction, ton parti, ta famille politique. */
function Who() {
  const { s, pl, pol, country, party } = useMe()!;
  return (
    <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
      <span className="chip gold">{isHeadOfState(s, pl) ? country.leaderTitle : pol.role}</span>
      {party && <span className="chip"><span className="dot" style={{ background: party.color }} />{party.name}</span>}
      <span className="chip">{ideoLabel(pol.ideo)}</span>
    </div>
  );
}

export default function Histoire() {
  const [tab, setTab] = useState<T>('wiki');
  return (
    <div className="fadein">
      <div className="page-title"><div><h1>Ton histoire</h1><div className="sub">Tout ce que tu as vécu dans cette partie.</div><Who /></div><BookButton /></div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'wiki', label: 'Encyclopédie' }, { id: 'journal', label: 'Journal de bord' }, { id: 'carnet', label: 'Carnet intime' }, { id: 'courbes', label: 'Courbes' }, { id: 'succes', label: 'Succès' }, { id: 'phrases', label: 'Petites phrases' }, { id: 'musee', label: 'Musée' }, { id: 'stats', label: 'Statistiques' }]} />
      <Documentary />
      {tab === 'wiki' && <Wiki />}
      {tab === 'journal' && <Journal />}
      {tab === 'courbes' && <Courbes />}
      {tab === 'succes' && <Succes />}
      {tab === 'phrases' && <Phrases />}
      {tab === 'stats' && <Stats />}
      {tab === 'carnet' && <Carnet />}
      {tab === 'musee' && <Musee />}
    </div>
  );
}

function Wiki() {
  const { s, pl, pol } = useMe()!;
  const e = encyclopedia(s, pl);
  return (
    <div className="card" style={{ maxWidth: 820, fontFamily: 'Georgia, serif' }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontFamily: 'Georgia, serif', borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>{e.title}</h1>
          <p className="tiny muted">Un article de l'encyclopédie libre de Pouvoir, écrit automatiquement par le jeu.</p>
          <p style={{ marginTop: 10 }}>{e.intro}</p>
        </div>
        <div style={{ border: '1px solid var(--line)', padding: 8, borderRadius: 6, width: 170 }} className="center">
          <PolPortrait s={s} p={pol} size={120} />
          <p className="tiny" style={{ marginTop: 6 }}>{pol.name}</p>
          <p className="tiny muted">{pol.role}</p>
        </div>
      </div>
      {e.sections.map((sec) => (
        <div key={sec.t} style={{ marginTop: 14 }}>
          <h3 style={{ fontFamily: 'Georgia, serif', borderBottom: '1px solid var(--line)', paddingBottom: 4 }}>{sec.t}</h3>
          {sec.lines.map((l, i) => <p key={i} className="small" style={{ marginTop: 4 }}>{l}</p>)}
        </div>
      ))}
      <div style={{ marginTop: 14 }}>
        <h3 style={{ fontFamily: 'Georgia, serif', borderBottom: '1px solid var(--line)', paddingBottom: 4 }}>Tel qu'on l'apprendra en 2060</h3>
        <p className="small" style={{ fontStyle: 'italic', marginTop: 4 }}>{e.history}</p>
      </div>
    </div>
  );
}

function Journal() {
  const { s, pl, country } = useMe()!;
  const items = [
    ...pl.log.map((l) => ({ day: l.day, t: l.text, k: '📝' })),
    ...s.elections.filter((e) => e.countryId === country.id).map((e) => ({ day: e.day, t: `${e.title} : ${e.results.slice(0, 2).map((r) => `${r.name} ${r.pct.toFixed(1)} %`).join(', ')}`, k: '🗳️' })),
    ...(pl.secrets ?? []).filter((k) => k.stage !== 'cache').map((k) => ({ day: k.day, t: `Affaire : ${k.label}`, k: '⚖️' })),
    ...(s.govs[country.id]?.laws ?? []).filter((l) => l.status === 'adoptee' && l.day > 0).map((l) => ({ day: l.day, t: `Loi adoptée : ${l.id.replace(/_/g, ' ')}${l.via493 ? ' (49.3)' : ''}`, k: '📜' })),
  ].sort((a, b) => b.day - a.day);
  return (
    <div className="card" style={{ maxWidth: 820 }}>
      {!items.length && <p className="muted">Ta carrière commence à peine.</p>}
      {items.slice(0, 150).map((x, i) => <div key={i} className="li small"><span style={{ width: 22 }}>{x.k}</span><span className="muted" style={{ width: 110 }}>{fmtDay(s, x.day)}</span><span>{x.t}</span></div>)}
    </div>
  );
}

const SERIES = [
  { k: 'noto', name: 'Notoriété', color: '#60a5fa' },
  { k: 'symp', name: 'Bonne opinion', color: '#22c55e' },
  { k: 'cred', name: 'Crédibilité', color: '#f59e0b' },
  { k: 'poll', name: 'Sondage', color: '#f0d27a' },
  { k: 'approval', name: 'Popularité', color: '#e879f9' },
] as const;
function Courbes() {
  const { s, pl, country } = useMe()!;
  const h = pl.hist ?? [];
  const [on, setOn] = useState<string[]>(['noto', 'symp', 'cred', 'poll', 'approval']);
  const [sel, setSel] = useState<number | null>(null);
  if (h.length < 2) return <p className="muted">Les courbes se dessinent semaine après semaine. Reviens dans quelques semaines de jeu.</p>;
  const W = 780;
  const H = 300;
  const pad = { l: 34, r: 12, t: 12, b: 24 };
  const d0 = h[0].day;
  const d1 = h[h.length - 1].day;
  const x = (d: number) => pad.l + ((d - d0) / Math.max(1, d1 - d0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v + 100) / 200) * (H - pad.t - pad.b);
  const events = sel === null ? [] : [
    ...pl.log.filter((l) => Math.abs(l.day - sel) <= 3).map((l) => `${fmtDay(s, l.day)} · ${l.text}`),
    ...s.news.filter((n) => n.countryId === country.id && Math.abs(n.day - sel) <= 2).slice(0, 6).map((n) => `${fmtDay(s, n.day)} · ${n.title}`),
  ];
  return (
    <div className="card">
      <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
        {SERIES.filter((sr) => h.some((p) => (p as any)[sr.k] !== undefined)).map((sr) => (
          <button key={sr.k} className={'btn sm ' + (on.includes(sr.k) ? 'primary' : '')} onClick={() => setOn(on.includes(sr.k) ? on.filter((k) => k !== sr.k) : [...on, sr.k])}><span className="dot" style={{ background: sr.color }} />{sr.name}</button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
        {[-100, -50, 0, 50, 100].map((v) => <g key={v}><line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#1e293b" /><text x={4} y={y(v) + 4} fontSize={10} fill="#64748b">{v}</text></g>)}
        {SERIES.filter((sr) => on.includes(sr.k)).map((sr) => {
          const pts = h.filter((p) => (p as any)[sr.k] !== undefined).map((p) => `${x(p.day)},${y((p as any)[sr.k])}`).join(' ');
          return <polyline key={sr.k} points={pts} fill="none" stroke={sr.color} strokeWidth={2} />;
        })}
        {h.map((p) => <rect key={p.day} x={x(p.day) - 5} y={pad.t} width={10} height={H - pad.t - pad.b} fill={sel === p.day ? 'rgba(212,175,55,.18)' : 'transparent'} onClick={() => setSel(p.day)} style={{ cursor: 'pointer' }} />)}
        <text x={pad.l} y={H - 6} fontSize={10} fill="#64748b">{fmtDay(s, d0)}</text>
        <text x={W - pad.r} y={H - 6} fontSize={10} fill="#64748b" textAnchor="end">{fmtDay(s, d1)}</text>
      </svg>
      <p className="tiny muted">Touche un moment de la courbe pour voir ce qui s'est passé ce jour-là.</p>
      {sel !== null && <div style={{ marginTop: 8 }}>{events.length ? events.map((e, i) => <p key={i} className="small">• {e}</p>) : <p className="small muted">Rien de marquant autour du {fmtDay(s, sel)}.</p>}</div>}
    </div>
  );
}

function Succes() {
  const { s, pl } = useMe()!;
  return (
    <div className="grid g3">
      {ACHIEVEMENTS.map((a) => {
        const d = pl.achievements?.[a.id];
        return (
          <div key={a.id} className={'card' + (d !== undefined ? ' hl' : '')} style={{ opacity: d !== undefined ? 1 : 0.55 }}>
            <div className="row"><span style={{ fontSize: 22 }}>{d !== undefined ? '🏆' : '🔒'}</span><b>{a.name}</b></div>
            <p className="small muted" style={{ marginTop: 4 }}>{a.desc}</p>
            {d !== undefined && <p className="tiny gold">Débloqué le {fmtDay(s, d)}</p>}
          </div>
        );
      })}
    </div>
  );
}

function Phrases() {
  const { s, pl } = useMe()!;
  const all = [...(pl.quotes ?? []).map((q) => ({ ...q, mine: true })), ...(s.quotesAll ?? []).map((q) => ({ ...q, mine: false }))].sort((a, b) => b.day - a.day);
  return (
    <div className="card" style={{ maxWidth: 760 }}>
      {!all.length && <p className="muted">Le musée est vide pour l'instant. Une phrase forte en interview peut y entrer.</p>}
      {all.slice(0, 80).map((q, i) => <div key={i} className="li"><span style={{ fontSize: 18 }}>{q.mine ? '⭐' : '💬'}</span><div><p>« {q.text} »</p><p className="tiny muted">{q.by} · {fmtDay(s, q.day)}</p></div></div>)}
    </div>
  );
}

const STAT_NAMES: Record<string, string> = { elections: 'Élections disputées', victoires: 'Élections gagnées', lois: 'Lois votées', censures: 'Motions de censure subies', debats: 'Débats', debatsGagnes: 'Débats gagnés', congres: 'Congrès', commissions: 'Commissions d\'enquête', scoops: 'Scoops', mandatLocal: 'Mandats locaux gagnés' };
function Stats() {
  const { s, pl, pol } = useMe()!;
  const st = pl.stats2 ?? {};
  const scandales = (pl.secrets ?? []).filter((k) => k.stage !== 'cache').length + pol.skeletons.filter((k) => k.exposed).length;
  return (
    <div className="card" style={{ maxWidth: 560 }}>
      {Object.entries(STAT_NAMES).map(([k, n]) => <div key={k} className="stat"><span className="muted">{n}</span><span /><b className="num">{st[k] ?? 0}</b></div>)}
      <div className="stat"><span className="muted">Scandales encaissés</span><span /><b className="num">{scandales}</b></div>
      <div className="stat"><span className="muted">Amis dans la classe politique</span><span /><b className="num">{Object.values(pl.rel ?? {}).filter((v) => v >= 60).length}</b></div>
      <div className="stat"><span className="muted">Ennemis</span><span /><b className="num">{Object.values(pl.rel ?? {}).filter((v) => v <= -60).length}</b></div>
      <div className="stat"><span className="muted">Jours de carrière</span><span /><b className="num">{s.day}</b></div>
    </div>
  );
}

/** 2K-02 : le livre de ta vie, à imprimer en PDF. */
function BookButton() {
  const { s, pl, pol } = useMe()!;
  const make = () => {
    const e = encyclopedia(s, pl);
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const unes = (s.unes ?? []).filter((u: any) => JSON.stringify(u).includes(pol.name)).slice(0, 8);
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(pol.name)} — le livre d'une vie</title><style>body{font:12pt Georgia,serif;max-width:720px;margin:30px auto;color:#111;line-height:1.5}h1{font-size:30pt;margin:0}h2{border-bottom:2px solid #d4af37;margin-top:28px}.cover{text-align:center;padding:120px 0;page-break-after:always}.q{font-style:italic;margin:6px 0}</style></head><body>
<div class="cover"><p style="letter-spacing:.3em;color:#b8932a">POUVOIR</p><h1>${esc(pol.name)}</h1><p>Le livre d'une vie politique</p><p style="color:#666">${esc(fmtDay(s, s.day, true))}</p></div>
<h2>Portrait</h2><p>${esc(e.intro)}</p>
${e.sections.map((x) => `<h2>${esc(x.t)}</h2>${x.lines.map((l) => `<p>${esc(l)}</p>`).join('')}`).join('')}
<h2>Les unes</h2>${unes.length ? unes.map((u: any) => `<p><b>${esc(u.media ?? '')}</b> — ${esc(u.title ?? '')}</p>`).join('') : '<p>—</p>'}
<h2>Statistiques</h2>${Object.entries(pl.stats2 ?? {}).map(([k, v]) => `<p>${esc(STAT_NAMES[k] ?? k)} : ${v}</p>`).join('')}
<h2>Les succès</h2>${ACHIEVEMENTS.filter((a) => pl.achievements?.[a.id] !== undefined).map((a) => `<p>🏆 ${esc(a.name)}</p>`).join('') || '<p>—</p>'}
<h2>Tel qu'on l'apprendra en 2060</h2><p class="q">${esc(e.history)}</p>
<script>setTimeout(()=>print(),400)</script></body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
    }
  };
  return <button className="btn" onClick={make}>📖 Le livre de ta vie (PDF)</button>;
}

/** 2K-05 · le carnet de campagne : le journal intime de ton personnage, écrit par le jeu. */
function Carnet() {
  const { s, pl, pol } = useMe()!;
  const moods = (t: string) => (/victoire|élu|gagn|adopt|triomphe|recrut/i.test(t) ? 'Je n\'arrive pas à dormir tellement je suis heureux·se.' : /affaire|scandale|perd|battu|rejet|trahi|censure/i.test(t) ? 'Soirée difficile. Je me demande parfois pourquoi je fais tout ça.' : 'Une journée de plus. Il faut tenir.');
  const entries = pl.log.slice(0, 40);
  return (
    <div className="card" style={{ maxWidth: 720, fontFamily: 'Georgia, serif', background: '#f4f1e8', color: '#1f1a12' }}>
      <h3 style={{ fontFamily: 'Georgia, serif', color: '#1f1a12' }}>Carnet de {pol.name}</h3>
      {!entries.length && <p className="small">Les pages sont encore blanches.</p>}
      {entries.map((l, i) => <p key={i} className="small" style={{ marginTop: 8, fontStyle: 'italic' }}><b style={{ fontStyle: 'normal' }}>{fmtDay(s, l.day)}.</b> {l.text}. {moods(l.text)}</p>)}
    </div>
  );
}
/** 2K-08 · le musée de la partie : des souvenirs débloqués. */
function Musee() {
  const { s, pl } = useMe()!;
  const g = s.govs[pl.countryId];
  const items: [boolean, string, string][] = [
    [(pl.stats2?.lois ?? 0) > 0, '🖋️ Le stylo de ta première loi', 'Celui qui a signé ton premier texte.'],
    [(pl.stats2?.debats ?? 0) > 0, '👔 La cravate (ou le foulard) du grand débat', 'Portée devant des millions de téléspectateurs.'],
    [(pl.stats2?.elections ?? 0) > 0, '🗳️ L\'affiche de ta première campagne', 'Un peu jaunie déjà.'],
    [(pl.quotes ?? []).length > 0, '🎙️ Le micro de ta première petite phrase', '« ' + ((pl.quotes ?? [])[0]?.text ?? '') + ' »'],
    [!!g && g.headId === pl.polId, '🏛️ La clé du bureau de l\'Élysée', 'Le bureau d\'angle.'],
    [Object.keys(pl.achievements ?? {}).length >= 5, '🏆 La vitrine des succès', 'Cinq succès débloqués.'],
    [(pl.journalist?.scoops ?? 0) > 0, '📰 La une de ton premier scoop', 'Encadrée au-dessus de ton bureau.'],
  ];
  return (
    <div className="grid g3">
      {items.map(([ok, t, d], i) => <div key={i} className="card" style={{ opacity: ok ? 1 : 0.4 }}><b>{ok ? t : '🔒 ???'}</b><p className="tiny muted" style={{ marginTop: 4 }}>{ok ? d : 'À débloquer au fil de ta carrière.'}</p></div>)}
    </div>
  );
}
/** 2K-12 · le documentaire de ta carrière : un diaporama de titres et de chiffres, en musique. */
function Documentary() {
  const { s, pl, pol } = useMe()!;
  const [i, setI] = useState(-1);
  const slides = [
    `${pol.name}. Un destin politique.`,
    ...pl.log.slice().reverse().filter((l) => /élu|nommé|candidat|loi|victoire|affaire|président|maire/i.test(l.text)).slice(0, 8).map((l) => `${fmtDay(s, l.day)} — ${l.text}`),
    ...(s.unes ?? []).flatMap((d) => d.items.filter((u) => u.about === pol.id).map((u) => `« ${u.title} » (${u.media})`)).slice(0, 4),
    `${(pl.stats2?.victoires ?? 0)} victoire(s), ${(pl.stats2?.lois ?? 0)} loi(s), ${Object.keys(pl.achievements ?? {}).length} succès.`,
    'Fin.',
  ];
  const play = () => {
    setI(0);
    jingle();
    let k = 0;
    const id = setInterval(() => { k++; if (k >= slides.length) { clearInterval(id); setI(-1); } else setI(k); }, 2600);
  };
  return (
    <>
      <button className="btn sm" style={{ margin: '0 0 10px' }} onClick={play}>🎬 Le documentaire de ta carrière</button>
      {i >= 0 && <div className="overlay" onClick={() => setI(-1)} style={{ background: '#000' }}><h1 key={i} className="fadein" style={{ fontFamily: 'Georgia, serif', maxWidth: 800, textAlign: 'center', fontSize: 30 }}>{slides[i]}</h1></div>}
    </>
  );
}
