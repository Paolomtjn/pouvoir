// 2F-01 · Écrire son discours par blocs, et 2F-02 · la conférence de presse en direct.
import { useMemo, useState } from 'react';
import type { GameState, Player, Politician } from '../engine/types';
import { THEMES, THEME_BY_ID } from '../data/themes';
import { dist } from '../engine/ideology';
import { lean } from '../engine/media';
import { Rng, hashStr } from '../engine/rng';

const OUVERTURES = ['« Mes chers compatriotes… »', '« Je veux vous parler franchement. »', '« Ce soir, je pense à ceux qui se lèvent tôt. »', '« La France est à un tournant. »'];
const ANECDOTES = ['L\'histoire de Martine, aide-soignante à Roubaix', 'Le souvenir de ton grand-père à l\'usine', 'La rencontre avec un agriculteur au bord de la faillite', 'Une lettre reçue d\'une lycéenne'];
const CONCLUSIONS = ['« Vive la République, vive la France ! »', '« Ensemble, nous allons y arriver. »', '« Je ne vous lâcherai pas. »', '« Le meilleur est devant nous. »'];

export function SpeechWriter({ s, pl, me, onDone, onCancel, embedded }: { s: GameState; pl: Player; me: Politician; onDone: (themeId: string, stance: string, score: number) => void; onCancel: () => void; embedded?: boolean }) {
  const plume = pl.staffV3?.find((m) => m.role === 'plume');
  const talent = plume?.talent ?? 35;
  const rng = useMemo(() => new Rng(hashStr(`${pl.id}|${s.day}|discours`)), []);
  const nb = talent >= 70 ? 4 : talent >= 50 ? 3 : 2; // une bonne plume propose plus de blocs
  const pickN = <T,>(a: T[]) => rng.shuffle([...a]).slice(0, nb);
  const [o] = useState(() => pickN(OUVERTURES));
  const [an] = useState(() => pickN(ANECDOTES));
  const [cc] = useState(() => pickN(CONCLUSIONS));
  const topics = s.fr.topics ?? {};
  const themeList = THEMES.slice().sort((a, b) => (topics[b.id] ?? 20) - (topics[a.id] ?? 20)).slice(0, 8);
  const [sel, setSel] = useState<{ o?: string; t: string[]; st: Record<string, string>; a?: string; choc?: string; c?: string }>({ t: [], st: {} });
  const [moment, setMoment] = useState<'matinale' | '20h' | 'nuit'>('20h');
  const done = sel.o && sel.t.length === 3 && sel.t.every((t) => sel.st[t]) && sel.a && sel.choc && sel.c;
  const score = () => {
    let sc = 0.3 + talent / 300;
    for (const t of sel.t) sc += (0.5 - dist(me.ideo, THEME_BY_ID[t].stances.find((x) => x.id === sel.st[t])!.ideo)) * 0.25 + ((topics[t] ?? 20) / 100) * 0.12;
    if (sel.choc) sc += 0.08;
    // 2E-04 : la matinale fixe le sujet, le 20 h l'installe, la nuit les réseaux s'enflamment
    sc += moment === '20h' ? 0.08 : moment === 'matinale' ? 0.04 : Math.random() < 0.5 ? 0.15 : -0.1;
    return Math.max(0, Math.min(1, sc));
  };
  return (
    <div className={embedded ? undefined : 'overlay'} style={embedded ? undefined : { alignItems: 'stretch', overflowY: 'auto' }}>
      <div className="card" style={{ width: embedded ? '100%' : 'min(820px, 96vw)', margin: '0 auto' }}>
        <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Écrire ton discours</div>
        <p className="small muted" style={{ margin: '4px 0 10px' }}>{plume ? `${plume.name} (plume, talent ${talent}) te propose ${nb} versions de chaque bloc.` : 'Sans plume dans ton équipe, tu n\'as que 2 versions par bloc.'} Choisis un bloc de chaque sorte.</p>
        <Block title="1. L'ouverture" items={o} v={sel.o} on={(x) => setSel({ ...sel, o: x })} />
        <b className="small">2. Trois thèmes (les sujets du moment sont en premier)</b>
        <div className="row wrap" style={{ gap: 6, margin: '6px 0' }}>
          {themeList.map((t) => <button key={t.id} className={'btn sm ' + (sel.t.includes(t.id) ? 'primary' : '')} onClick={() => setSel({ ...sel, t: sel.t.includes(t.id) ? sel.t.filter((x) => x !== t.id) : sel.t.length < 3 ? [...sel.t, t.id] : sel.t })}>{t.name}</button>)}
        </div>
        {sel.t.map((tid) => (
          <div key={tid} className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
            <span className="tiny" style={{ width: 130 }}>{THEME_BY_ID[tid].name} :</span>
            {THEME_BY_ID[tid].stances.slice().sort((a, b) => lean(a.ideo) - lean(b.ideo)).map((st) => <button key={st.id} className={'btn sm ' + (sel.st[tid] === st.id ? 'primary' : 'ghost')} onClick={() => setSel({ ...sel, st: { ...sel.st, [tid]: st.id } })}>{st.label}</button>)}
          </div>
        ))}
        <Block title="3. L'anecdote" items={an} v={sel.a} on={(x) => setSel({ ...sel, a: x })} />
        <Block title="4. La phrase choc" items={sel.t.map((t) => (sel.st[t] ? `« ${THEME_BY_ID[t].stances.find((x) => x.id === sel.st[t])!.quote} »` : '')).filter(Boolean)} v={sel.choc} on={(x) => setSel({ ...sel, choc: x })} />
        <Block title="5. La conclusion" items={cc} v={sel.c} on={(x) => setSel({ ...sel, c: x })} />
        <b className="small">6. Le moment de l'annonce</b>
        <div className="row wrap" style={{ gap: 6, margin: '6px 0' }}>
          {[['matinale', 'La matinale (fixe le sujet du jour)'], ['20h', 'Le 20 h (l\'installe, plus d\'audience)'], ['nuit', 'Le soir sur les réseaux (peut s\'enflammer… dans un sens ou l\'autre)']].map(([k, l]) => <button key={k} className={'btn sm ' + (moment === k ? 'primary' : 'ghost')} onClick={() => setMoment(k as any)}>{l}</button>)}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn ghost" onClick={onCancel}>Annuler</button>
          <button className="btn primary right" disabled={!done} onClick={() => onDone(sel.t[0], sel.st[sel.t[0]], score())}>Prononcer le discours</button>
        </div>
      </div>
    </div>
  );
}
function Block({ title, items, v, on }: { title: string; items: string[]; v?: string; on: (x: string) => void }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <b className="small">{title}</b>
      <div className="grid g2" style={{ marginTop: 4, gap: 6 }}>{items.map((x) => <button key={x} className={'choice' + (v === x ? ' on' : '')} style={{ minHeight: 0, padding: '8px 10px' }} onClick={() => on(x)}><span className="small">{x}</span></button>)}</div>
    </div>
  );
}

export function PressConference({ s, pl, me, onDone, onCancel, embedded }: { s: GameState; pl: Player; me: Politician; onDone: (themeId: string, stance: string, score: number, rel: Record<string, number>) => void; onCancel: () => void; embedded?: boolean }) {
  const medias = useMemo(() => {
    const ids = s.countries[pl.countryId].medias.map((id) => s.medias[id]).filter(Boolean);
    const rng = new Rng(hashStr(`${pl.id}|${s.day}|conf`));
    return rng.shuffle([...ids]).slice(0, 4);
  }, []);
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [rel, setRel] = useState<Record<string, number>>({});
  const [q, setQ] = useState<{ media: string; theme: string } | null>(null);
  const [fb, setFb] = useState('');
  const [first, setFirst] = useState<{ t: string; st: string } | null>(null);
  const ask = (mid: string) => {
    const m = s.medias[mid];
    const t = THEMES.slice().sort((a, b) => dist(m.ideo as any, b.stances[0].ideo) - dist(m.ideo as any, a.stances[0].ideo))[round % THEMES.length];
    setQ({ media: mid, theme: t.id });
    setRel((r) => ({ ...r, [mid]: (r[mid] ?? 0) + 2 }));
  };
  const answer = (stId: string | 'esquive') => {
    const m = s.medias[q!.media];
    const th = THEME_BY_ID[q!.theme];
    const hostile = dist(me.ideo, m.ideo as any) > 0.35;
    let d = 0;
    if (stId === 'esquive') { d = hostile ? 0.05 : -0.05; setFb('Tu esquives. Le journaliste fronce les sourcils.'); }
    else {
      const st = th.stances.find((x) => x.id === stId)!;
      d = 0.25 - dist(me.ideo, st.ideo) * 0.4 + (hostile ? 0.1 : 0);
      setFb(d > 0.15 ? 'Réponse nette, la salle note tout.' : d > 0 ? 'Réponse correcte.' : 'Réponse confuse, ça se voit.');
      if (!first) setFirst({ t: th.id, st: st.id });
    }
    setScore((x) => x + d);
    setQ(null);
    setRound((r) => r + 1);
  };
  const fin = round >= 3;
  return (
    <div className={embedded ? undefined : 'overlay'}>
      <div className="card" style={{ width: embedded ? '100%' : 'min(680px, 94vw)' }}>
        <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Conférence de presse · question {Math.min(round + 1, 3)}/3</div>
        {!q && !fin && (
          <>
            <p className="small" style={{ margin: '8px 0' }}>Des journalistes lèvent la main. À qui donnes-tu la parole ? (Un média hostile pose des questions plus dures, mais le choisir montre ton courage.)</p>
            {medias.map((m) => {
              const hostile = dist(me.ideo, m.ideo as any) > 0.35;
              return <button key={m.id} className="choice" onClick={() => ask(m.id)}><div><div className="t">✋ {m.name}</div><div className="tiny muted">{hostile ? 'Plutôt hostile' : 'Plutôt bienveillant'} · relation {Math.round(pl.flags['rel_' + m.id] ?? 0)}</div></div></button>;
            })}
            {fb && <p className="small gold">{fb}</p>}
          </>
        )}
        {q && (
          <>
            <p style={{ margin: '8px 0' }}><b>{s.medias[q.media].name} :</b> {THEME_BY_ID[q.theme].questions[0]}</p>
            {THEME_BY_ID[q.theme].stances.slice().sort((a, b) => lean(a.ideo) - lean(b.ideo)).map((st) => <button key={st.id} className="choice" style={{ minHeight: 0, padding: '8px 10px' }} onClick={() => answer(st.id)}><span className="small">{st.label} — « {st.quote} »</span></button>)}
            <button className="btn sm ghost" onClick={() => answer('esquive')}>Esquiver</button>
          </>
        )}
        {fin && (
          <>
            <h3 style={{ marginTop: 8 }}>{score > 0.4 ? 'Conférence réussie' : score > 0 ? 'Conférence correcte' : 'Conférence difficile'}</h3>
            <button className="btn primary" onClick={() => onDone(first?.t ?? THEMES[0].id, first?.st ?? THEMES[0].stances[0].id, Math.max(0, Math.min(1, 0.4 + score)), rel)}>Quitter la salle</button>
          </>
        )}
        {!fin && round === 0 && !q && <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={onCancel}>Annuler</button>}
      </div>
    </div>
  );
}
