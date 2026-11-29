// Parlement et gouvernement (tome 1, lot suivant) : députés un par un (L-13), questions au gouvernement (L-17, C-12),
// budget voté à temps (L-18), gouvernement qui tombe (M-05), budget de chaque ministère (M-11), dette et taux (M-12, A-29),
// bilans à date fixe (2E-06), présidents IA qui gouvernent (2J-01) et opposition IA qui harcèle (2J-09), ministre (C-13).
import type { Chamber, GameState, Player, Choice, Country, Government } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { Rng, clamp, hashStr } from './rng';
import { dist } from './ideology';
import { R, addNews, nudge, sendMsg, isHeadOfState, dateOf, playerOfPol, cohabPM } from './core';
import { genName } from './names';
import { DEPTS } from '../data/departements';
import { LAWS, LAW_BY_ID } from '../data/laws';
import { voteChamber, applyLaw, majorityParties, sessionOf, mods } from './politics';
import { bump } from './vie';
import { onAppoint } from './rel';

/** 2B-07 : branché par roles2.ts (les lobbyistes pèsent sur l'agenda du gouvernement géré par l'ordinateur). */
export const LOBBY_HOOK: { pick?: (s: GameState, pool: { id: string }[]) => { pick?: string; removed: Set<string> }; blocked?: (s: GameState, id: string) => void; on?: (s: GameState, id: string, ok: boolean) => void } = {};

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });

// ---------- L-13 · Les députés un par un ----------
export interface Depute { id: string; name: string; groupId: string; circo: string; rebel: number; trait: string }
const TRAITS = ['discipliné·e', 'frondeur·se', 'ambitieux·se', 'discret·e', 'tribun·e', 'spécialiste du budget', 'élu·e de terrain', 'bavard·e'];
const cache = new WeakMap<Chamber, Depute[]>();
export function deputes(s: GameState, c: Country): Depute[] {
  const ch0 = c.chambers[0];
  if (!ch0) return [];
  const hit = cache.get(ch0);
  if (hit && hit.length === ch0.groups.reduce((a, g) => a + g.seats, 0)) return hit;
  const circos = Object.entries(((s as any).circos ?? {}) as Record<string, string>);
  const used = new Set<string>();
  const out: Depute[] = [];
  for (const g of ch0.groups) {
    const mine = circos.filter(([, p]) => g.partyIds.includes(p)).map(([k]) => k);
    for (let i = 0; i < g.seats; i++) {
      const rng = new Rng(hashStr(`dep|${c.id}|${g.id}|${i}|${(s as any).lastLegDay ?? 0}`));
      let circo = mine[i];
      if (!circo || used.has(circo)) {
        const d = c.id === '250' ? rng.pick(DEPTS) : null;
        circo = d ? `${d.code}-${rng.int(1, d.circos)}` : `${c.name}-${i + 1}`;
      }
      used.add(circo);
      const trait = rng.pick(TRAITS);
      out.push({ id: `${g.id}-${i}`, name: genName(rng, rng.chance(0.42) ? 'F' : 'H', c.id === '250' ? 'France' : c.region), groupId: g.id, circo, rebel: trait === 'frondeur·se' ? 0.35 : trait === 'ambitieux·se' ? 0.12 : 0.04, trait });
    }
  }
  cache.set(ch0, out);
  return out;
}
export function circoLabel(circo: string): string {
  const [code, n] = circo.split('-');
  const d = DEPTS.find((x) => x.code === code);
  return d ? `${d.name}, ${n}${n === '1' ? 're' : 'e'} circ.` : circo;
}
/** Les frondeurs nommés d'un vote : ceux qui ont voté contre la consigne de leur groupe. */
export function rebelsOf(s: GameState, c: Country, byGroup: Record<string, string>): string[] {
  const out: string[] = [];
  for (const d of deputes(s, c)) {
    if (d.rebel >= 0.3 && byGroup[d.groupId] && R.chance(0.35)) out.push(`${d.name} (${circoLabel(d.circo)})`);
    if (out.length >= 3) break;
  }
  return out;
}

// ---------- M-12 / A-29 · La dette, ses intérêts et le taux à 10 ans ----------
export function ratesMonthly(s: GameState) {
  s.rates ??= {};
  for (const id of ['250', ...s.players.map((p) => p.countryId)]) {
    const c = s.countries[id];
    if (!c) continue;
    const target = 1.6 + Math.max(0, c.debt - 60) * 0.022 + Math.max(0, c.deficit - 3) * 0.28 + (c.stability < 40 ? 0.8 : 0) + (c.democracy < 40 ? 1 : 0) + (s.difficulty === 'realiste' ? 0.3 : 0);
    const r = s.rates[id] ?? (id === '250' ? 3.4 : target);
    s.rates[id] = Math.round(clamp(r + (target - r) * 0.12 + R.normal(0, 0.06), 0.5, 15) * 100) / 100;
    // le taux moyen de la dette suit lentement le taux du marché ; l'écart pèse sur le déficit
    const eff = s.rates['eff_' + id] ?? 2.1;
    s.rates['eff_' + id] = Math.round((eff + (s.rates[id] - eff) / 96) * 1000) / 1000;
    const g = s.govs[id];
    if (g) {
      const charge = ((s.rates['eff_' + id] - 2.1) * c.debt) / 100;
      const m = mods(g);
      m.deficit += charge / 12 - ((g as any)._charge ?? 0) / 12;
      (g as any)._charge = charge;
    }
    if (s.rates[id] > 5 && R.chance(0.08)) {
      const pl = s.players.find((p) => p.countryId === id && isHeadOfState(s, p));
      if (pl) schedule(s, pl, 'charge_dette', 0, { rate: s.rates[id] });
    }
  }
}
export function debtCharge(s: GameState, id: string) {
  const c = s.countries[id];
  return Math.round(((s.rates?.['eff_' + id] ?? 2.1) * c.debt) / 100 * 10) / 10;
}

// ---------- M-11 · Le budget de chaque ministère ----------
export const BUDGET_PORTFOLIO: Record<string, string> = { social: 'Travail', education: 'Éducation', sante: 'Santé', defense: 'Armées', securite: 'Intérieur', ecologie: 'Écologie' };

// ---------- 2J-01 · Les présidents IA gouvernent ----------
function aiGovern(s: GameState) {
  const c = s.countries['250'];
  const g = s.govs['250'];
  if (!g || !c.leaderId || s.players.some((p) => p.countryId === '250' && isHeadOfState(s, p))) return;
  const head = s.pols[g.headId];
  if (!head) return;
  const done = new Set(g.laws.filter((l) => l.status === 'adoptee').map((l) => l.id));
  let pool = LAWS.filter((l) => !l.authoritarian && !l.constitutional && l.id !== 'loi_finances' && !done.has(l.id) && dist(head.ideo, l.ideo) < 0.32);
  // 2B-07 : les lobbyistes poussent ou bloquent des lois
  const lb = LOBBY_HOOK.pick?.(s, LAWS.filter((l) => !done.has(l.id) && l.id !== 'loi_finances' && !l.constitutional)) ?? { removed: new Set<string>() };
  if (lb.removed.size) {
    for (const id of lb.removed) if (pool.some((l) => l.id === id) && R.chance(0.5)) LOBBY_HOOK.blocked?.(s, id);
    pool = pool.filter((l) => !lb.removed.has(l.id));
  }
  if (!pool.length && !lb.pick) return;
  const law = lb.pick ? LAWS.find((l) => l.id === lb.pick)! : R.pick(pool);
  const ch0 = c.chambers[0];
  if (!ch0) return;
  const v = voteChamber(s, c, ch0, law, g);
  let ok = v.pour > v.contre;
  let via493 = false;
  if (!ok && R.chance(0.35)) {
    via493 = true;
    let cens = 0;
    const maj = majorityParties(s, g);
    for (const gr of ch0.groups) if (!gr.partyIds.some((p) => maj.has(p)) && gr.id !== 'vac' && dist(gr.ideo, law.ideo) > 0.22 && R.chance(0.8)) cens += gr.seats;
    if (cens >= 289) {
      addNews(s, '250', `Censure : le gouvernement tombe sur « ${law.name} »`, 'institutions', 'franceinfo', 'neg');
      g.laws.push({ id: law.id, uid: 'ai' + s.day, status: 'censuree', day: s.day });
      return;
    }
    ok = true;
  }
  g.laws.push({ id: law.id, uid: 'ai' + s.day, status: ok ? 'adoptee' : 'rejetee', day: s.day, via493 });
  if (ok) applyLaw(s, c, g, law);
  LOBBY_HOOK.on?.(s, law.id, ok);
  addNews(s, '250', ok ? `Le gouvernement de ${head.name} fait adopter « ${law.name} »${via493 ? ' par 49.3' : ''}` : `Revers pour ${head.name} : « ${law.name} » est rejetée`, 'lois');
  for (const pl of s.players) {
    if (pl.countryId !== '250' || isHeadOfState(s, pl) || pl.gameOver) continue;
    schedule(s, pl, 'loi_ia', 0, { law: law.id, ok, via493, head: head.name });
  }
}

// ---------- Crochet quotidien ----------
export function parlementDaily(s: GameState) {
  const d = dateOf(s, s.day);
  const fr = s.countries['250'];
  if (s.day % 30 === 11) ratesMonthly(s);
  if (s.day % 30 === 19 && R.chance(0.7)) aiGovern(s);
  for (const pl of s.players) {
    if (pl.gameOver || (pl.role ?? 'politique') !== 'politique') continue;
    const me = s.pols[pl.polId];
    const c = s.countries[pl.countryId];
    const chef = isHeadOfState(s, pl);
    const wd = d.getUTCDay();
    const inSession = d.getUTCMonth() >= 9 || d.getUTCMonth() <= 5;
    // L-17 / C-12 : questions au gouvernement, le mardi et le mercredi
    if (inSession && (wd === 2 || wd === 3) && R.chance(0.4)) {
      if (chef && c.chambers[0]) schedule(s, pl, 'qag_repondre', 0, {});
      else if (me.mandates.includes('depute')) schedule(s, pl, 'qag_poser', 0, {});
    }
    // L-18 : le budget voté avant la fin de l'année
    if (chef && c.id === '250' && d.getUTCMonth() === 11 && d.getUTCDate() === 18 && s.budgetLate !== d.getUTCFullYear()) {
      const g = s.govs[c.id];
      const voted = g?.laws.some((l) => l.id === 'loi_finances' && l.status === 'adoptee' && sessionOf(s, l.day) === sessionOf(s, s.day));
      if (!voted && !cohabPM(s, c.id)) {
        s.budgetLate = d.getUTCFullYear();
        schedule(s, pl, 'budget_retard', 0, {});
      }
    }
    // 2E-06 : les bilans à date fixe
    const g = s.govs[c.id];
    if (chef && g && c.leaderId === me.id) {
      const age = s.day - g.since;
      if (age === 100 || age === 365 || age === 912 || age === 1460) schedule(s, pl, 'bilan', 0, { age });
    }
    // M-11 : un ministre mal doté se plaint
    if (chef && g && s.day % 30 === 23) {
      for (const [line, pf] of Object.entries(BUDGET_PORTFOLIO)) {
        if (((g.budget as any)[line] ?? 0) <= -3) {
          const m = g.ministers.find((x) => x.portfolio === pf);
          if (m && R.chance(0.5)) {
            schedule(s, pl, 'ministre_budget', 0, { polId: m.polId, line, pf });
            break;
          }
        }
      }
    }
    // C-13 : la vie de ministre (joueur ministre d'un gouvernement IA)
    if (pl.minister && s.day % 30 === 5) {
      const gov = s.govs[c.id];
      if (!gov || !gov.ministers.some((m) => m.polId === me.id)) pl.minister = undefined;
      else {
        pl.minister.score += (c.approval - 40) / 20 + (me.stats.competence - 55) / 25 + R.normal(0, 0.8);
        if (pl.minister.score < -4 && R.chance(0.5)) schedule(s, pl, 'ministre_vire', 0, {});
        else if (R.chance(0.5)) schedule(s, pl, 'ministre_crise', 0, {});
      }
    }
    if (!chef && !pl.minister && c.id === '250' && s.day % 45 === 17 && me.notoriete > 50 && me.partyId && s.govs['250'] && !s.players.some((p) => isHeadOfState(s, p)) && R.chance(0.25)) {
      const head = s.pols[s.govs['250'].headId];
      if (head && dist(head.ideo, me.ideo) < 0.35 && !s.fr.pres.candidates.some((k) => k.polId === me.id && k.status === 'declare' && s.day < s.fr.pres.round2)) schedule(s, pl, me.notoriete > 72 && R.chance(0.4) ? 'pm_ia_offre' : 'offre_ministere', 0, {});
    }
  }
}

const PM_CANDIDATES = (x: Ctx) => {
  const g = x.gov!;
  const ch0 = x.c.chambers[0];
  return Object.values(x.s.pols)
    .filter((p) => p.countryId === x.c.id && p.alive && !p.playerId && p.id !== g.headId && p.notoriete > 30 && p.partyId)
    .map((p) => {
      const party = x.s.parties[p.partyId!];
      // risque de censure : les groupes loin du candidat ont-ils la majorité ?
      let hostile = 0;
      for (const gr of ch0?.groups ?? []) if (gr.id !== 'vac' && dist(gr.ideo, p.ideo) > 0.3) hostile += gr.seats;
      return { p, party, risk: clamp(Math.round(((hostile - 200) / 177) * 100), 3, 97) };
    })
    .sort((a, b) => a.risk - b.risk || b.p.notoriete - a.p.notoriete)
    .slice(0, 4);
};

export const PARLEMENT_TEMPLATES: Tpl[] = [
  {
    id: 'qag_repondre', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x) => {
      if (!x.gov) return null;
      const opp = Object.values(x.s.pols).filter((p) => p.countryId === x.c.id && p.alive && p.partyId && !majorityParties(x.s, x.gov!).has(p.partyId) && p.notoriete > 40);
      if (!opp.length) return null;
      const o = R.pick(opp);
      const sujet = R.pick(['le prix de l\'essence', 'les urgences qui ferment', 'l\'insécurité', 'la dette', 'les retraites', 'tes 49.3', 'une affaire au gouvernement', 'le chômage des jeunes']);
      return { from: o.name, role: 'Questions au gouvernement', subject: `QAG : ${o.name} t'interpelle sur ${sujet}`, body: `Dans l'hémicycle, ${o.name} se lève : « ${R.pick(['Votre politique est un échec', 'Les Français n\'en peuvent plus', 'Quand allez-vous enfin agir', 'Vous mentez aux Français'])} sur ${sujet} ! » Tu as deux minutes.`, choices: [ch('fond', 'Répondre sur le fond, chiffres à l\'appui', 'Compétence'), ch('attaque', 'Retourner l\'attaque contre son camp', 'Éloquence'), ch('humour', 'Une réplique pleine d\'humour', 'Charisme')], p: { o: o.id } };
    },
    res: Object.fromEntries([['fond', 'competence'], ['attaque', 'eloquence'], ['humour', 'charisme']].map(([k, st]) => [k, (x: Ctx, p: any) => {
      const ok = R.chance(0.3 + (x.me.stats as any)[st] / 160);
      nudge(x.me, { cred: ok ? 1.5 : -1, symp: ok ? 1 : -1, noto: 0.5 });
      if (ok) addNews(x.s, x.c.id, `QAG : la réplique de ${x.me.name} fait mouche`, 'parlement');
      return ok ? 'Ta réponse est applaudie sur tes bancs et reprise par les chaînes info.' : 'Ta réponse tombe à plat. L\'opposition se moque bruyamment.';
    }])),
  },
  {
    id: 'qag_poser', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'secretaire', role: 'Ton groupe à l\'Assemblée', subject: 'Ta question au gouvernement', body: 'Ton groupe te confie une question au gouvernement cette semaine. Comment l\'utilises-tu ?', choices: [ch('locale', 'Un sujet de ta circonscription', 'Terrain'), ch('choc', 'Une question choc contre le ministre', 'Coup d\'éclat'), ch('commission', 'Réclamer une commission d\'enquête', 'Contrôle', 1)] }),
    res: {
      locale: (x) => { nudge(x.me, { seg: { agriculteurs: 0.8, retraites: 0.8 }, cred: 0.5 }); return 'Ta circonscription apprécie : la presse locale reprend ta question.'; },
      choc: (x) => { nudge(x.me, { noto: 2, cred: -0.5 }); return 'Ta question fait le buzz. Le ministre est furieux.'; },
      commission: (x) => { nudge(x.me, { cred: 2, noto: 1 }); bump(x.pl, 'commissions'); return 'Tu obtiens une commission d\'enquête. Les auditions seront filmées.'; },
    },
  },
  {
    id: 'budget_retard', who: 'chef', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'conseiller', role: 'Ministre des Comptes publics', subject: 'Le budget n\'est pas voté !', body: 'Le 18 décembre, toujours pas de loi de finances adoptée. Sans budget au 1er janvier, l\'État ne peut plus lever l\'impôt ni payer normalement. Que fais-tu ?', choices: [ch('speciale', 'Une loi spéciale qui reconduit le budget', 'Prudence'), ch('ordonnances', 'Passer le budget par ordonnances', 'Autorité'), ch('negocier', 'Négocier jour et nuit avec les groupes', 'Compromis', 2)], urgent: true }),
    res: {
      speciale: (x) => { x.c.approval = clamp(x.c.approval - 2, 1, 97); mods(x.gov!).deficit += 0.1; addNews(x.s, x.c.id, 'Pas de budget : le gouvernement fait voter une loi spéciale', 'institutions', 'Les Échos', 'neg'); return 'La loi spéciale passe. Le pays tourne au ralenti, les marchés s\'inquiètent.'; },
      ordonnances: (x) => { x.c.democracy = clamp(x.c.democracy - 3, 0, 100); x.c.approval = clamp(x.c.approval - 3, 1, 97); addNews(x.s, x.c.id, 'Le budget adopté par ordonnances : l\'opposition crie au coup de force', 'institutions', 'Le Monde', 'neg'); return 'Le budget est adopté sans vote. Crise politique assurée.'; },
      negocier: (x) => {
        if (R.chance(0.6)) { x.gov!.laws.push({ id: 'loi_finances', uid: 'lf' + x.s.day, status: 'adoptee', day: x.s.day }); mods(x.gov!).deficit += 0.05; return 'À 3 heures du matin, un accord est trouvé. Le budget est voté !'; }
        x.c.approval = clamp(x.c.approval - 2, 1, 97); return 'Les négociations échouent. Il faudra une loi spéciale.';
      },
    },
  },
  {
    id: 'choisir_pm', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x) => {
      if (!x.gov) return null;
      const list = PM_CANDIDATES(x);
      if (!list.length) return null;
      return { from: 'conseiller', role: 'Secrétaire général·e', subject: 'Trouver un Premier ministre qui ne sera pas censuré', body: `Le gouvernement est tombé. Un gouvernement intérimaire expédie les affaires courantes. Qui nommes-tu ?\n\n${list.map((l) => `• ${l.p.name} (${l.party?.short}) — risque de censure ${l.risk} %`).join('\n')}`, choices: list.map((l) => ch('pm_' + l.p.id, `${l.p.name} (${l.risk} %)`, l.party?.short)), p: { ids: list.map((l) => [l.p.id, l.risk]) }, urgent: true };
    },
    res: new Proxy({}, { get: (_t, key: string) => (key.startsWith('pm_') ? (x: Ctx, p: any) => {
      const id = key.slice(3);
      const risk = (p.ids as [string, number][]).find((z) => z[0] === id)?.[1] ?? 50;
      const g = x.gov!;
      if (g.pmId && x.s.pols[g.pmId]) x.s.pols[g.pmId].role = 'Ancien Premier ministre';
      g.pmId = id;
      x.c.hog = id;
      x.s.pols[id].role = 'Premier ministre';
      onAppoint(x.s, x.pl, id);
      if (R.chance(risk / 140)) {
        bump(x.pl, 'censures');
        addNews(x.s, x.c.id, `Le gouvernement ${x.s.pols[id].name.split(' ').slice(-1)[0]} est censuré à son tour`, 'institutions', 'franceinfo', 'neg');
        schedule(x.s, x.pl, 'choisir_pm', 7, {});
        return `${x.s.pols[id].name} est nommé·e… et censuré·e dans la foulée. Il faut recommencer.`;
      }
      addNews(x.s, x.c.id, `${x.s.pols[id].name} nommé·e Premier ministre`, 'institutions', 'TF1');
      return `${x.s.pols[id].name} s'installe à Matignon. Le gouvernement survit… pour l'instant.`;
    } : undefined) }) as any,
  },
  {
    id: 'ministre_budget', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const m = x.s.pols[p.polId];
      if (!m) return null;
      return { from: m.name, role: `Ministre (${p.pf})`, subject: `${m.name} se plaint de son budget`, body: `« Avec les coupes que tu m'imposes, je ne peux plus faire fonctionner mon ministère. Les syndicats me tombent dessus. Il me faut des moyens. »`, choices: [ch('ok', 'Lui redonner des moyens', 'Écoute'), ch('recadrer', 'Le recadrer', 'Autorité'), ch('rien', 'Ne pas répondre')], p };
    },
    res: {
      ok: (x, p) => { if (!x.gov) return 'Le gouvernement a changé entre-temps.'; (x.gov.budget as any)[p.line] += 1; return 'Le budget de son ministère remonte un peu.'; },
      recadrer: (x, p) => { const m = x.s.pols[p.polId]; m.stats.loyaute = clamp(m.stats.loyaute - 10, 0, 100); return 'Il rentre dans le rang, mais sa loyauté baisse.'; },
      rien: (x, p) => { addNews(x.s, x.c.id, `${x.s.pols[p.polId].name} dénonce en off les coupes dans son budget`, 'gouvernement', 'Le Parisien', 'neg'); return 'Il se plaint dans la presse.'; },
    },
  },
  {
    id: 'charge_dette', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => ({ from: 'conseiller', role: 'Ministre de l\'Économie', subject: `Le taux à 10 ans dépasse ${p.rate.toFixed(1).replace('.', ',')} %`, body: 'La charge de la dette devient le premier poste du budget, devant l\'Éducation. Les marchés attendent un signal.', choices: [ch('plan', 'Annoncer un plan de réduction du déficit', 'Sérieux'), ch('rien', 'Ne rien changer')] }),
    res: {
      plan: (x) => { if (!x.gov) return 'Tu n\'es plus aux commandes : le plan n\'a plus lieu d\'être.'; mods(x.gov).deficit -= 0.4; x.c.approval = clamp(x.c.approval - 2, 1, 97); return 'Les marchés se calment un peu. Les Français grincent.'; },
      rien: (x) => { x.c.stability = clamp(x.c.stability - 2, 0, 100); return 'Les taux continuent de grimper.'; },
    },
  },
  {
    id: 'bilan', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const g = x.gov!;
      const laws = g.laws.filter((l) => l.status === 'adoptee').length;
      const note = clamp(Math.round(x.c.approval / 10 + (x.c.growth - 1) + laws / 3), 1, 10);
      const t = p.age === 100 ? 'Les 100 jours' : p.age === 365 ? 'Un an de mandat' : p.age === 912 ? 'La mi-mandat' : 'Quatre ans de mandat';
      addNews(x.s, x.c.id, `${t} de ${x.me.name} : les éditorialistes donnent ${note}/10`, 'politique', 'Le Monde', note >= 6 ? 'pos' : 'neg');
      return { from: 'dircom', role: 'Revue de presse', subject: `${t} : le bilan des médias`, body: `Les médias font ton bilan. Popularité ${Math.round(x.c.approval)} %, ${laws} loi(s) adoptée(s), croissance ${x.c.growth.toFixed(1)} %, chômage ${x.c.unemployment.toFixed(1)} %.\n\nNote moyenne des éditorialistes : ${note}/10.`, choices: [ch('interview', 'Donner une grande interview bilan', 'Pédagogie', 1), ch('rien', 'Laisser les chiffres parler')] };
    },
    res: {
      interview: (x) => { x.c.approval = clamp(x.c.approval + (R.chance(0.3 + x.me.stats.eloquence / 200) ? 2 : -1), 1, 97); return 'Ton interview bilan est regardée par 7 millions de personnes.'; },
      rien: () => 'Tu laisses dire.',
    },
  },
  {
    id: 'loi_ia', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const law = LAW_BY_ID[p.law];
      if (!law) return null;
      const close = dist(x.me.ideo, law.ideo) < 0.3;
      return { from: 'secretaire', role: 'Veille parlementaire', subject: `${p.head} ${p.ok ? 'fait adopter' : 'échoue sur'} « ${law.name} »${p.via493 ? ' (49.3)' : ''}`, body: `Le gouvernement de ${p.head} ${p.ok ? 'vient de faire passer' : 'n\'a pas réussi à faire passer'} « ${law.name} ». ${close ? 'Le texte est plutôt proche de tes idées.' : 'Le texte est loin de tes idées.'} Comment réagis-tu ?`, choices: [ch('soutenir', 'Saluer le texte', 'Responsabilité'), ch('combattre', 'Le combattre durement', 'Opposition'), ...(p.via493 ? [ch('censure', 'Appeler à voter la censure', 'Censure')] : [])], p: { ...p, close } };
    },
    res: {
      soutenir: (x, p) => { nudge(x.me, { cred: p.close ? 1 : -2, symp: p.close ? 0.5 : -1 }); return p.close ? 'Ta position responsable est saluée.' : 'Ta base ne comprend pas.'; },
      combattre: (x, p) => { nudge(x.me, { noto: 1, symp: p.close ? -1 : 1 }); return 'Tu prends la tête de l\'opposition au texte.'; },
      censure: (x) => { nudge(x.me, { noto: 2, cred: 0.5 }); return 'Ta motion est déposée. Elle échoue, mais tu t\'es imposé·e comme chef de l\'opposition.'; },
    },
  },
  {
    id: 'offre_ministere', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const g = x.s.govs[x.c.id];
      if (!g) return null;
      const pf = R.pick(['Éducation', 'Travail', 'Écologie', 'Agriculture', 'Culture', 'Santé']);
      return { from: x.s.pols[g.headId]?.name ?? 'L\'Élysée', role: 'Proposition', subject: `On te propose le ministère : ${pf}`, body: `Le président t'appelle : « J'ai besoin de toi au gouvernement, au ministère : ${pf}. » Être ministre, c'est de la notoriété et de l'expérience… mais tu seras jugé·e sur tes résultats, et tu peux être viré·e.`, choices: [ch('oui', 'Accepter', 'Ministre'), ch('non', 'Refuser', 'Indépendance')], p: { pf } };
    },
    res: {
      oui: (x, p) => {
        const g = x.s.govs[x.c.id]!;
        g.ministers = g.ministers.filter((m) => m.portfolio !== p.pf);
        g.ministers.push({ portfolio: p.pf, polId: x.me.id });
        x.me.role = `Ministre (${p.pf})`;
        const goal = R.pick(['Faire baisser la tension sociale', 'Faire voter une loi de ton ministère', 'Rester populaire', 'Tenir ton budget']);
        x.pl.minister = { portfolio: p.pf, since: x.s.day, goal, score: 0 };
        nudge(x.me, { noto: 6, cred: 3 });
        addNews(x.s, x.c.id, `${x.me.name} entre au gouvernement (${p.pf})`, 'gouvernement');
        return `Te voilà ministre. Objectif fixé par le président : ${goal.toLowerCase()}.`;
      },
      non: (x) => { nudge(x.me, { cred: 1 }); return 'Tu refuses poliment. Ta liberté de parole est intacte.'; },
    },
  },
  {
    id: 'ministre_crise', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'conseiller', role: `Ton cabinet (${x.pl.minister?.portfolio})`, subject: 'Une crise dans ton ministère', body: R.pick(['Une grève touche ton administration.', 'Un rapport accablant sur ton ministère sort dans la presse.', 'Les syndicats de ton secteur menacent de bloquer le pays.', 'Une décision de ton administration fait polémique.']), choices: [ch('terrain', 'Aller sur le terrain', 'Courage', 1), ch('communiquer', 'Communiquer', 'Com'), ch('couvrir', 'Laisser le Premier ministre gérer')] }),
    res: {
      terrain: (x) => { x.pl.minister!.score += 2; nudge(x.me, { cred: 1.5 }); return 'Ton courage est salué, le président est content.'; },
      communiquer: (x) => { x.pl.minister!.score += R.chance(0.5) ? 1 : -1; return 'Ta communication passe… à moitié.'; },
      couvrir: (x) => { x.pl.minister!.score -= 2; return 'Le président note ton absence.'; },
    },
  },
  {
    id: 'ministre_vire', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const g = x.s.govs[x.c.id];
      if (g) g.ministers = g.ministers.filter((m) => m.polId !== x.me.id);
      x.me.role = 'Ancien·ne ministre';
      x.pl.minister = undefined;
      nudge(x.me, { cred: -2 });
      addNews(x.s, x.c.id, `Remaniement : ${x.me.name} quitte le gouvernement`, 'gouvernement', undefined, 'neg');
      return { from: 'L\'Élysée', role: 'Remaniement', subject: 'Tu es remercié·e', body: 'Le président a décidé de se séparer de toi. Tu retrouves ta liberté de parole… et l\'opposition interne, si tu veux.' };
    },
  },
];
export { playerOfPol };
