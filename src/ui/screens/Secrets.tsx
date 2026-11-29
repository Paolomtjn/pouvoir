// « Mes secrets » (Y-04) : tout ce que tu as accepté, qui est au courant, et le risque de chaque affaire.
import { useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { BALANCE } from '../../data/balance';
import { Bar } from '../components';

const STAGE: Record<string, { t: string; c: string }> = {
  cache: { t: 'Caché', c: 'chip' },
  article: { t: 'Sorti dans la presse', c: 'chip red' },
  enquete: { t: 'Enquête en cours', c: 'chip red' },
  proces: { t: 'Procès', c: 'chip red' },
  clos: { t: 'Clos', c: 'chip green' },
};
const LEVEL = ['', 'Polémique', 'Polémique sérieuse', 'Mise en examen possible', 'Inéligibilité possible', 'Prison possible'];

export default function Secrets() {
  const ctx = useMe()!;
  const { s, pl, pol } = ctx;
  const all = pl.secrets ?? [];
  const secrets = all.filter((k) => !k.gris);
  const gris = all.filter((k) => k.gris);
  const other = s.players.find((p) => p.id !== pl.id);
  const hacked = !!other && (pl.hackUntil ?? 0) >= s.day;
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>🤫 Mes secrets</h1>
          <div className="sub">Ce dossier n'existe que pour toi. Plus il y a de complices, plus ça risque de fuiter.</div>
        </div>
      </div>
      {hacked && other && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>💻 Boîte de réception piratée de {s.pols[other.polId].name} (jusqu'au {fmtDay(s, pl.hackUntil!)})</h3>
          {other.inbox.slice(0, 14).map((m) => (
            <div key={m.id} className="li small">
              <span className="tiny dim" style={{ minWidth: 80 }}>{fmtDay(s, m.day)}</span>
              <b className="ellipsis">{m.subject}</b>
              <span className="muted right tiny">{m.resolved && m.choices ? `→ ${m.choices.find((c) => c.id === m.resolved)?.label ?? ''}` : m.from}</span>
            </div>
          ))}
        </div>
      )}
      <div className="card" style={{ marginBottom: 14 }}>
        <h3>Les affaires de ta carrière ({secrets.length})</h3>
        {secrets.map((k) => {
          const avg = k.accomplices.length ? k.accomplices.reduce((x, a) => x + a.loyalty, 0) / k.accomplices.length : 80;
          const monthly = (BALANCE.secretLeakBase[k.level] ?? 0.02) * (1 + 0.35 * k.accomplices.length) * (1.6 - avg / 100);
          const yearRisk = Math.round((1 - Math.pow(1 - monthly, 12)) * 100);
          return (
            <div key={k.id} className="card tight" style={{ marginBottom: 10, background: 'var(--bg2)' }}>
              <div className="row">
                <b>{k.label}</b>
                <span className={STAGE[k.stage].c + ' right'}>{STAGE[k.stage].t}</span>
              </div>
              <div className="tiny muted" style={{ margin: '4px 0 8px' }}>Depuis le {fmtDay(s, k.day)} · Gravité : {'●'.repeat(k.level)}{'○'.repeat(5 - k.level)} ({LEVEL[k.level]}){k.outcome ? ` · ${k.outcome}` : ''}{k.next && k.stage !== 'clos' ? ` · prochaine étape vers le ${fmtDay(s, k.next)}` : ''}</div>
              {k.stage === 'cache' && (
                <div className="stat" style={{ gridTemplateColumns: '170px 1fr 44px' }}>
                  <span className="muted small">Risque de fuite sur un an</span>
                  <Bar v={yearRisk} color={yearRisk > 40 ? 'var(--red)' : 'var(--orange)'} />
                  <b>{yearRisk} %</b>
                </div>
              )}
              {k.accomplices.length > 0 && (
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  {k.accomplices.map((a, i) => <span key={i} className={'chip ' + (a.loyalty < 45 ? 'red' : '')}>{a.name} ({a.role}) · loyauté {Math.round(a.loyalty)}</span>)}
                </div>
              )}
            </div>
          );
        })}
        {!secrets.length && <p className="muted small">Aucune affaire. Pour l'instant, tu es propre. Les offres illégales arrivent dans ta boîte de réception : à toi de voir.</p>}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3>Pas illégal, mais… ({gris.length})</h3>
        <p className="tiny muted" style={{ marginBottom: 8 }}>La zone grise : rien qui t'enverra devant un juge, mais si ça sort, ton image prend un coup.</p>
        {gris.map((k) => <div key={k.id} className="li small"><span>{k.stage === 'cache' ? '🤐' : '📰'}</span><span style={{ flex: 1 }}>{k.label}</span><span className="tiny muted">{k.stage === 'cache' ? 'personne ne sait' : 'c\'est sorti'} · {fmtDay(s, k.day)}</span></div>)}
        {!gris.length && <p className="muted small">Rien dans la zone grise.</p>}
      </div>
      <div className="card">
        <h3>Les casseroles de ton passé</h3>
        {pol.skeletons.map((k) => (
          <div key={k.id} className="li small">
            <span>{k.exposed ? '🔥' : '🤫'}</span>
            <span className={k.exposed ? '' : 'muted'}>{k.label}</span>
            <span className="right tiny">{'●'.repeat(k.severity)}</span>
          </div>
        ))}
        {!pol.skeletons.length && <p className="muted small">Rien dans ton passé.</p>}
      </div>
    </div>
  );
}
