// L'écran de la primaire de la droite et du centre : lancer, parlementer avec les personnalités, débattre, voter.
import { useMemo, useState } from 'react';
import { useGame, useMe } from '../../store';
import { primaireOf, primairePossible, PRIM_ARGS, debateDays, debateQuestions, candidats, type Primaire as PrimT, type PrimPerson } from '../../engine/primaire';
import { fmtDay } from '../../engine/core';
import { PolPortrait } from '../components';
import { MiniGame, gameFor } from '../MiniGames';

const ST: Record<PrimPerson['st'], [string, string]> = {
  contact: ['Pas encore contacté·e', ''],
  reflexion: ['Réfléchit', 'gold'],
  oui: ['✅ Candidat·e', 'good'],
  soutien: ['🤝 Te soutient', 'good'],
  non: ['❌ Refuse', 'bad'],
  condition: ['⚠️ Pose une condition', 'gold'],
};
const mood = (v: number) => (v >= 60 ? 'Très tenté·e' : v >= 40 ? 'Hésite' : v >= 22 ? 'Réticent·e' : 'Hostile');
const pct = (v: number) => v.toFixed(1).replace('.', ',') + ' %';

export default function Primaire() {
  const { s, pl } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const notify = useGame((x) => x.notify);
  const pr = primaireOf(s);
  const [talk, setTalk] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [debat, setDebat] = useState<number | null>(null);
  const possible = primairePossible(s, pl);
  const act = async (a: any) => {
    const r = await dispatch({ t: 'primaire', ...a });
    setLast(r.text);
    if (!r.ok) notify(r.text);
    return r;
  };
  const mine = pr && pr.by === pl.id;

  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Primaire de la droite et du centre</h1>
          <div className="sub">Départager les candidats de ton camp avant la présidentielle, comme en 2016 : un seul candidat, et tout le monde derrière.</div>
        </div>
      </div>

      {(!pr || pr.status === 'annulee') && (
        <>
          {pr?.status === 'annulee' && <div className="card" style={{ marginBottom: 14 }}>La primaire n'a pas eu lieu : personne n'a accepté d'y aller.</div>}
          <div className="card" style={{ marginBottom: 14 }}>
            <h3>Comment ça marche</h3>
            <p className="small">En 2016, plus de 4 millions d'électeurs avaient départagé les candidats de la droite et du centre : deux euros par vote, une charte des valeurs à signer, trois débats télévisés et deux tours. Chaque candidat s'engage à soutenir le vainqueur.</p>
            <p className="small muted" style={{ marginTop: 6 }}>Toi, tu organises : tu choisis les règles, puis tu dois convaincre les personnalités de venir. Elles ne disent pas oui toutes seules : il faudra parlementer, faire des promesses… ou mettre la pression.</p>
          </div>
          {possible.ok ? (
            <div className="card">
              <h3>Quel format ?</h3>
              <button className="choice" onClick={() => act({ op: 'lancer', format: 'ouverte' })}>
                <div><div className="t">🗳️ Primaire ouverte à tous</div><div className="small muted">2 € et la signature de la charte : tous les électeurs peuvent voter. Les personnalités populaires y sont favorisées, et les favoris préfèrent ce format.</div></div>
              </button>
              <button className="choice" onClick={() => act({ op: 'lancer', format: 'fermee' })}>
                <div><div className="t">🎟️ Primaire des adhérents</div><div className="small muted">Seuls les adhérents des partis votent : l'appareil et les militants, plus à droite, décident. Les gens de réseau y sont favorisés.</div></div>
              </button>
              <p className="tiny muted">Lancer la primaire prend ton activité du jour. Le premier tour a lieu environ cinq semaines plus tard.</p>
            </div>
          ) : (
            <div className="card muted small">{possible.why}</div>
          )}
        </>
      )}

      {pr && pr.status !== 'annulee' && (
        <>
          <div className="row wrap" style={{ gap: 6, marginBottom: 14 }}>
            <span className="chip gold">{pr.format === 'ouverte' ? '🗳️ Primaire ouverte' : '🎟️ Primaire des adhérents'}</span>
            <span className="chip">Organisée par {s.pols[pr.host].name}</span>
            {pr.status === 'invitations' && <span className="chip">Candidatures jusqu'au {fmtDay(s, pr.round1 - 14)} (J-{Math.max(0, pr.round1 - 14 - s.day)})</span>}
            <span className="chip">1er tour : {fmtDay(s, pr.round1)}</span>
            <span className="chip">2nd tour : {fmtDay(s, pr.round2)}</span>
          </div>
          {last && <div className="card hl fadein" style={{ marginBottom: 14 }}>{last}</div>}

          {pr.status === 'invitations' && (
            <>
              <p className="small muted" style={{ marginBottom: 10 }}>Parlemente avec chaque personnalité, une fois par jour au plus. Plus tu insistes, plus c'est dur ; un même argument ne marche pas deux fois. Les promesses en sous-main 🤫 sont efficaces… mais elles peuvent fuiter dans la presse.</p>
              <div className="grid g2">
                {Object.entries(pr.people).map(([id, pe]) => (
                  <Person key={id} s={s} id={id} pe={pe} pr={pr} mine={!!mine} open={talk === id} onOpen={() => setTalk(talk === id ? null : id)} act={act} />
                ))}
              </div>
            </>
          )}

          {pr.status !== 'invitations' && (
            <div className="card" style={{ marginBottom: 14 }}>
              <h3>Les candidats</h3>
              <div className="row wrap" style={{ gap: 14 }}>
                {candidats(pr).map((id) => (
                  <div key={id} className="row" style={{ gap: 8 }}>
                    <PolPortrait s={s} p={s.pols[id]} size={40} />
                    <div><b className="small">{s.pols[id].name}</b><div className="tiny muted">{s.parties[s.pols[id].partyId ?? '']?.short ?? ''}{pr.r1?.[id] !== undefined ? ` · 1er tour ${pct(pr.r1[id])}` : ''}{pr.r2?.[id] !== undefined ? ` · 2nd tour ${pct(pr.r2[id])}` : ''}</div></div>
                  </div>
                ))}
              </div>
              {Object.entries(pr.people).filter(([, p]) => p.st === 'soutien').length > 0 && <p className="tiny muted" style={{ marginTop: 8 }}>Te soutiennent : {Object.entries(pr.people).filter(([, p]) => p.st === 'soutien').map(([id]) => s.pols[id].name).join(', ')}</p>}
            </div>
          )}

          {pr.status === 'campagne' && mine && (
            <div className="card" style={{ marginBottom: 14 }}>
              <h3>Les débats télévisés</h3>
              {debateDays(pr).map((d, n) => (
                <div key={n} className="li small">
                  <span style={{ flex: 1 }}>📺 Débat n°{n + 1} · {fmtDay(s, d, true)}</span>
                  {pr.debates.includes(n) ? <span className="chip good">✓ joué</span> : s.day >= d ? <button className="btn sm primary" onClick={() => setDebat(n)}>C'est ce soir : y aller</button> : <span className="chip">dans {d - s.day} j</span>}
                </div>
              ))}
              {debat !== null && <DebatePrimaire pr={pr} n={debat} onDone={async (answers, perf) => { setDebat(null); await act({ op: 'debat', n: debat, answers, perf }); }} />}
            </div>
          )}

          {pr.status === 'tour2' && <div className="card hl" style={{ marginBottom: 14 }}>Personne n'a dépassé 50 % : second tour le {fmtDay(s, pr.round2, true)}.</div>}

          {pr.r1 && (
            <div className="card" style={{ marginBottom: 14 }}>
              <h3>Résultats</h3>
              <Results s={s} title={`1er tour · ${(pr.t1 ?? 0).toLocaleString('fr-FR')} votants`} r={pr.r1} />
              {pr.r2 && <Results s={s} title={`2nd tour · ${(pr.t2 ?? 0).toLocaleString('fr-FR')} votants`} r={pr.r2} />}
              {pr.winner && <p style={{ marginTop: 10 }}><b className="gold">{s.pols[pr.winner].name}</b> est le candidat ou la candidate de la droite et du centre.</p>}
              {pr.rallied && Object.keys(pr.rallied).filter((id) => id !== pr.winner).map((id) => <p key={id} className="tiny" style={{ marginTop: 3 }}>{s.pols[id].name} : {pr.rallied![id] ? '✅ se rallie' : '❌ conteste et reste candidat·e'}</p>)}
            </div>
          )}

          {pr.log.length > 0 && (
            <div className="card">
              <h3>Ce qui s'est dit</h3>
              {pr.log.slice(0, 12).map((l, i) => <p key={i} className="tiny" style={{ marginTop: 3 }}><span className="muted">{fmtDay(s, l.day)}</span> · {l.text}</p>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Person({ s, id, pe, pr, mine, open, onOpen, act }: { s: any; id: string; pe: PrimPerson; pr: PrimT; mine: boolean; open: boolean; onOpen: () => void; act: (a: any) => Promise<any> }) {
  const p = s.pols[id];
  const party = s.parties[p.partyId ?? ''];
  const [label, cls] = ST[pe.st];
  const decided = ['oui', 'non', 'soutien'].includes(pe.st);
  const today = pe.last === s.day;
  return (
    <div className={'card' + (open ? ' hl' : '')}>
      <div className="row" style={{ gap: 10 }}>
        <PolPortrait s={s} p={p} size={46} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{p.name}</b>
          <div className="tiny muted">{party?.short ?? ''} · {p.role}</div>
        </div>
        <span className={'chip ' + cls}>{label}</span>
      </div>
      {pe.talks > 0 && !decided && (
        <div style={{ marginTop: 8 }}>
          <div className="row tiny"><span className="muted">Intérêt pour ta primaire</span><b className="right">{mood(pe.interest)}</b></div>
          <div className="bar" style={{ height: 6, marginTop: 3 }}><i style={{ width: pe.interest + '%', background: pe.interest >= 60 ? 'var(--green)' : pe.interest >= 35 ? 'var(--gold)' : 'var(--red)' }} /></div>
        </div>
      )}
      {pe.quote && <p className="small" style={{ marginTop: 8, fontStyle: 'italic' }}>{pe.quote}</p>}
      {mine && pe.st === 'condition' && (
        <div style={{ marginTop: 8 }}>
          <button className="choice" onClick={() => act({ op: 'condition', polId: id, accept: true })}><div className="t">Accepter : primaire {pe.cond === 'ouverte' ? 'ouverte à tous' : 'des adhérents'}</div></button>
          <button className="choice" onClick={() => act({ op: 'condition', polId: id, accept: false })}><div className="t">Refuser sa condition</div></button>
        </div>
      )}
      {mine && !decided && pe.st !== 'condition' && (
        <button className="btn sm block" style={{ marginTop: 10 }} disabled={today} onClick={onOpen}>{today ? 'Déjà parlé aujourd\'hui : rappelle demain' : open ? 'Fermer' : '🗣️ Parlementer'}</button>
      )}
      {open && !today && !decided && (
        <div style={{ marginTop: 10 }}>
          {(['argument', 'secret', 'pression'] as const).map((cat) => (
            <div key={cat}>
              <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em', margin: '8px 0 4px' }}>{cat === 'argument' ? 'Convaincre' : cat === 'secret' ? 'En sous-main 🤫' : 'Mettre la pression 😤'}</div>
              {PRIM_ARGS.filter((a) => a.cat === cat).map((a) => (
                <button key={a.id} className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'parler', polId: id, arg: a.id })}>
                  <div className="small t">{a.label}{(pe as any)['used_' + a.id] ? <span className="tiny muted"> · déjà dit</span> : null}</div>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Results({ s, title, r }: { s: any; title: string; r: Record<string, number> }) {
  const rows = Object.entries(r).sort((a, b) => b[1] - a[1]);
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="tiny muted" style={{ marginBottom: 4 }}>{title}</div>
      {rows.map(([id, v]) => (
        <div key={id} className="stat"><span className="muted">{s.pols[id].name}</span><div className="bar"><i style={{ width: v + '%', background: s.parties[s.pols[id].partyId ?? '']?.color ?? 'var(--gold)' }} /></div><b className="num">{pct(v)}</b></div>
      ))}
    </div>
  );
}

/** Un débat de la primaire : trois questions, une réponse chacune, puis le mini-jeu pour la dire bien. */
function DebatePrimaire({ pr, n, onDone }: { pr: PrimT; n: number; onDone: (answers: string[], perf: number[]) => void }) {
  const { s, pl } = useMe()!;
  const qs = useMemo(() => debateQuestions(pr, n), [pr.launched, n]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [perf, setPerf] = useState<number[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [seed] = useState(() => Math.floor(Math.random() * 3));
  const q = qs[i];
  if (!q) return null;
  const me = s.pols[pl.polId];
  return (
    <div className="card hl fadein" style={{ marginTop: 10 }}>
      <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Débat n°{n + 1} · question {i + 1} / {qs.length}</div>
      <p style={{ margin: '8px 0', fontSize: 17 }}>{q.q}</p>
      {!pending ? (
        q.r.map((r) => (
          <button key={r.id} className="choice" onClick={() => setPending(r.id)}><div className="t small">{r.l}</div></button>
        ))
      ) : (
        <>
          <p className="small muted">{q.r.find((r) => r.id === pending)?.l}</p>
          <MiniGame
            key={'pd' + i}
            kind={gameFor(seed, i)}
            ease={me.stats.eloquence / 100}
            pressure={0.25}
            label="Répondre !"
            onDone={(sc) => {
              const a2 = [...answers, pending];
              const p2 = [...perf, sc];
              setAnswers(a2);
              setPerf(p2);
              setPending(null);
              if (i + 1 >= qs.length) onDone(a2, p2);
              else setI(i + 1);
            }}
          />
        </>
      )}
    </div>
  );
}
