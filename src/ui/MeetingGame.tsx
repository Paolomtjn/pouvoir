// I-21 · Le meeting en mini-jeu : 5 passages, une jauge d'ambiance, le bon moment pour lancer la phrase.
import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import type { GameState, Ideo, Politician } from '../engine/types';
import { dist, mix } from '../engine/ideology';
import { THEMES, THEME_BY_ID, type Stance } from '../data/themes';
import { lean } from '../engine/media';
import { isWeekend } from '../engine/sim';
import { crowd as crowdSound, tick } from './sound';
import { Safe } from './components';
import { type Zone } from './TimingGame';
import { MiniGame, gameFor } from './MiniGames';

// la place de la ville en 3D (chargée à part, comme les autres scènes 3D)
const MeetingScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.MeetingScene })));

/** 2A-25 : le sujet qui parle à chaque ville. */
const CITY_THEME: Record<string, string> = { Paris: 'logement', Bordeaux: 'agriculture', 'Le Havre': 'travail', Marseille: 'securite', Lille: 'travail', Toulouse: 'tech', Brest: 'ecologie', Calais: 'immigration', Nice: 'securite', Strasbourg: 'europe', Metz: 'travail', Perpignan: 'immigration', 'Saint-Étienne': 'travail', Lyon: 'sante', Nantes: 'ecologie', Rennes: 'logement', Montpellier: 'logement', Grenoble: 'ecologie', Amiens: 'travail', Roubaix: 'pouvoir_achat', 'Saint-Denis': 'securite', Ajaccio: 'institutions', Mulhouse: 'travail', Reims: 'agriculture', Dijon: 'agriculture', Caen: 'agriculture', Nancy: 'travail', Toulon: 'securite', Nîmes: 'drogues', Limoges: 'sante', Besançon: 'travail', Orléans: 'ecole', Rouen: 'travail', Angers: 'logement', 'Clermont-Ferrand': 'travail' };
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
    const local = CITY_THEME[city];
    if (local && THEME_BY_ID[local]) out.push(local);
    while (out.length < 5) {
      if (!out.includes(top[k % top.length])) out.push(top[k % top.length]);
      k += 3;
    }
    return [out[1] ?? out[0], out[0], ...out.slice(2)];
  }, []);
  const [round, setRound] = useState(0);
  const weekend = isWeekend(s);
  const [amb, setAmb] = useState(weekend ? 38 : 30);
  const [pick, setPick] = useState<Opt | null>(null);
  const [fb, setFb] = useState<string | null>(null);
  const [slogan, setSlogan] = useState<string | null>(null);
  const [heckled, setHeckled] = useState(false);
  const [guest, setGuest] = useState<string | null>(null);
  const [mood, setMood] = useState<'cheer' | 'boo' | null>(null);
  const [gameSeed] = useState(() => Math.floor(Math.random() * 5));
  /** vrai quand le message affiché clôt un passage : à sa disparition, on passe au suivant */
  const [advance, setAdvance] = useState(false);
  // Un seul minuteur efface TOUS les messages de la salle : plus aucun message ne peut rester coincé
  // à la place du bouton « Lancer la phrase » (c'était le bug du meeting bloqué au passage 3).
  useEffect(() => {
    if (!fb) return;
    const t = setTimeout(() => {
      setFb(null);
      if (advance) {
        setAdvance(false);
        setPick(null);
        setRound((r) => r + 1);
      }
    }, advance ? 1500 : 1300);
    return () => clearTimeout(t);
  }, [fb, advance]);
  /** La foule réagit : ovation (elle grossit) ou sifflets (elle fond). */
  const react = (d: number) => {
    setMood(d > 6 ? 'cheer' : d < 0 ? 'boo' : null);
    setTimeout(() => setMood(null), 1600);
  };
  const opts = round < 5 ? roundOptions(me, crowdIdeo, themes[round]) : [];
  const launch = (zone: Zone) => {
    if (!pick || fb) return;
    const timing = zone === 'parfait' ? 1.35 : zone === 'bon' ? 1 : 0.55;
    const fit = 1 - dist(crowdIdeo, pick.st.ideo) * 2.2;
    let d = 18 * fit * timing - 4;
    if (pick.choc) d = fit > 0.5 ? d * 1.5 : -14;
    if (pick.ligne) d += 3;
    const local = CITY_THEME[city] === themes[round];
    if (local) d += 5;
    d = Math.round(Math.max(-25, Math.min(30, d)));
    setAmb((a) => Math.max(0, Math.min(100, a + d)));
    react(d);
    if (d > 12) crowdSound(1.2, true);
    else tick();
    setFb(
      `${local ? 'Sujet local : la salle apprécie. ' : ''}${timing > 1.2 ? 'Phrase parfaite ! ' : timing < 0.8 ? 'Ta phrase est sortie de travers. ' : ''}` +
        (d > 18 ? 'La salle explose, les drapeaux s\'agitent.' : d > 8 ? 'Belle ovation.' : d > 0 ? 'Applaudissements polis.' : 'Un silence gênant… quelques sifflets au fond.') +
        ` (ambiance ${d >= 0 ? '+' : ''}${d})`,
    );
    setAdvance(true);
  };
  const last = me.name.split(' ').slice(-1)[0];
  const slogans = [party?.slogan ? `« ${party.slogan} »` : '« On va gagner ! »', `« ${last} président${me.gender === 'F' ? 'e' : ''} ! »`, '« On lâche rien ! »'];
  const crowdN = Math.round((300 + amb * 120 + (me.notoriete ?? 0) * 40) * (weekend ? 1.6 : 1));
  return (
    <div className="overlay meeting-overlay">
      <div className="meeting-stage">
        <Safe>
          <Suspense fallback={<div className="meeting-scene-wait">La place se remplit…</div>}>
            <MeetingScene me={me.avatar} color={party?.color ?? '#d4af37'} amb={amb} mood={mood} city={city} name={me.name} height="100%" full focusY={0.34} />
          </Suspense>
        </Safe>
        {!(round >= 5 && slogan) && (
          <button className="btn sm ghost meeting-exit" onClick={() => (round === 0 && !pick ? onCancel() : onDone(Math.max(0, amb - 10) / 100, slogans[0].replace(/[«»]/g, '').trim()))}>
            {round === 0 && !pick ? '✕ Annuler le meeting' : '⏭ Finir le meeting maintenant'}
          </button>
        )}
        <div className="meeting-hud">
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Meeting à {city}</div>
          <div className="row small" style={{ marginTop: 6 }}><span>Ambiance · environ {crowdN.toLocaleString('fr-FR')} personnes{weekend ? ' · 🎉 week-end, place pleine' : ''}</span><b className="right num">{amb}/100</b></div>
          <div className="bar" style={{ height: 10, marginTop: 4 }}><i style={{ width: amb + '%', background: amb > 60 ? 'var(--green)' : amb > 35 ? 'var(--gold)' : 'var(--red)', transition: 'width .5s' }} /></div>
        </div>
      </div>
      <div className="meeting-panel">
        {round === 2 && !heckled && !pick && (
          <div className="card fadein hl">
            <b>📢 Un militant monte sur scène et t'interrompt en criant !</b>
            <p className="small muted" style={{ margin: '6px 0' }}>Il faut réagir vite.</p>
            {[['humour', 'Une réplique pleine d\'humour'], ['fermete', 'Fermeté : « Laissez-moi parler »'], ['ignorer', 'Faire comme si de rien n\'était']].map(([k, l]) => (
              <button key={k} className="choice" onClick={() => {
                const ok = k === 'humour' ? Math.random() < 0.35 + me.stats.charisme / 200 : k === 'fermete' ? Math.random() < 0.6 : Math.random() < 0.4;
                const d = ok ? (k === 'humour' ? 12 : 6) : -8;
                setAmb((a) => Math.max(0, Math.min(100, a + d)));
                react(d);
                setFb(ok ? (k === 'humour' ? 'Ta réplique fait rire toute la salle !' : 'La salle t\'applaudit d\'avoir tenu bon.') : 'Ça tourne mal : la salle se divise.');
                setHeckled(true);
              }}><div className="t">{l}</div></button>
            ))}
          </div>
        )}
        {round < 5 && !(round === 2 && !heckled && !pick) && (
          <div className="card fadein" key={round}>
            <span className="chip gold">Passage {round + 1} / 5 · {THEME_BY_ID[themes[round]].name}{CITY_THEME[city] === themes[round] ? ' · sujet local' : ''}</span>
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
                  <MiniGame key={'m' + round} kind={gameFor(gameSeed, round)} ease={0.6} pressure={round * 0.08} text={pick.st.quote} instant label="Lancer la phrase !" onDone={(_, z) => launch(z)} />
                ) : (
                  <p className="fadein" style={{ marginTop: 10 }}><b>{fb}</b></p>
                )}
              </>
            )}
          </div>
        )}
        {round >= 5 && !guest && (
          <div className="card fadein">
            <h3>Avant le final : un invité sur scène ?</h3>
            {[['star', 'Une star de la chanson qui te soutient', 12], ['ministre', 'Un ancien ministre respecté', 6], ['ouvrier', 'Un ouvrier de l\'usine du coin', 8], ['aucun', 'Personne, tu finis seul·e', 0]].map(([k, l, v]) => <button key={k as string} className="choice" onClick={() => { setGuest(k as string); setAmb((a) => Math.min(100, a + (v as number))); }}><div className="t">{l}</div></button>)}
          </div>
        )}
        {round >= 5 && guest && !slogan && (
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
      </div>
    </div>
  );
}
