import { PactForm } from './Agenda';
import { useEffect, useRef, useState } from 'react';
import { useGame, useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { Tabs } from '../components';

export default function News() {
  const ctx = useMe()!;
  const { s, country } = ctx;
  const [f, setF] = useState<'pays' | 'monde' | 'tout'>('pays');
  const list = s.news.filter((n) => (f === 'tout' ? true : f === 'pays' ? n.countryId === country.id : n.countryId !== country.id)).slice(0, 150);
  return (
    <div className="fadein" style={{ maxWidth: 980 }}>
      <div className="page-title"><h1>Actualités</h1></div>
      <Tabs value={f} onChange={setF} items={[{ id: 'pays', label: country.name }, { id: 'monde', label: 'Monde' }, { id: 'tout', label: 'Tout' }]} />
      <div className="card">
        {list.map((n) => (
          <div key={n.id} className="newsitem">
            <span className="tiny dim" style={{ minWidth: 86 }}>{fmtDay(s, n.day)}</span>
            <span className="src">{n.media ?? s.countries[n.countryId]?.name ?? ''}</span>
            <span style={{ color: n.tone === 'neg' ? '#fca5a5' : n.tone === 'pos' ? '#bbf7d0' : undefined }}>{n.title}</span>
          </div>
        ))}
        {!list.length && <p className="muted">Rien pour l'instant.</p>}
      </div>
    </div>
  );
}

export function Chat() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const { s, pl } = ctx;
  const other = s.players.find((p) => p.id !== pl.id);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  // entre accolades : les navigateurs récents renvoient une promesse ici, et React la prenait pour un nettoyage (écran noir)
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [s.chat.length]);
  const send = async () => {
    if (!text.trim()) return;
    await dispatch({ t: 'chat', text: text.trim() });
    setText('');
  };
  return (
    <div className="fadein" style={{ maxWidth: 820 }}>
      <div className="page-title">
        <div>
          <h1>☎️ Téléphone rouge</h1>
          <div className="sub">Ligne directe avec {other ? `${other.pseudo} (${s.pols[other.polId].name}, ${s.countries[other.countryId].name})` : 'l\'autre joueur'}. Négocie, menace, bluffe.</div>
        </div>
        <button className="btn" onClick={() => setTab('agenda')}>Financement, déstabilisation →</button>
      </div>
      <details className="card" style={{ marginBottom: 12 }}>
        <summary style={{ cursor: 'pointer' }}><b>📜 Rédiger un pacte écrit</b> <span className="tiny muted">— le jeu l'enregistre et repère les trahisons</span></summary>
        <div style={{ marginTop: 10 }}><PactForm /></div>
      </details>
      <div className="card" style={{ height: 'calc(100vh - 260px)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {s.chat.map((m, i) => {
            const mine = m.from === pl.id;
            const who = s.players.find((p) => p.id === m.from);
            return (
              <div key={i} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', margin: '6px 0' }}>
                <div style={{ maxWidth: '72%', padding: '9px 13px', borderRadius: 12, background: mine ? '#1d4ed8' : 'var(--panel2)' }}>
                  <div className="tiny" style={{ opacity: 0.7 }}>{who?.pseudo} · {fmtDay(s, m.day)}</div>
                  {/^\[(ping|réaction)\] /.test(m.text) ? <div style={{ fontSize: 28, lineHeight: 1.1 }}>{m.text.replace(/^\[(ping|réaction)\] /, '')}</div> : <div>{m.text}</div>}
                </div>
              </div>
            );
          })}
          {!s.chat.length && <p className="muted center" style={{ marginTop: 40 }}>Aucun échange pour l'instant.</p>}
          <div ref={end} />
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Ton message…" />
          <button className="btn primary" onClick={send}>Envoyer</button>
        </div>
      </div>
    </div>
  );
}
