// « Mes parties » : le centre des sauvegardes, comme dans un vrai jeu. Chaque partie a sa propre sauvegarde
// (automatique) ; on reprend, on met une copie de côté, on supprime. Une nouvelle partie n'écrase jamais les autres.
import { useEffect, useState } from 'react';
import { useGame, listGames, loadGame, deleteGame, copyCurrentGame, importSave, type GameMeta } from '../store';
import { Portrait } from './components';

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'à l\'instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'hier';
  if (d < 30) return `il y a ${d} jours`;
  return new Date(t).toLocaleDateString('fr-FR');
}

export default function SaveCenter({ inGame = false }: { inGame?: boolean }) {
  const [games, setGames] = useState<GameMeta[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const current = useGame((x) => x.s?.saveId);
  const role = useGame((x) => x.role);
  const notify = useGame((x) => x.notify);
  const refresh = () => listGames().then(setGames).catch(() => setGames([]));
  useEffect(() => {
    // la partie en cours est sauvegardée d'abord, pour que la liste soit à jour
    if (inGame) useGame.getState().save();
    setTimeout(refresh, inGame ? 400 : 0);
  }, []);
  return (
    <div className="savecenter">
      {inGame && role !== 'client' && (
        <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
          <button className="btn sm" onClick={async () => { await copyCurrentGame(); notify('Une copie de ta partie est rangée dans « Mes parties ».'); refresh(); }}>📌 Mettre une copie de côté</button>
          <span className="tiny muted">Ta partie se sauvegarde toute seule ; une copie te permet de revenir à ce moment-là plus tard.</span>
        </div>
      )}
      {games === null && <p className="muted small">Chargement de tes parties…</p>}
      {games && !games.length && <p className="muted small">Aucune partie pour l'instant. Lance une nouvelle partie : elle apparaîtra ici automatiquement.</p>}
      <div className="col" style={{ gap: 8 }}>
        {games?.map((g) => (
          <div key={g.id} className={'save-card' + (g.id === current ? ' on' : '')}>
            {g.avatar ? <Portrait a={g.avatar} size={52} bg={g.partyColor ?? '#2a3550'} /> : <div style={{ width: 52 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                <b className="ellipsis">{g.name}</b>
                {g.id === current && <span className="chip gold">En cours</span>}
                {g.copy && <span className="chip">📌 Copie</span>}
                <span className="chip">{g.mode === 'hotseat' ? '👥 À deux, même appareil' : g.online ? '🌍 En ligne' : '👤 Solo'}</span>
              </div>
              <div className="tiny muted" style={{ marginTop: 3 }}>
                {g.party ? <><span className="dot" style={{ background: g.partyColor }} /> {g.party} · </> : null}{g.country} · {g.date} · joué {ago(g.savedAt)}
              </div>
            </div>
            {confirm === g.id ? (
              <div className="row" style={{ gap: 6 }}>
                <span className="tiny" style={{ color: '#fca5a5' }}>Supprimer pour de bon ?</span>
                <button className="btn sm danger" onClick={async () => { await deleteGame(g.id); setConfirm(null); refresh(); }}>Oui</button>
                <button className="btn sm ghost" onClick={() => setConfirm(null)}>Non</button>
              </div>
            ) : (
              <div className="row" style={{ gap: 6 }}>
                {g.id !== current && <button className="btn sm primary" onClick={() => loadGame(g.id)}>▶ Jouer</button>}
                <button className="btn sm ghost" aria-label={`Supprimer ${g.name}`} title="Supprimer" onClick={() => setConfirm(g.id)}>🗑</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <label className="btn sm ghost" style={{ marginTop: 10 }}>📂 Ouvrir un fichier de sauvegarde<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importSave(f); } catch { setErr('Ce fichier n\'est pas une sauvegarde de Pouvoir.'); } }} /></label>
      {err && <p className="tiny bad">{err}</p>}
    </div>
  );
}
