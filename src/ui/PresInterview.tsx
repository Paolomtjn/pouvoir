// Le grand entretien présidentiel en 3D : un plateau télé, deux journalistes qui se relaient,
// 10 à 15 questions sur ton mandat et sur le monde. Tu choisis ta réponse, puis tu la dis bien (mini-jeu).
import { lazy, useEffect, useMemo, useState } from 'react';
import { useGame, useMe } from '../store';
import { buildPresInterview, type PresItem } from '../engine/entretien';
import { deliveryOdds } from '../engine/media';
import { randomAvatar } from '../engine/world';
import { Rng, hashStr } from '../engine/rng';
import { StageOverlay } from './Stage3D';
import { MiniGame, gameFor } from './MiniGames';

const StudioScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.StudioScene })));

function face(name: string, g: 'H' | 'F') {
  return { ...randomAvatar(new Rng(hashStr('journaliste:' + name)), g), outfit: g === 'F' ? 'tailleur' : 'costume_ouvert', age: 46 };
}

function Typing({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 2)), 14);
    return () => clearInterval(id);
  }, [text]);
  return <span>{text.slice(0, n)}</span>;
}

export default function PresInterview({ onClose }: { onClose: () => void }) {
  const { s, pl, pol, party } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  // l'entretien est préparé une fois, à l'ouverture
  const iv = useMemo(() => buildPresInterview(s, pl), []);
  const faces = useMemo(() => [face(iv.journalists[0], 'F'), face(iv.journalists[1], 'H')], [iv]);
  const seed = useMemo(() => Math.floor(Math.random() * 5), []);
  const [i, setI] = useState(0);
  const [items, setItems] = useState<PresItem[]>([]);
  const [perf, setPerf] = useState<number[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<'me' | 'them' | null>('them');
  const q = iv.questions[i];
  useEffect(() => {
    setSpeaking('them');
    const id = setTimeout(() => setSpeaking(null), 700 + (q?.text.length ?? 60) * 9);
    return () => clearTimeout(id);
  }, [i]);
  if (!q) return null;
  const who = iv.journalists[q.who];
  const media = iv.medias[q.who];
  // les questions qui fâchent sont plus dures à bien dire
  const odds = deliveryOdds(s, pl, pol, q.ctx === 'bad' ? 0.55 : 0.35, q.kind === 'scandale' ? 'casserole' : undefined);
  const chosen = pending ? q.answers.find((a) => a.id === pending) : undefined;
  const answer = async (aid: string, score: number) => {
    const nextItems = [...items, { kind: q.kind, ans: aid, ctx: q.ctx, ref: q.ref }];
    const nextPerf = [...perf, score];
    setItems(nextItems);
    setPerf(nextPerf);
    setPending(null);
    setSpeaking('me');
    await new Promise((r) => setTimeout(r, 800));
    if (i + 1 < iv.questions.length) setI(i + 1);
    else {
      setBusy(true);
      const r = await dispatch({ t: 'act', act: 'entretien_pres', extra: { items: nextItems, perf: nextPerf } });
      setBusy(false);
      if (!r.ok) useGame.getState().notify(r.text);
      setResult(r);
    }
  };
  return (
    <StageOverlay
      scene={<StudioScene kind="tv" me={pol.avatar} meColor={party?.color ?? '#d4af37'} journalist={faces[q.who]} mediaColor="#1e3a8a" mediaName={`${iv.medias[0]} · ${iv.medias[1]}`} speaking={speaking} height="100%" />}
      hud={
        <>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Grand entretien présidentiel</div>
          <div className="row small" style={{ marginTop: 6, gap: 8 }}><span className="live-dot" /> En direct sur {iv.medias[0]} et {iv.medias[1]} · face à {iv.journalists[0]} et {iv.journalists[1]}</div>
          <div className="tiny muted" style={{ marginTop: 4 }}>Question {i + 1} / {iv.questions.length}</div>
        </>
      }
      exitLabel={result ? '✕ Quitter le plateau' : '✕ Annuler'}
      onExit={onClose}
    >
      {result ? (
        <div className="fadein">
          <div className="card hl" style={{ marginBottom: 10 }}>
            <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Le titre du lendemain</div>
            <h2 style={{ fontSize: 20, marginTop: 6 }}>{result.data?.headline ?? result.text}</h2>
            <p className="muted small" style={{ marginTop: 6 }}>{result.text}</p>
          </div>
          <div style={{ maxHeight: '34vh', overflowY: 'auto' }}>
            {(result.data?.feedback ?? []).map((f: any, k: number) => (
              <div key={k} className="li small"><span>{f.success ? '✅' : '❌'}</span><div><b>{f.a}</b> — <span className="muted">{f.note}</span></div></div>
            ))}
          </div>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={onClose}>Quitter le plateau</button>
        </div>
      ) : busy ? (
        <p className="muted">Fin de l'émission…</p>
      ) : (
      <>
      <div className="card" style={{ marginBottom: 10, fontSize: 17, lineHeight: 1.5 }}>
        <div className="tiny muted" style={{ marginBottom: 4 }}>{who} ({media}) :</div>
        <Typing text={q.text} />
      </div>
      {chosen ? (
        <div className="card hl fadein" key={'r' + i}>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Ta réponse</div>
          <p style={{ margin: '6px 0 4px' }}><b>{chosen.label}</b> <span className="small muted">{chosen.text}</span></p>
          <MiniGame key={'mg' + i} kind={gameFor(seed, i)} ease={odds} pressure={q.ctx === 'bad' ? 0.5 : 0.3} text={chosen.text} label="Répondre !" onDone={(sc) => answer(chosen.id, sc)} />
          <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setPending(null)}>← Choisir une autre réponse</button>
        </div>
      ) : (
        <div className="col" style={{ gap: 6 }}>
          {q.answers.map((a) => (
            <button key={a.id} className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => setPending(a.id)}>
              <div style={{ flex: 1 }}>
                <div className="small t">{a.label} <span className="chip" style={{ marginLeft: 6 }}>{a.tag}</span></div>
                <div className="tiny muted">{a.text}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      </>
      )}
    </StageOverlay>
  );
}
