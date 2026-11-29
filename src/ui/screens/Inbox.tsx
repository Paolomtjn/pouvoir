import { useEffect, useState } from 'react';
import { useGame, useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { useUI } from '../uiState';

const ICON: Record<string, string> = { event: '⚡', info: '📄', poll: '📊', interview: '🎙️', debate: '📺', election: '🗳️', social: '📱', chat: '💬', report: '📋', law: '⚖️' };

export default function Inbox() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const showElection = useGame((x) => x.showElection);
  const sel = useUI((x) => x.selMsg);
  const setUI = useUI((x) => x.set);
  const [filter, setFilter] = useState<'all' | 'todo'>('all');
  const [busy, setBusy] = useState(false);
  const { s, pl } = ctx;
  const msgs = pl.inbox.filter((m) => filter === 'all' || (m.choices && !m.resolved));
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
  };

  return (
    <div className={'inbox' + (m ? ' has-sel' : '')}>
      <div className="inbox-list">
        <div className="row" style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
          <button className={'btn sm ' + (filter === 'all' ? 'blue' : 'ghost')} onClick={() => setFilter('all')}>Tous</button>
          <button className={'btn sm ' + (filter === 'todo' ? 'blue' : 'ghost')} onClick={() => setFilter('todo')}>À traiter</button>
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
            <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>{fmtDay(s, m.day, true)}</div>
            <h2 style={{ fontSize: 24, margin: '6px 0 4px' }}>{m.subject}</h2>
            <div className="muted small" style={{ marginBottom: 18 }}>De : <b style={{ color: 'var(--text)' }}>{m.from}</b>{m.role ? ` — ${m.role}` : ''}</div>
            <p className="pre">{m.body}</p>
            {m.kind === 'election' && m.ref?.tpl === '_election' && (
              <button className="btn primary lg" style={{ marginTop: 18 }} onClick={() => { showElection(m.ref!.p.idx); dispatch({ t: 'read', msgId: m.id }); }}>🗳️ Voir la soirée électorale</button>
            )}
            {m.kind === 'debate' && !m.resolved && (
              <button className="btn primary lg" style={{ marginTop: 18 }} onClick={() => setTab('debat')}>📺 Aller sur le plateau</button>
            )}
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
                {m.expires !== undefined && <p className="tiny dim">Sans réponse avant le {fmtDay(s, m.expires)}, ton équipe choisira à ta place.</p>}
              </div>
            )}
            {m.outcome && (
              <div className="outcome fadein">
                <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 4 }}>Décision : {m.choices?.find((c) => c.id === m.resolved)?.label}</div>
                <p>{m.outcome}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="muted center" style={{ marginTop: 80 }}>Sélectionne un message.</p>
        )}
      </div>
    </div>
  );
}
