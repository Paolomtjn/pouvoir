import { hoursStepOf } from '../../engine/hours';
import { NEGO_TACTICS } from '../../engine/monde2';
import { useEffect, useState } from 'react';
import { useGame, useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { useUI } from '../uiState';
import { elyseeOn, titreOf } from '../../engine/elysee';
import { Paper } from '../Elysee';

const ICON: Record<string, string> = { elysee: '🏛️', event: '⚡', info: '📄', poll: '📊', interview: '🎙️', debate: '📺', election: '🗳️', social: '📱', chat: '💬', report: '📋', law: '⚖️' };

export default function Inbox() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const showElection = useGame((x) => x.showElection);
  const sel = useUI((x) => x.selMsg);
  const setUI = useUI((x) => x.set);
  const [filter, setFilter] = useState<'all' | 'todo' | 'urgent' | 'info'>('all');
  const [busy, setBusy] = useState(false);
  const [stamp, setStamp] = useState<{ id: string; t: string } | null>(null);
  const { s, pl, pol } = ctx;
  const el = elyseeOn(s, pl);
  const msgs = pl.inbox.filter((m) => filter === 'all' || (filter === 'info' ? !m.choices && m.kind !== 'elysee' : filter === 'urgent' ? m.urgent && !m.resolved && (m.choices || m.kind === 'elysee') : (m.choices || m.kind === 'elysee') && !m.resolved));
  const m = pl.inbox.find((x) => x.id === sel) ?? null;

  useEffect(() => {
    if (m && !m.read && m.kind !== 'election') dispatch({ t: 'read', msgId: m.id });
  }, [m?.id]);

  const choose = async (cid: string) => {
    if (!m || busy) return;
    setBusy(true);
    const r = await dispatch({ t: 'choose', msgId: m.id, choice: cid });
    setBusy(false);
    if (!r.ok && r.text) useGame.getState().notify(r.text);
    else if (el) setStamp({ id: m.id, t: 'SIGNÉ' });
  };
  // « Renvoyer au Premier ministre » : il tranche à ta place (le choix par défaut)
  const renvoi = async () => {
    if (!m || busy) return;
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'renvoi', msgId: m.id });
    setBusy(false);
    if (!r.ok && r.text) useGame.getState().notify(r.text);
    else setStamp({ id: m.id, t: 'MATIGNON' });
  };
  const elOpen = (x: typeof m) => {
    if (!x) return;
    if (x.ref?.tpl === '_conseil') setTab('conseil');
    else setUI({ elyseeOpen: x.id });
  };

  return (
    <div className={'inbox' + (m ? ' has-sel' : '')}>
      <div className="inbox-list">
        {el && <div className="parapheur-h">✒️ Le Parapheur</div>}
        <div className="row" style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
          <button className={'btn sm ' + (filter === 'all' ? 'blue' : 'ghost')} onClick={() => setFilter('all')}>{el ? 'Toutes les notes' : 'Tous'}</button>
          {el && <button className={'btn sm ' + (filter === 'urgent' ? 'blue' : 'ghost')} onClick={() => setFilter('urgent')}>Urgent</button>}
          <button className={'btn sm ' + (filter === 'todo' ? 'blue' : 'ghost')} onClick={() => setFilter('todo')}>{el ? 'À signer' : 'À traiter'}</button>
          {el && <button className={'btn sm ' + (filter === 'info' ? 'blue' : 'ghost')} onClick={() => setFilter('info')}>Pour information</button>}
          <span className="right tiny muted">{pl.inbox.filter((x) => !x.read).length} non lus</span>
        </div>
        {msgs.map((x) => (
          <div key={x.id} className={'msg-item' + (x.id === sel ? ' on' : '') + (!x.read ? ' unread' : '')} onClick={() => setUI({ selMsg: x.id })}>
            <div className="msg-ico" style={x.choices && !x.resolved ? { background: 'rgba(212,175,55,.2)' } : undefined}>{ICON[x.kind] ?? '📄'}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="subj ellipsis">{x.subject}</div>
              <div className="tiny dim ellipsis">{x.from}{x.role ? ' · ' + x.role : ''} · {fmtDay(s, x.day)}</div>
            </div>
            {x.choices && !x.resolved && <span className="dot" style={{ background: 'var(--gold)', marginTop: 6 }} />}
          </div>
        ))}
        {!msgs.length && <p className="muted center" style={{ padding: 30 }}>Rien ici.</p>}
      </div>
      <div className="msg-view">
        {m ? (
          <div className="fadein" key={m.id} style={{ maxWidth: 760 }}>
            <button className="btn sm ghost" style={{ marginBottom: 10 }} onClick={() => setUI({ selMsg: null })}>← Retour</button>
            <Wrap el={el} from={`${m.from}${m.role ? ' · ' + m.role : ''}`} date={`Paris, le ${fmtDay(s, m.day, true)}`} objet={m.subject} fem={pol.gender === 'F'} stamp={stamp?.id === m.id ? stamp.t : null}>
            {!el && <>
            <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>{fmtDay(s, m.day, true)}</div>
            <h2 style={{ fontSize: 24, margin: '6px 0 4px' }}>{m.subject}</h2>
            <div className="muted small" style={{ marginBottom: 18 }}>De : <b style={{ color: 'var(--text)' }}>{m.from}</b>{m.role ? ` — ${m.role}` : ''}</div>
            </>}
            <p className="pre">{el ? m.body.replace(/^Monsieur le Président|^Madame la Présidente/, titreOf(pol)) : m.body}</p>
            {m.kind === 'elysee' && !m.resolved && (
              <button className={'btn lg ' + (el ? 'ink' : 'primary')} style={{ marginTop: 18 }} onClick={() => elOpen(m)}>
                {m.ref?.tpl === '_transition' ? '🗂️ Préparer la passation' : m.ref?.tpl === '_vote' ? '🏛️ Voir le vote' : m.ref?.tpl === '_barometre' ? '📊 Lire le baromètre' : m.ref?.tpl === '_ceremonie' ? '🏛️ Commencer la cérémonie' : m.ref?.tpl === '_conseil' ? (el ? '🪑 Présider le Conseil' : '🪑 Préparer le Conseil') : m.ref?.tpl === '_bilan100' ? '🗞️ Lire l\'édition spéciale' : m.ref?.tpl === '_rdv' ? '🗓️ Y aller' : m.ref?.tpl === '_crise' ? '🚨 Ouvrir la cellule de crise' : m.ref?.tpl === '_pmchoix' ? '🏛️ Choisir le Premier ministre' : '✒ Ouvrir'}
              </button>
            )}
            {m.kind === 'election' && m.ref?.tpl === '_election' && (
              <button className="btn primary lg" style={{ marginTop: 18 }} onClick={() => { showElection(m.ref!.p.idx); dispatch({ t: 'read', msgId: m.id }); }}>🗳️ Voir la soirée électorale</button>
            )}
            {m.kind === 'debate' && !m.resolved && (
              <button className="btn primary lg" style={{ marginTop: 18 }} onClick={() => setTab('debat')}>📺 Aller sur le plateau</button>
            )}
            {m.kind === 'nego' && !m.resolved && <NegoPanel msgId={m.id} />}
            {m.kind === 'hours' && !m.resolved && <HoursPanel msgId={m.id} />}
            {m.choices && !m.resolved && (
              <div style={{ marginTop: 22 }}>
                {m.choices.map((c) => (
                  <button key={c.id} className="choice" disabled={busy || (!!c.cost && pl.creneaux < c.cost)} onClick={() => choose(c.id)} style={c.cost && pl.creneaux < c.cost ? { opacity: 0.45 } : undefined}>
                    <div style={{ flex: 1 }}>
                      <div className="t">{c.label}</div>
                      {c.desc && <div className="tiny muted">{c.desc}</div>}
                    </div>
                    {c.tag && <span className="chip">{c.tag}</span>}
                    {!!c.cost && <span className="chip gold">{c.cost} créneau{c.cost > 1 ? 'x' : ''}</span>}
                    {!!c.money && <span className="chip">{c.money} M€</span>}
                  </button>
                ))}
                {el && !pl.elysee?.cohab && !['_dissolution', '_passation', '_cohabconseil', '_g7duo', '_appel', '_defense', '_affaire', '_an4', '_dauphinchoix', '_relais', '_refperdu', '_demforcee', '_qagrep'].includes(m.ref?.tpl ?? '') && !/Armées|Affaires étrangères|défense/i.test(m.role ?? '') && <button className="btn ghost-ink" style={{ marginTop: 6 }} disabled={busy} onClick={renvoi}>↺ Renvoyer au Premier ministre</button>}
                {m.expires !== undefined && <p className="tiny dim">Sans réponse avant le {fmtDay(s, m.expires)}, {el ? 'le Premier ministre décidera' : 'ton équipe choisira'} à ta place.</p>}
              </div>
            )}
            {m.outcome && (
              <div className="outcome fadein">
                <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 4 }}>{m.kind === 'hours' ? 'Ta journée' : m.kind === 'nego' ? (m.resolved === 'accord' ? 'Accord' : 'Échec') : `Décision : ${m.choices?.find((c) => c.id === m.resolved)?.label}`}</div>
                <p className="pre">{m.outcome}</p>
              </div>
            )}
            </Wrap>
          </div>
        ) : (
          <p className="muted center" style={{ marginTop: 80 }}>Sélectionne un message.</p>
        )}
      </div>
    </div>
  );
}

/** À l'Élysée, chaque message devient une note sur papier à en-tête. */
function Wrap({ el, children, ...p }: { el: boolean; children: React.ReactNode; from: string; date: string; objet: string; fem: boolean; stamp: string | null }) {
  return el ? <Paper className="note-view" {...p}>{children}</Paper> : <>{children}</>;
}

/** 2F-04 · la négociation : offre, tactique, contre-offre, ligne rouge cachée. */
function NegoPanel({ msgId }: { msgId: string }) {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const m = ctx.pl.inbox.find((x) => x.id === msgId)!;
  const n = m.ref!.p as any;
  const [offer, setOffer] = useState(Math.max(10, (n.last ?? 0) + 10));
  const [tactic, setTactic] = useState('compromis');
  const [log, setLog] = useState<string[]>([]);
  const go = async () => {
    const r = await dispatch({ t: 'nego', msgId, offer, tactic });
    setLog((l) => [...l, r.text]);
  };
  return (
    <div className="card hl" style={{ marginTop: 18 }}>
      <div className="row small"><span>Ce que tu concèdes</span><b className="right num gold">{offer}/100</b></div>
      <input type="range" min={0} max={100} value={offer} onChange={(e) => setOffer(+e.target.value)} />
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Rien du tout</span><span>Leur dernière demande : {n.theirs}/100</span><span>Tout</span></div>
      <div className="grid g2" style={{ marginTop: 10 }}>
        {NEGO_TACTICS.map((t) => <button key={t.id} data-noconfirm className={'choice' + (tactic === t.id ? ' on' : '')} onClick={() => setTactic(t.id)}><div><div className="t small">{t.label}</div><div className="tiny muted">{t.desc}</div></div></button>)}
      </div>
      <p className="tiny muted">Patience de l'autre camp : {n.patience} tour(s). Tours joués : {n.rounds}.</p>
      <button className="btn primary" style={{ marginTop: 8 }} onClick={go}>Faire cette offre</button>
      {log.map((l, i) => <p key={i} className="small" style={{ marginTop: 6 }}>• {l}</p>)}
    </div>
  );
}

/** 2E-03 / 2F-03 · la journée heure par heure. */
function HoursPanel({ msgId }: { msgId: string }) {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const m = ctx.pl.inbox.find((x) => x.id === msgId)!;
  const st = hoursStepOf(m);
  const log = (m.ref?.p?.log ?? []) as string[];
  return (
    <div className="card hl" style={{ marginTop: 18 }}>
      {log.map((l, i) => <p key={i} className="tiny muted" style={{ marginBottom: 4 }}>✔ {l}</p>)}
      {st && (
        <>
          <div className="countdown" style={{ fontSize: 34, margin: '6px 0' }}>{st.h}</div>
          <p style={{ marginBottom: 10 }}>{st.t}</p>
          {st.c.map((c) => <button key={c.id} className="choice" onClick={() => dispatch({ t: 'hours', msgId, choice: c.id })}><div className="t">{c.label}</div></button>)}
        </>
      )}
    </div>
  );
}
