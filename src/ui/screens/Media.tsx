import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { buildInterview, lean, coherence, deliveryOdds, type Interview } from '../../engine/media';
import { randomAvatar } from '../../engine/world';
import { Rng, hashStr } from '../../engine/rng';

// le studio en 3D (télé, radio, web ou rédaction), chargé à part
const StudioScene = lazy(() => import('../three/Scenes3D').then((m) => ({ default: m.StudioScene })));
const FEMALE = ['Léa', 'Apolline', 'Anne-Claire', 'Sonia', 'Caroline', 'Nathalie', 'Ruth', 'Amandine', 'Marion', 'Laurence', 'Christine', 'Élizabeth', 'Anne', 'Marie'];
/** Un visage stylisé (et stable) pour le ou la journaliste. */
function journalistAvatar(name: string) {
  const g = FEMALE.includes(name.split(' ')[0]) ? 'F' : 'H';
  return { ...randomAvatar(new Rng(hashStr('journaliste:' + name)), g), outfit: g === 'F' ? 'tailleur' : 'costume_ouvert', age: 45 };
}
import { dist } from '../../engine/ideology';
import { fmtDay } from '../../engine/core';
import { THEMES, TONES, PLATFORMS } from '../../data/themes';
import { Bar, Tabs, leanColor, Safe } from '../components';
import { MiniGame, gameFor } from '../MiniGames';

const PLAT_ICON: Record<string, string> = { x: '𝕏', tiktok: '♪', instagram: '◎', youtube: '▶', facebook: 'f' };

export default function Media() {
  const [tab, setTab] = useState<'iv' | 'social'>('iv');
  const [iv, setIv] = useState<Interview | null>(null);
  if (iv) return <InterviewView iv={iv} onClose={() => setIv(null)} />;
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Médias et réseaux</h1>
          <div className="sub">Chaque passage média change ton image auprès de son public. Un média hostile, c'est plus risqué… mais ça peut payer.</div>
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'iv', label: 'Interviews' }, { id: 'social', label: 'Réseaux sociaux' }]} />
      {tab === 'iv' ? <MediaList onStart={setIv} /> : <Social />}
    </div>
  );
}

function MediaList({ onStart }: { onStart: (iv: Interview) => void }) {
  const ctx = useMe()!;
  const { s, pl, pol, country } = ctx;
  const medias = country.medias.map((id) => s.medias[id]).filter(Boolean);
  const invites = Object.keys(pl.flags).filter((k) => k.startsWith('inv:')).map((k) => ({ id: k.slice(4), until: pl.flags[k] }));
  const start = (mid: string) => {
    if (pl.creneaux < 1) return useGame.getState().notify('Plus de créneaux cette semaine.');
    onStart(buildInterview(s, pl, mid, !!pl.flags['inv:' + mid]));
  };
  return (
    <>
      {invites.length > 0 && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>Invitations en attente</h3>
          {invites.map((inv) => (
            <div key={inv.id} className="li">
              <b>{s.medias[inv.id]?.name}</b>
              <span className="chip gold">Long format · 5 questions</span>
              <span className="tiny muted">jusqu'au {fmtDay(s, inv.until)}</span>
              <button className="btn primary sm right" onClick={() => start(inv.id)}>Y aller</button>
            </div>
          ))}
        </div>
      )}
      <div className="grid g3">
        {medias.map((m) => {
          const d = dist(pol.ideo, m.ideo);
          const hostile = d > 0.3;
          const rel = pl.flags['rel_' + m.id] ?? 0;
          return (
            <div key={m.id} className="card">
              <div className="row">
                <span className="dot" style={{ background: leanColor(lean(m.ideo)), width: 12, height: 12 }} />
                <b style={{ fontSize: 16 }}>{m.name}</b>
                <span className="chip right">{{ tv: 'Télé', radio: 'Radio', presse: 'Presse', web: 'Web' }[m.kind]}</span>
              </div>
              <div className="stat" style={{ gridTemplateColumns: '70px 1fr 30px' }}><span className="muted small">Audience</span><Bar v={m.reach} color="var(--blue)" /><b>{m.reach}</b></div>
              <div className="row wrap small" style={{ gap: 6, margin: '6px 0 10px' }}>
                <span className={'chip ' + (hostile ? 'red' : d < 0.15 ? 'green' : '')}>{hostile ? 'Hostile' : d < 0.15 ? 'Favorable' : 'Neutre'}</span>
                <span className="chip">{{ serieux: 'Sérieux', populaire: 'Populaire', divertissement: 'Divertissement', investigation: 'Investigation', jeune: 'Jeunes' }[m.tone]}</span>
                {m.owner && <span className="chip">{m.owner}</span>}
                {rel < 0 && <span className="chip red">Rédaction fâchée</span>}
              </div>
              <button className="btn sm block" disabled={pl.creneaux < 1} onClick={() => start(m.id)}>🎙️ Accorder une interview (1 ⏱)</button>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Typing({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 2)), 14);
    return () => clearInterval(id);
  }, [text]);
  return <span className={n < text.length ? 'typing' : ''}>{text.slice(0, n)}</span>;
}

function InterviewView({ iv, onClose }: { iv: Interview; onClose: () => void }) {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [perf, setPerf] = useState<number[]>([]);
  /** la réponse choisie, en attente du mini-jeu de timing */
  const [pending, setPending] = useState<string | null>(null);
  // un mini-jeu différent à chaque réponse
  const gameSeed = useMemo(() => Math.floor(Math.random() * 5), []);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState<'me' | 'them' | null>('them');
  const q = iv.questions[i];
  const media = ctx.s.medias[iv.mediaId];
  const jAv = useMemo(() => journalistAvatar(iv.journalist), [iv.journalist]);
  // le ou la journaliste parle pendant que la question s'affiche, puis te regarde
  useEffect(() => {
    if (result) return;
    setSpeaking('them');
    const id = setTimeout(() => setSpeaking(null), 700 + (q?.text.length ?? 60) * 9);
    return () => clearTimeout(id);
  }, [i, result]);
  // le mini-jeu : ta zone dorée dépend de ton éloquence, le curseur va plus vite face à un journaliste hostile
  const odds = q ? deliveryOdds(ctx.s, ctx.pl, ctx.pol, iv.hostility, q.kind) : 0.5;
  const answer = async (aid: string, score: number) => {
    const next = [...answers, aid];
    const nextPerf = [...perf, score];
    setAnswers(next);
    setPerf(nextPerf);
    setPending(null);
    // ta réponse : la caméra passe sur toi un instant
    setSpeaking('me');
    await new Promise((r) => setTimeout(r, 900));
    if (i + 1 < iv.questions.length) setI(i + 1);
    else {
      setBusy(true);
      const r = await dispatch({ t: 'interview', mediaId: iv.mediaId, answers: next, qids: iv.questions.map((x) => x.id), perf: nextPerf });
      setBusy(false);
      setResult(r);
    }
  };
  const chosen = pending ? q.answers.find((a) => a.id === pending) : undefined;
  return (
    <div className="fadein" style={{ maxWidth: 860, margin: '0 auto' }}>
      <div className="row" style={{ marginBottom: 16 }}>
        <div>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>EN DIRECT · {iv.mediaName}</div>
          <h1 style={{ fontSize: 24 }}>{iv.show.charAt(0).toUpperCase() + iv.show.slice(1)}</h1>
          <div className="muted small">Face à {iv.journalist} · {iv.long ? 'Long format' : 'Format court'} · Hostilité {Math.round(iv.hostility * 100)} %</div>
        </div>
        {!result && <span className="chip gold right">Question {i + 1} / {iv.questions.length}</span>}
      </div>
      <Safe>
      <Suspense fallback={<div style={{ height: 280 }} />}>
        <div style={{ marginBottom: 14 }}>
          <StudioScene kind={(media?.kind ?? 'tv') as any} me={ctx.pol.avatar} meColor={ctx.party?.color ?? '#d4af37'} journalist={jAv} mediaColor={leanColor(lean(media?.ideo ?? {}))} mediaName={iv.mediaName} speaking={result ? 'me' : speaking} height={280} />
        </div>
      </Suspense>
      </Safe>
      {!result ? (
        <>
          <div className="card" style={{ marginBottom: 14, fontSize: 18, lineHeight: 1.5, minHeight: 110 }}>
            <div className="tiny muted" style={{ marginBottom: 6 }}>{iv.journalist} :</div>
            <Typing text={q.text} />
          </div>
          {busy && <p className="muted">Fin de l'émission…</p>}
          {!busy && chosen && (
            <div className="card hl fadein" key={'t' + i}>
              <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Ta réponse</div>
              <p style={{ margin: '6px 0 4px' }}><b>{chosen.label}</b> <span className="small muted">{chosen.text}</span></p>
              <MiniGame
                key={'mg' + i}
                kind={gameFor(gameSeed, i)}
                ease={odds}
                pressure={iv.hostility + (q.kind === 'casserole' ? 0.35 : 0)}
                text={chosen.quote ?? chosen.text}
                label="Répondre !"
                onDone={(sc) => answer(chosen.id, sc)}
              />
              <p className="tiny dim" style={{ marginTop: 6 }}>Ton éloquence rend le mini-jeu plus facile ; un journaliste hostile le rend plus dur. Raté, tu bafouilles.</p>
              <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setPending(null)}>← Choisir une autre réponse</button>
            </div>
          )}
          {!busy && !chosen && <div className="row tiny muted" style={{ margin: '0 4px 8px' }}><span>◀ gauche</span><span className="right">droite ▶</span></div>}
          {!busy && !chosen && q.answers.map((a) => (
            <button key={a.id} className="answer" onClick={() => setPending(a.id)}>
              <span className="lean" style={{ background: a.lean !== undefined ? leanColor(a.lean) : '#555' }} />
              <span className="body">
                <b>{a.label}</b>
                <span className="small muted" style={{ display: 'block', marginTop: 3 }}>{a.text}</span>
              </span>
              <span className="fit">
                <span className="chip">{a.tag}</span>
                {a.ideo && q.theme && (() => {
                  const co = coherence(ctx.s, ctx.pl, ctx.pol, q.theme, a.id, a.ideo);
                  if (co.kind === 'constant') return <span className="good" title={co.note}>● ce que tu as déjà dit</span>;
                  if (co.kind === 'volte') return <span className="bad" title={co.note}>● l'inverse de ce que tu as dit</span>;
                  if (co.kind === 'oppose') return <span style={{ color: 'var(--orange)' }} title={co.note}>● à l'opposé de tes idées</span>;
                  return null;
                })()}
              </span>
            </button>
          ))}
        </>
      ) : (
        <div className="fadein">
          <div className="card hl" style={{ marginBottom: 14 }}>
            <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Le titre du lendemain</div>
            <h2 style={{ fontSize: 22, marginTop: 6 }}>{result.data?.headline}</h2>
            <p className="muted" style={{ marginTop: 8 }}>{result.text}</p>
          </div>
          {result.data?.feedback?.map((f: any, k: number) => (
            <div key={k} className="card tight" style={{ marginBottom: 8 }}>
              <div className="row">
                <span style={{ fontSize: 18 }}>{f.success ? '✅' : '❌'}</span>
                <div style={{ flex: 1 }}>
                  <div className="small muted">{f.q}</div>
                  <b>{f.a}</b> — <span className="small">{f.note}</span>
                </div>
                {typeof f.perf === 'number' && <span className={'chip ' + (f.perf >= 0.85 ? 'good' : f.perf >= 0.5 ? 'gold' : 'bad')} title="Ton timing au mini-jeu">{f.perf >= 0.85 ? '🎯 timing parfait' : f.perf >= 0.5 ? '👍 timing bon' : '😬 timing raté'}</span>}
              </div>
            </div>
          ))}
          <button className="btn primary" style={{ marginTop: 10 }} onClick={onClose}>Quitter le plateau</button>
        </div>
      )}
    </div>
  );
}

function Social() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl } = ctx;
  const [platform, setPlatform] = useState('tiktok');
  const [theme, setTheme] = useState(THEMES[0].id);
  // rien n'est choisi d'office : tu publies seulement la position que tu as prise toi-même
  const [stance, setStance] = useState('');
  const [tone, setTone] = useState('punchline');
  const [out, setOut] = useState<string | null>(null);
  const [stats, setStats] = useState<any>(null);
  const th = THEMES.find((t) => t.id === theme)!;
  const week = Math.floor(s.day / 7);
  const used = pl.flags['posts' + week] ?? 0;
  const publish = async () => {
    if (!stance) return;
    const r = await dispatch({ t: 'social', platform, theme, stance, tone });
    setOut(r.text);
    setStats(r.data ?? null);
    if (!r.ok) useGame.getState().notify(r.text);
    else setStance(''); // le prochain post repart de zéro : pas de double publication par erreur
  };
  const feed = useMemo(() => s.feed.slice(0, 60), [s.feed.length, s.feed[0]?.id]);
  return (
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', alignItems: 'start' }}>
      <div className="card col">
        <h3>Nouveau post</h3>
        <p className="tiny muted">3 posts gratuits par semaine ({Math.max(0, 3 - used)} restants), ensuite 1 créneau par post.</p>
        <label className="lbl">Réseau</label>
        <div className="grid g3" style={{ gap: 6 }}>
          {PLATFORMS.map((p) => (
            <button key={p.id} className={'pick' + (platform === p.id ? ' on' : '')} style={{ minHeight: 0, padding: 10, flexDirection: 'column', alignItems: 'flex-start', gap: 2 }} onClick={() => setPlatform(p.id)}>
              <b>{PLAT_ICON[p.id]} {p.name}</b>
              <span className="tiny muted">{p.desc}</span>
            </button>
          ))}
        </div>
        <label className="lbl">Sujet</label>
        <select className="input" value={theme} onChange={(e) => { setTheme(e.target.value); setStance(''); }}>
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <label className="lbl">Ta position</label>
        <select className="input" value={stance} onChange={(e) => setStance(e.target.value)}>
          <option value="" disabled>— Choisis ta position —</option>
          {th.stances.slice().sort((a, b) => lean(a.ideo) - lean(b.ideo)).map((st) => {
            const l = lean(st.ideo);
            return <option key={st.id} value={st.id}>{l < -0.15 ? '◀ ' : l > 0.15 ? '▶ ' : '● '}{st.label}</option>;
          })}
        </select>
        {(() => {
          const st = th.stances.find((x) => x.id === stance);
          if (!st) return <p className="tiny muted">◀ plutôt à gauche · ● au centre · ▶ plutôt à droite</p>;
          const co = coherence(s, pl, ctx.pol, theme, st.id, st.ideo);
          return (
            <div className="pick on" style={{ minHeight: 0, padding: '8px 12px', cursor: 'default' }}>
              <span className="dot" style={{ background: leanColor(lean(st.ideo)) }} />
              <div>
                <div className="small">« {st.quote} »</div>
                {co.kind === 'constant' && <div className="tiny good">● ce que tu as déjà dit</div>}
                {co.kind === 'volte' && <div className="tiny bad">● l'inverse de ce que tu as dit</div>}
                {co.kind === 'oppose' && <div className="tiny" style={{ color: 'var(--orange)' }}>● à l'opposé de tes idées</div>}
              </div>
            </div>
          );
        })()}
        <label className="lbl">Ton</label>
        <div className="row wrap" style={{ gap: 6 }}>
          {TONES.map((t) => (
            <button key={t.id} title={t.desc} className={'btn sm ' + (tone === t.id ? 'primary' : '')} onClick={() => setTone(t.id)}>{t.label}</button>
          ))}
        </div>
        <p className="tiny muted">{TONES.find((t) => t.id === tone)?.desc} Viralité ×{TONES.find((t) => t.id === tone)?.viral} · risque de bad buzz {Math.round((TONES.find((t) => t.id === tone)?.risk ?? 0) * 100)} %</p>
        <button className="btn primary lg" data-confirm disabled={!stance} onClick={publish}>{stance ? 'Publier' : 'Choisis d\'abord ta position'}</button>
        {out && <div className="outcome fadein">{out}</div>}
        {stats && (
          <div className="grid g3 fadein" style={{ gap: 8 }}>
            {[['Vues', stats.views.toLocaleString('fr-FR')], ['Partages', stats.shares.toLocaleString('fr-FR')], ['Commentaires', stats.comments.toLocaleString('fr-FR')], ['Réactions positives', stats.positive + ' %'], ['Nouveaux abonnés', '+' + stats.followersGained.toLocaleString('fr-FR')]].map(([l, v]) => (
              <div key={l} style={{ background: 'var(--bg2)', borderRadius: 8, padding: '6px 10px' }}><div className="tiny muted">{l}</div><b>{v}</b></div>
            ))}
            <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '6px 10px' }}><div className="tiny muted">Catégories touchées</div>{stats.touched.map((x: any) => <div key={x.seg} className={'tiny ' + (x.v >= 0 ? 'good' : 'bad')}>{x.seg.split(',')[0]} {x.v >= 0 ? '+' : ''}{x.v}</div>)}</div>
          </div>
        )}
        <div className="row wrap tiny muted" style={{ gap: 10 }}>{Object.entries(pl.followers ?? {}).map(([k, v]) => <span key={k}>{PLAT_ICON[k]} {(v as number) >= 1e6 ? ((v as number) / 1e6).toFixed(1) + ' M' : Math.round((v as number) / 1000) + ' k'} abonnés</span>)}</div>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}><h3 style={{ margin: 0 }}>Fil d'actualité</h3></div>
        <div style={{ maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' }}>
          {feed.map((p) => (
            <div key={p.id} className={'post' + (p.mine ? ' mine' : '')}>
              <div className="row" style={{ gap: 8 }}>
                <span className="dot" style={{ background: p.color ?? '#555' }} />
                <span className="author">{p.author}</span>
                <span className="handle">{p.handle}</span>
                <span className="right tiny dim">{PLAT_ICON[p.platform] ?? ''} · {fmtDay(s, p.day)}</span>
              </div>
              <p className="small" style={{ marginTop: 4 }}>{p.text}</p>
              <div className="tiny dim" style={{ marginTop: 4 }}>♥ {p.likes.toLocaleString('fr-FR')}</div>
            </div>
          ))}
          {!feed.length && <p className="muted center" style={{ padding: 30 }}>Rien pour l'instant.</p>}
        </div>
      </div>
    </div>
  );
}
