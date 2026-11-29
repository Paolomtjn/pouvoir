// Éditeur d'apparence et de style vestimentaire, avec les effets en jeu de chaque choix.
import type { Avatar } from '../engine/types';
import { normAvatar, styleFx } from '../engine/style';
import { BEARDS, GLASSES, HAIR_COLORS, HAIR_STYLES, OUTFITS, OUTFIT_BY_ID, PINS, SITUATIONS, SKIN_TONES, TIE_COLORS, WATCHES, EYE_COLORS, FACE_SHAPES, SHIRT_COLORS, TIE_PATTERNS, BIJOUX } from '../data/style';
import { SEGMENTS } from '../data/france';

const segName = (id: string) => SEGMENTS.find((s) => s.id === id)?.name.split(',')[0] ?? id;

function Swatches({ colors, value, onPick, none }: { colors: string[]; value: number; onPick: (i: number) => void; none?: boolean }) {
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {none && (
        <button onClick={() => onPick(-1)} title="Aucune" style={{ width: 28, height: 28, borderRadius: 7, border: value === -1 ? '2px solid #fff' : '1px solid #444', background: 'repeating-linear-gradient(45deg,#222 0 4px,#444 4px 8px)' }} />
      )}
      {colors.map((c, i) => (
        <button key={i} onClick={() => onPick(i)} style={{ width: 28, height: 28, borderRadius: 7, background: c, border: value === i ? '2px solid #fff' : '1px solid #333' }} />
      ))}
    </div>
  );
}

function Chips<T extends { id: string; name: string }>({ items, value, onPick }: { items: T[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {items.map((it) => (
        <button key={it.id} className={'btn sm ' + (value === it.id ? 'primary' : '')} onClick={() => onPick(it.id)}>{it.name}</button>
      ))}
    </div>
  );
}

export function StyleSummary({ a }: { a: Avatar }) {
  const fx = styleFx(a);
  const o = OUTFIT_BY_ID[normAvatar(a).outfit!];
  const segs = Object.entries(fx.seg).filter(([, v]) => v !== 0).sort((x, y) => y[1] - x[1]);
  return (
    <div className="small">
      <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
        {fx.words.slice(0, 4).map((w) => <span key={w} className="chip gold">« {w} »</span>)}
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className={'chip ' + (fx.cred >= 0 ? 'green' : 'red')}>Crédibilité {fx.cred >= 0 ? '+' : ''}{fx.cred}</span>
        <span className={'chip ' + (fx.stature >= 0 ? 'green' : 'red')}>Stature {fx.stature >= 0 ? '+' : ''}{fx.stature}</span>
        {segs.map(([k, v]) => <span key={k} className={'chip ' + (v > 0 ? 'green' : 'red')}>{segName(k)} {v > 0 ? '+' : ''}{v}</span>)}
      </div>
      {o && (
        <p className="tiny muted" style={{ marginTop: 8 }}>
          {o.fits.length > 0 && <>Atout : {o.fits.map((f) => SITUATIONS[f]).join(', ')}. </>}
          {o.clash.length > 0 && <>Handicap : {o.clash.map((f) => SITUATIONS[f]).join(', ')}.</>}
        </p>
      )}
    </div>
  );
}

export default function StyleEditor({ value, onChange, outfitOnly = false }: { value: Avatar; onChange: (a: Avatar) => void; outfitOnly?: boolean }) {
  const a = normAvatar(value);
  const set = (p: Partial<Avatar>) => onChange({ ...a, ...p });
  const o = OUTFIT_BY_ID[a.outfit!] ?? OUTFITS[0];
  return (
    <div className="col" style={{ gap: 12 }}>
      {!outfitOnly && (
        <>
          <div><label className="lbl">Peau</label><Swatches colors={SKIN_TONES} value={a.skin} onPick={(i) => set({ skin: Math.max(0, i) })} /></div>
          <div><label className="lbl">Visage</label><Chips items={FACE_SHAPES} value={String(a.face)} onPick={(id) => set({ face: +id })} /></div>
          <div><label className="lbl">Carrure</label><Chips items={[{ id: '0', name: 'Mince' }, { id: '1', name: 'Moyenne' }, { id: '2', name: 'Forte' }]} value={String(a.build ?? 1)} onPick={(id) => set({ build: +id })} /></div>
          <div><label className="lbl">Yeux</label><Swatches colors={EYE_COLORS} value={a.eyeColor ?? 1} onPick={(i) => set({ eyeColor: Math.max(0, i) })} /></div>
          <div className="grid g2" style={{ gap: 10 }}>
            {([['nose', 'Nez', ['Petit', 'Normal', 'Long', 'Large']], ['eyeSize', 'Yeux', ['Petits', 'Normaux', 'Grands']], ['lips', 'Lèvres', ['Fines', 'Normales', 'Pleines']], ['smile', 'Expression', ['Sérieux', 'Léger sourire', 'Grand sourire']], ['cheeks', 'Joues', ['Creuses', 'Normales', 'Pleines']], ['chin', 'Menton', ['Discret', 'Normal', 'Marqué']], ['ears', 'Oreilles', ['Petites', 'Normales', 'Grandes']], ['browArch', 'Forme des sourcils', ['Droits', 'Arqués', 'Froncés']], ['hairVolume', 'Volume des cheveux', ['Plaqués', 'Normal', 'Volumineux']]] as const).map(([k, l, opts]) => (
              <div key={k}><label className="lbl">{l}</label><Chips items={opts.map((n, i) => ({ id: String(i), name: n }))} value={String((a as any)[k] ?? (k === 'smile' || k === 'browArch' ? 0 : 1))} onPick={(id) => set({ [k]: +id } as Partial<Avatar>)} /></div>
            ))}
            <div><label className="lbl">Tempes grises</label><Chips items={[{ id: '0', name: 'Non' }, { id: '0.5', name: 'Un peu' }, { id: '1', name: 'Oui' }]} value={String(a.temples ?? 0)} onPick={(id) => set({ temples: +id })} /></div>
          </div>
          <div><label className="lbl">Sourcils</label><Chips items={[{ id: '0', name: 'Fins' }, { id: '1', name: 'Normaux' }, { id: '2', name: 'Épais' }]} value={String(a.brows ?? 1)} onPick={(id) => set({ brows: +id })} /></div>
          <div><label className="lbl">Coiffure</label><Chips items={HAIR_STYLES} value={a.hairStyle!} onPick={(id) => set({ hairStyle: id })} /></div>
          <div><label className="lbl">Couleur des cheveux</label><Swatches colors={HAIR_COLORS} value={a.hairColor} onPick={(i) => set({ hairColor: Math.max(0, i) })} /></div>
          <div><label className="lbl">Barbe</label><Chips items={BEARDS} value={a.beardStyle!} onPick={(id) => set({ beardStyle: id, beard: id !== 'aucune' })} /></div>
          <div><label className="lbl">Lunettes</label><Chips items={GLASSES} value={a.glassesStyle!} onPick={(id) => set({ glassesStyle: id, glasses: id !== 'aucune' })} /></div>
        </>
      )}
      <div>
        <label className="lbl">Style vestimentaire</label>
        <div className="col" style={{ gap: 6 }}>
          {OUTFITS.map((x) => (
            <button key={x.id} className={'pick' + (a.outfit === x.id ? ' on' : '')} style={{ minHeight: 0, padding: '8px 12px', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }} onClick={() => set({ outfit: x.id, tie: x.tie ? (a.tie ?? -1) >= 0 ? a.tie : 0 : -1, suit: a.suit % x.colors.length })}>
              <b className="small">{x.name}</b>
              <span className="tiny muted">{x.desc}</span>
            </button>
          ))}
        </div>
      </div>
      <div><label className="lbl">Couleur de la tenue</label><Swatches colors={o.colors} value={a.suit % o.colors.length} onPick={(i) => set({ suit: Math.max(0, i) })} /></div>
      {['costume', 'costume_ouvert', 'pull_chemise', 'doudoune'].includes(o.id) && <div><label className="lbl">Chemise</label><Swatches colors={SHIRT_COLORS} value={a.shirt ?? 0} onPick={(i) => set({ shirt: Math.max(0, i) })} /></div>}
      {o.tie && <div><label className="lbl">Cravate</label><Swatches colors={TIE_COLORS} value={a.tie ?? -1} onPick={(i) => set({ tie: i })} none /></div>}
      {o.tie && (a.tie ?? -1) >= 0 && <div><label className="lbl">Motif de la cravate</label><Chips items={TIE_PATTERNS} value={a.tiePattern ?? 'uni'} onPick={(id) => set({ tiePattern: id })} /></div>}
      {['costume', 'costume_ouvert'].includes(o.id) && <div><label className="lbl">Pochette</label><Chips items={[{ id: 'non', name: 'Sans' }, { id: 'oui', name: 'Avec' }]} value={a.pocket ? 'oui' : 'non'} onPick={(id) => set({ pocket: id === 'oui' })} /></div>}
      {['tailleur', 'robe', 'blouse', 'costume_ouvert'].includes(o.id) && <div><label className="lbl">Bijou</label><Chips items={BIJOUX} value={a.bijou ?? 'aucun'} onPick={(id) => set({ bijou: id })} /></div>}
      <div><label className="lbl">Pin's</label><Chips items={PINS} value={a.pin!} onPick={(id) => set({ pin: id })} /></div>
      <div><label className="lbl">Montre</label><Chips items={WATCHES} value={a.watch!} onPick={(id) => set({ watch: id })} /></div>
      <div className="card tight" style={{ background: 'var(--bg2)' }}>
        <label className="lbl">Effets de ton style en jeu</label>
        <StyleSummary a={a} />
      </div>
    </div>
  );
}
