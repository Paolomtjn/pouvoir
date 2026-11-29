// I-21 · Le meeting en mini-jeu : 5 passages, une jauge d'ambiance, le bon moment pour lancer la phrase.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, Ideo, Politician } from '../engine/types';
import { dist, mix } from '../engine/ideology';
import { THEMES, THEME_BY_ID, type Stance } from '../data/themes';
import { lean } from '../engine/media';
import { crowd as crowdSound, tick } from './sound';

const BIG_CITIES = ['Paris', 'Lyon', 'Bordeaux', 'Nantes', 'Rennes', 'Strasbourg', 'Toulouse', 'Grenoble', 'Lille', 'Montpellier'];

type Opt = { tags: string[]; choc: boolean; ligne: boolean; st: Stance };

/** Toutes les positions du thème, avec des étiquettes honnêtes : ta ligne, ce que la salle adore, la phrase choc. */
function roundOptions(me: Politician, crowdIdeo: Ideo, themeId: string): Opt[] {
  const th = THEME_BY_ID[themeId];
  const side = Math.sign(lean(me.ideo)) || 1;
  const closest = (ref: Ideo) => th.stances.slice().sort((a, b) => dist(ref, a.ideo) - dist(ref, b.ideo))[0].id;
  const ligneId = closest(me.ideo);
  const salleId = closest(crowdIdeo);
  const extreme = th.stances.slice().sort((a, b) => lean(b.ideo) * side - lean(a.ideo) * side)[0];
  const chocId = lean(extreme.ideo) * side > 0.15 && extreme.id !== ligneId ? extreme.id : '';
  return th.stances
    .slice()
    .sort((a, b) => lean(a.ideo) - lean(b.ideo))
    .slice(0, 5)
    .map((st) => {
      const tags = [st.id === ligneId && 'Ta ligne', st.id === salleId && 'La salle adore', st.id === chocId && 'Phrase choc'].filter(Boolean) as string[];
      return { st, tags, choc: st.id === chocId, ligne: st.id === ligneId };
    });
}

export default function MeetingGame({ s, me, city, onDone, onCancel }: { s: GameState; me: Politician; city: string; onDone: (score: number, slogan: string) => void; onCancel: () => void }) {
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  const crowdIdeo = useMemo(() => {
    const base = party ? mix(me.ideo, party.ideo, 0.5) : me.ideo;
    const big = BIG_CITIES.some((c) => city.includes(c));
    return { ...base, soc: base.soc + (big ? -15 : 10), env: base.env + (big ? 15 : -8), souv: base.souv + (big ? -8 : 12), auth: base.auth + (big ? -5 : 8) };
  }, [city]);
  const themes = useMemo(() => {
    const t = s.fr.topics;
    const ids = THEMES.map((x) => x.id);
    const ordered = t ? ids.slice().sort((a, b) => (t[b] ?? 20) - (t[a] ?? 20)) : ids;
    const top = ordered.slice(0, 8);
    const out: string[] = [];
    let k = (s.day * 31 + me.id.length) % top.length;
    while (out.length < 5) {
      if (!out.includes(top[k % top.length])) out.push(top[k % top.length]);
      k += 3;
    }
    return out;
  }, []);
  const [round, setRound] = useState(0);
  const [amb, setAmb] = useState(30);
  const [pick, setPick] = useState<Opt | null>(null);
  const [fb, setFb] = useState<string | null>(null);
  const [slogan, setSlogan] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const raf = useRef(0);
  const opts = round < 5 ? roundOptions(me, crowdIdeo, themes[round]) : [];
  // le curseur de timing va et vient pendant qu'on choisit le moment
  useEffect(() => {
    if (!pick || fb) return;
    const t0 = performance.now();
    const speed = 0.0016 + round * 0.00035;
    const loop = (t: number) => {
      setPos((Math.sin((t - t0) * speed - Math.PI / 2) + 1) / 2);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [pick, fb, round]);
  const launch = () => {
    if (!pick) return;
    cancelAnimationFrame(raf.current);
    const p = pos;
    const timing = p > 0.42 && p < 0.58 ? 1.35 : p > 0.27 && p < 0.73 ? 1 : 0.55;
    const fit = 1 - dist(crowdIdeo, pick.st.ideo) * 2.2;
    let d = 18 * fit * timing - 4;
    if (pick.choc) d = fit > 0.5 ? d * 1.5 : -14;
    if (pick.ligne) d += 3;
    d = Math.round(Math.max(-25, Math.min(30, d)));
    setAmb((a) => Math.max(0, Math.min(100, a + d)));
    if (d > 12) crowdSound(1.2, true);
    else tick();
    setFb(
      `${timing > 1.2 ? 'Parfait timing ! ' : timing < 0.8 ? 'Tu as marché sur les applaudissements. ' : ''}` +
        (d > 18 ? 'La salle explose, les drapeaux s\'agitent.' : d > 8 ? 'Belle ovation.' : d > 0 ? 'Applaudissements polis.' : 'Un silence gênant… quelques sifflets au fond.') +
        ` (ambiance ${d >= 0 ? '+' : ''}${d})`,
    );
    setTimeout(() => {
      setFb(null);
      setPick(null);
      setRound((r) => r + 1);
    }, 1500);
  };
  const last = me.name.split(' ').slice(-1)[0];
  const slogans = [party?.slogan ? `« ${party.slogan} »` : '« On va gagner ! »', `« ${last} président${me.gender === 'F' ? 'e' : ''} ! »`, '« On lâche rien ! »'];
  const emo = amb > 80 ? '🤩' : amb > 60 ? '😃' : amb > 40 ? '🙂' : amb > 20 ? '😐' : '😒';
  return (
    <div className="overlay" style={{ background: 'radial-gradient(circle at 50% 30%, rgba(212,175,55,.18), #04070e 70%)' }}>
      <div style={{ width: 'min(720px, 94vw)' }}>
        <div className="tiny gold center" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Meeting à {city}</div>
        <div className="center" style={{ fontSize: 34, margin: '8px 0', letterSpacing: 2 }}>{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ opacity: i < Math.round(amb / 11) ? 1 : 0.25 }}>{emo}</span>)}</div>
        <div className="row small" style={{ marginBottom: 4 }}><span>Ambiance dans la salle</span><b className="right num">{amb}/100</b></div>
        <div className="bar" style={{ height: 12, marginBottom: 18 }}><i style={{ width: amb + '%', background: amb > 60 ? 'var(--green)' : amb > 35 ? 'var(--gold)' : 'var(--red)', transition: 'width .5s' }} /></div>
        {round < 5 && (
          <div className="card fadein" key={round}>
            <span className="chip gold">Passage {round + 1} / 5 · {THEME_BY_ID[themes[round]].name}</span>
            {!pick ? (
              <>
                <p className="small muted" style={{ margin: '10px 0' }}>Qu'est-ce que tu dis à la salle ?</p>
                {opts.map((o) => (
                  <button key={o.st.id} className="choice" onClick={() => setPick(o)}>
                    <div>{o.tags.length > 0 && <div className="tiny gold">{o.tags.join(' · ')}</div>}<div className="t">« {o.st.quote} »</div></div>
                  </button>
                ))}
              </>
            ) : (
              <>
                <p style={{ margin: '12px 0 6px' }}>« {pick.st.quote} »</p>
                {!fb ? (
                  <>
                    <p className="tiny muted">Lance ta phrase au bon moment : quand le curseur passe dans la zone dorée.</p>
                    <div style={{ position: 'relative', height: 26, borderRadius: 8, background: 'var(--bg2)', border: '1px solid var(--line)', margin: '10px 0', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', left: '27%', width: '46%', top: 0, bottom: 0, background: 'rgba(212,175,55,.15)' }} />
                      <div style={{ position: 'absolute', left: '42%', width: '16%', top: 0, bottom: 0, background: 'rgba(212,175,55,.45)' }} />
                      <div style={{ position: 'absolute', left: `calc(${pos * 100}% - 3px)`, width: 6, top: 0, bottom: 0, background: '#fff', borderRadius: 3 }} />
                    </div>
                    <button className="btn primary lg block" onClick={launch}>Lancer la phrase !</button>
                  </>
                ) : (
                  <p className="fadein" style={{ marginTop: 10 }}><b>{fb}</b></p>
                )}
              </>
            )}
          </div>
        )}
        {round >= 5 && !slogan && (
          <div className="card fadein">
            <h3>Le final : quel slogan fais-tu scander ?</h3>
            {slogans.map((x) => (
              <button key={x} className="choice" onClick={() => setSlogan(x)}><div className="t">{x}</div></button>
            ))}
          </div>
        )}
        {round >= 5 && slogan && (
          <div className="card fadein center">
            <h2>{amb >= 80 ? 'Triomphe !' : amb >= 55 ? 'Beau meeting' : amb >= 35 ? 'Meeting correct' : 'Soirée difficile'}</h2>
            <p className="muted" style={{ margin: '6px 0 12px' }}>La salle reprend {slogan}. Ambiance finale : {amb}/100.</p>
            <button className="btn primary lg" onClick={() => onDone(amb / 100, slogan.replace(/[«»]/g, '').trim())}>Quitter la scène</button>
          </div>
        )}
        {round === 0 && !pick && <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={onCancel}>Annuler le meeting</button>}
      </div>
    </div>
  );
}
