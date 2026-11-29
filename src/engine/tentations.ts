// TENTATIONS (section Y) et nouveaux événements de la V2.
// Une offre illégale : gain tout de suite, risque caché pour plus tard (fuite, article, enquête, procès, chantage).
import type { Choice, Secret } from './types';
import type { Ctx, Tpl } from './events';
import { schedule, losePower } from './events';
import { clamp } from './rng';
import { R, addNews, candidacyOf, nudge, uid, logPl, weekday, sendMsg } from './core';
import { genName } from './names';
import { BALANCE } from '../data/balance';
import { OUTFIT_BY_ID } from '../data/style';
import { normAvatar } from './style';

const ch = (id: string, label: string, tag?: string, cost?: number, desc?: string): Choice => ({ id, label, tag, cost, desc });
const name = (x: Ctx, g: 'H' | 'F' = R.chance(0.6) ? 'H' : 'F') => genName(R, g, x.c.id === '250' ? 'France' : x.c.region);
const money = (x: Ctx, d: number) => {
  if (x.party) x.party.treasury = Math.max(0, Math.round((x.party.treasury + d) * 100) / 100);
};
const appr = (x: Ctx, d: number) => {
  if (x.chef) x.c.approval = clamp(x.c.approval + d, 1, 97);
  else nudge(x.me, { symp: d * 0.8 });
};
const mom = (x: Ctx, d: number) => {
  const c = candidacyOf(x.s, x.me.id);
  if (c) c.momentum += d;
};
const LEVEL_TXT = ['', 'simple polémique', 'polémique sérieuse', 'mise en examen possible', 'inéligibilité possible', 'prison possible'];

export function addSecret(x: Ctx, kind: string, label: string, level: number, accomplices: { name: string; role: string; loyalty: number }[]): Secret {
  const sec: Secret = { id: uid(x.s, 'sec'), kind, label, level, day: x.s.day, accomplices, stage: 'cache' };
  (x.pl.secrets ??= []).push(sec);
  logPl(x.s, x.pl, `Secret : ${label}`);
  return sec;
}

/** Une offre : accepter / refuser / faire semblant pour piéger. Certaines sont elles-mêmes des pièges (Y-09). */
function offer(o: {
  id: string;
  who: 'any' | 'candidat' | 'chef';
  w: number;
  cd: number;
  cond?: (x: Ctx) => boolean;
  from: (x: Ctx) => { who: string; role: string };
  subject: string;
  body: (x: Ctx, p: any) => string;
  gain: string;
  level: number;
  accept: (x: Ctx, p: any) => string;
  accomplices: (x: Ctx, p: any) => { name: string; role: string; loyalty: number }[];
  label: (x: Ctx, p: any) => string;
  prep?: (x: Ctx) => Record<string, any> | null;
}): Tpl {
  return {
    id: o.id,
    who: o.who,
    w: o.w,
    cd: o.cd,
    cond: o.cond,
    make: (x) => {
      const extra = o.prep ? o.prep(x) : {};
      if (extra === null) return null;
      const f = o.from(x);
      const p = { ...extra, who: f.who, role: f.role, trap: R.chance(BALANCE.trapChance) };
      return {
        from: f.who,
        role: f.role,
        subject: o.subject,
        body: `${o.body(x, p)}\n\n💰 Ce que ça rapporte : ${o.gain}\n⚠️ Risque si ça sort : ${LEVEL_TXT[o.level]}.`,
        choices: [ch('accepter', 'Accepter', 'Tentation'), ch('refuser', 'Refuser poliment', 'Prudence'), ch('pieger', 'Faire semblant d\'accepter… et piéger', 'Intégrité', 1, 'Tu enregistres tout et tu dénonces la manœuvre.')],
        p,
      };
    },
    res: {
      accepter: (x, p) => {
        if (p.trap) {
          const sec = addSecret(x, o.id, o.label(x, p), o.level, o.accomplices(x, p));
          sec.stage = 'article';
          nudge(x.me, { symp: -o.level * 2.5, cred: -o.level * 2 });
          mom(x, -0.03 * o.level);
          addNews(x.s, x.c.id, `PIÈGE : ${x.me.name} filmé·e en train d'accepter une offre illégale`, 'scandale', R.pick(['Mediapart', 'Le Canard enchaîné', 'Complément d\'enquête']), 'neg');
          schedule(x.s, x.pl, 'secret_enquete', R.int(5, 15), { sec: sec.id });
          return 'C\'était un piège. La conversation était filmée par des journalistes : la vidéo sort ce soir. Le parquet s\'y intéresse déjà.';
        }
        addSecret(x, o.id, o.label(x, p), o.level, o.accomplices(x, p));
        return o.accept(x, p) + ' Personne ne doit jamais savoir… Ce secret est noté dans ton dossier « Mes secrets ».';
      },
      refuser: () => 'Tu refuses. Rien ne se passe… pour l\'instant.',
      pieger: (x, p) => {
        x.me.stats.integrite = clamp(x.me.stats.integrite + 3, 0, 99);
        nudge(x.me, { cred: 4, symp: 3 });
        addNews(x.s, x.c.id, `${x.me.name} dénonce une tentative de corruption et transmet les preuves à la justice`, 'justice', 'franceinfo', 'pos');
        if (p.trap) return 'Bien vu : c\'était un piège tendu par des journalistes. Ton honnêteté fait la une, tu en sors grandi·e.';
        return `Tu as tout enregistré. ${p.who} est interpellé·e. Ton intégrité est saluée partout.`;
      },
    },
  };
}

export const V2_TEMPLATES: Tpl[] = [
  offer({
    id: 'y_liquide', who: 'any', w: 1.1, cd: 70, cond: (x) => !!x.party,
    from: (x) => ({ who: name(x, 'H'), role: 'Homme d\'affaires' }),
    subject: 'Une valise pour ta campagne',
    body: (x, p) => `${p.who}, un homme d'affaires « ami de la famille », propose de t'apporter ${p.amount} M€ en liquide pour ta campagne. « Personne ne saura rien, c'est entre nous. »`,
    prep: () => ({ amount: R.pick([0.6, 0.9, 1.2, 1.5]) }),
    gain: 'un gros budget tout de suite',
    level: 4,
    accept: (x, p) => {
      money(x, p.amount);
      return `${p.amount} M€ arrivent dans une valise.`;
    },
    accomplices: (x, p) => [{ name: p.who, role: 'donateur', loyalty: R.int(35, 65) }, { name: x.pl.staff.tresorier, role: 'trésorier·e', loyalty: R.int(55, 85) }],
    label: (x, p) => `Financement en liquide de ${p.amount} M€ par ${p.who}`,
  }),
  offer({
    id: 'y_factures', who: 'candidat', w: 1.6, cd: 80, cond: (x) => !!candidacyOf(x.s, x.me.id),
    from: (x) => ({ who: name(x), role: 'Agence événementielle' }),
    subject: 'Des factures… arrangées',
    body: (x, p) => `L'agence qui organise tes meetings propose de sous-facturer officiellement ses prestations (3 M€ « oubliés ») pour que tu restes sous le plafond légal des dépenses de campagne. Le reste serait payé « autrement ».`,
    gain: '3 M€ de dépenses qui disparaissent de ton compte de campagne',
    level: 3,
    accept: (x) => {
      const c = candidacyOf(x.s, x.me.id);
      if (c) c.hidden = (c.hidden ?? 0) + 3;
      return 'Tes comptes de campagne affichent 3 M€ de moins.';
    },
    accomplices: (x, p) => [{ name: p.who, role: 'patron de l\'agence', loyalty: R.int(40, 70) }, { name: x.pl.staff.tresorier, role: 'trésorier·e', loyalty: R.int(55, 85) }],
    label: () => 'Fausses factures pour masquer 3 M€ de dépenses de campagne',
  }),
  offer({
    id: 'y_emplois', who: 'any', w: 1.1, cd: 90, cond: (x) => !!x.party,
    from: (x) => ({ who: x.pl.staff.conseiller, role: 'Conseiller·e' }),
    subject: 'Des collaborateurs payés par l\'Assemblée',
    body: () => 'Ton entourage propose de payer trois personnes de ta campagne avec l\'enveloppe des assistants parlementaires, alors qu\'elles travailleraient à plein temps pour toi.',
    gain: '0,4 M€ d\'économies et plus de bras (un créneau de plus chaque semaine pendant deux mois)',
    level: 4,
    accept: (x) => {
      money(x, 0.4);
      x.pl.flags.extraSlotsUntil = x.s.day + 60;
      return 'Trois « assistants » rejoignent ton QG.';
    },
    accomplices: (x) => [{ name: name(x), role: 'assistant·e fictif·ve', loyalty: R.int(40, 75) }, { name: name(x), role: 'assistant·e fictif·ve', loyalty: R.int(40, 75) }, { name: x.pl.staff.tresorier, role: 'trésorier·e', loyalty: R.int(55, 85) }],
    label: () => 'Emplois de complaisance payés avec de l\'argent public',
  }),
  offer({
    id: 'y_parrainages', who: 'candidat', w: 5, cd: 25, cond: (x) => x.c.id === '250' && !!candidacyOf(x.s, x.me.id) && x.s.day < x.s.fr.pres.parrClose && x.s.day > x.s.fr.pres.parrOpen - 40,
    from: (x) => ({ who: name(x, 'H'), role: 'Intermédiaire' }),
    subject: '40 signatures de maires… contre services',
    body: (x, p) => `${p.who} affirme pouvoir t'apporter 40 parrainages de maires de petites communes, en échange de promesses de subventions et de « services » une fois élu·e.`,
    gain: '40 parrainages et 6 départements de plus',
    level: 3,
    accept: (x) => {
      const c = candidacyOf(x.s, x.me.id);
      if (!c) return 'Trop tard : tu n\'es plus candidat·e. L\'intermédiaire garde quand même ton « engagement »…';
      c.promesses += 40;
      x.pl.flags.depts = (x.pl.flags.depts ?? 0) + 6;
      return 'Les maires promettent de signer.';
    },
    accomplices: (x, p) => [{ name: p.who, role: 'intermédiaire', loyalty: R.int(30, 60) }, { name: name(x), role: 'maire', loyalty: R.int(40, 70) }],
    label: () => 'Parrainages achetés contre des promesses de subventions',
  }),
  offer({
    id: 'y_dossier', who: 'any', w: 1, cd: 90,
    prep: (x) => {
      const rivals = x.c.id === '250' ? x.s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== x.me.id).map((c) => c.polId) : [];
      if (!rivals.length) return null;
      return { rival: R.pick(rivals) };
    },
    from: () => ({ who: 'Anonyme', role: 'Message chiffré' }),
    subject: 'Les mails piratés d\'un rival',
    body: (x, p) => `Un inconnu propose les mails piratés de l'équipe de ${x.s.pols[p.rival].name}. Il y aurait « de quoi le/la couler ».`,
    gain: 'un énorme avantage contre un rival',
    level: 4,
    accept: (x, p) => {
      const rp = x.s.pols[p.rival];
      nudge(rp, { symp: -6, cred: -4 });
      const rc = candidacyOf(x.s, rp.id);
      if (rc) rc.momentum -= 0.08;
      addNews(x.s, x.c.id, `Fuites : des mails embarrassants de l'équipe de ${rp.name} publiés en ligne`, 'scandale', 'BFMTV', 'neg');
      return `Tu fais fuiter les mails. ${rp.name} est en pleine tempête.`;
    },
    accomplices: (x) => [{ name: 'Le hacker', role: 'pirate informatique', loyalty: R.int(20, 50) }, { name: x.pl.staff.dircom, role: 'directeur·rice de la com', loyalty: R.int(55, 85) }],
    label: (x, p) => `Recel de mails piratés de ${x.s.pols[p.rival]?.name ?? 'un rival'}`,
  }),
  offer({
    id: 'y_piratage', who: 'any', w: 1, cd: 120, cond: (x) => x.s.players.length > 1,
    from: () => ({ who: 'Anonyme', role: 'Hacker' }),
    subject: 'Lire la boîte mail de l\'autre joueur',
    body: (x) => { const o = x.s.players.find((q) => q.id !== x.pl.id)!; return `Un hacker propose de te donner accès pendant trois semaines à la boîte de réception de ${x.s.pols[o.polId].name}.`; },
    gain: 'trois semaines d\'accès à la boîte de réception de l\'autre joueur',
    level: 4,
    accept: (x) => {
      x.pl.hackUntil = x.s.day + 21;
      return 'Tu as accès à sa boîte de réception (onglet « Mes secrets »).';
    },
    accomplices: () => [{ name: 'Le hacker', role: 'pirate informatique', loyalty: R.int(20, 45) }],
    label: (x) => `Piratage de la boîte mail de ${x.s.pols[x.s.players.find((q) => q.id !== x.pl.id)!.polId].name}`,
  }),
  offer({
    id: 'y_marche', who: 'chef', w: 0.9, cd: 120,
    from: (x) => ({ who: name(x, 'H'), role: 'PDG d\'un grand groupe de BTP' }),
    subject: 'Un énorme chantier public',
    body: (x, p) => `${p.who} propose de financer discrètement ton parti si son groupe remporte le chantier de la nouvelle ligne à grande vitesse (12 milliards).`,
    gain: '2 M€ pour ton parti',
    level: 5,
    accept: (x) => {
      money(x, 2);
      return 'Le marché est attribué. Une fondation amie verse 2 M€ à ton parti.';
    },
    accomplices: (x, p) => [{ name: p.who, role: 'PDG', loyalty: R.int(40, 70) }, { name: name(x), role: 'ministre des Transports', loyalty: R.int(40, 75) }],
    label: () => 'Marché public arrangé contre un financement politique',
  }),
  offer({
    id: 'y_ecoute', who: 'chef', w: 0.8, cd: 120,
    from: () => ({ who: 'Le directeur du renseignement intérieur', role: 'Note confidentielle' }),
    subject: 'Écouter un opposant',
    body: () => 'Le renseignement propose de mettre sur écoute ton principal opposant et un journaliste qui enquête sur toi.',
    gain: 'tout savoir de tes adversaires (et faire capoter leurs coups)',
    level: 5,
    accept: (x) => {
      x.c.democracy = clamp(x.c.democracy - 3, 0, 100);
      x.pl.flags.ecoute = 1;
      for (const p of Object.values(x.s.pols)) if (p.countryId === x.c.id && p.notoriete > 60) x.pl.knowledge[p.id] = 100;
      return 'Les écoutes commencent. Tu connais maintenant les plans et les vrais visages de tout le monde.';
    },
    accomplices: () => [{ name: 'Le directeur du renseignement', role: 'haut fonctionnaire', loyalty: R.int(55, 80) }, { name: 'Un officier traitant', role: 'agent', loyalty: R.int(35, 65) }],
    label: () => 'Écoutes illégales d\'un opposant et d\'un journaliste',
  }),
  offer({
    id: 'y_chiffres', who: 'chef', w: 1, cd: 120,
    from: (x) => ({ who: 'Ton ministre des Comptes publics', role: 'Note confidentielle' }),
    subject: 'Des chiffres… embellis',
    body: () => 'Ton ministre propose de présenter le déficit et le chômage de façon trompeuse avant les prochaines échéances. « Tout le monde le fait. »',
    gain: '+3 points de popularité tout de suite',
    level: 3,
    accept: (x) => {
      appr(x, 3);
      return 'Les chiffres publiés sont flatteurs. La presse salue tes résultats.';
    },
    accomplices: () => [{ name: 'Le ministre des Comptes publics', role: 'ministre', loyalty: R.int(45, 80) }, { name: 'Un directeur de Bercy', role: 'haut fonctionnaire', loyalty: R.int(30, 60) }],
    label: () => 'Chiffres officiels du déficit et du chômage maquillés',
  }),
  offer({
    id: 'y_justice', who: 'chef', w: 0.8, cd: 150,
    from: (x) => ({ who: name(x), role: 'Un proche' }),
    subject: 'Un coup de pouce à la justice',
    body: (x, p) => `${p.who}, un proche, est visé·e par une enquête pour abus de biens sociaux. Il/elle te demande d'appeler le parquet pour « calmer les choses ». Tu en as les moyens…`,
    gain: 'un proche sauvé, et la justice plus clémente envers toi à l\'avenir',
    level: 4,
    accept: (x) => {
      x.pl.flags.justiceFavor = 1;
      x.c.democracy = clamp(x.c.democracy - 2, 0, 100);
      return 'Un coup de fil, et l\'enquête est classée.';
    },
    accomplices: (x, p) => [{ name: p.who, role: 'proche', loyalty: R.int(70, 95) }, { name: 'Le procureur', role: 'magistrat', loyalty: R.int(30, 60) }],
    label: (x, p) => `Intervention dans une enquête visant ${p.who}`,
  }),
  // ---------- les suites judiciaires d'un secret ----------
  {
    id: 'secret_article', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sec = x.pl.secrets?.find((k) => k.id === p.sec);
      if (!sec) return null;
      const media = R.pick(['Le Canard enchaîné', 'Mediapart', 'Le Monde', 'Libération', 'Le Parisien']);
      const src = sec.accomplices.length ? sec.accomplices.slice().sort((a, b) => a.loyalty - b.loyalty)[0] : null;
      nudge(x.me, { symp: -sec.level * 2.2, cred: -sec.level * 1.6 });
      mom(x, -0.025 * sec.level);
      if (x.chef) x.c.approval = clamp(x.c.approval - sec.level * 1.5, 1, 97);
      addNews(x.s, x.c.id, `${media} : ${x.me.name} — ${sec.label.toLowerCase()}`, 'scandale', media, 'neg');
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `L'AFFAIRE SORT : ${sec.label}`,
        body: `${media} publie l'affaire ce matin${src ? `, visiblement grâce à ${src.name} (${src.role})` : ''}. Les preuves semblent ${sec.level >= 4 ? 'solides' : 'partielles'}. Toutes les chaînes en parlent.`,
        choices: [ch('nier', 'Nier en bloc', 'Déni'), ch('reconnaitre', 'Reconnaître et s\'excuser', 'Transparence'), ...(sec.accomplices.length ? [ch('sacrifier', `Tout mettre sur le dos de ${sec.accomplices[0].name}`, 'Fusible')] : []), ch('complot', 'Dénoncer un complot', 'Contre-attaque')],
        urgent: true,
        p,
      };
    },
    res: {
      nier: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        sec.denied = true;
        if (R.chance(0.7)) schedule(x.s, x.pl, 'secret_enquete', R.int(8, 30), { sec: sec.id });
        else sec.stage = 'clos';
        return 'Tu nies tout. Si les juges trouvent des preuves, ce mensonge pèsera lourd.';
      },
      reconnaitre: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        nudge(x.me, { symp: -2, cred: 1 });
        sec.level = Math.max(1, sec.level - 1);
        if (R.chance(BALANCE.secretInvestigation * 0.8)) schedule(x.s, x.pl, 'secret_enquete', R.int(15, 40), { sec: sec.id });
        else sec.stage = 'clos';
        return 'Tu reconnais les faits. Ça fait mal, mais tu limites la casse devant les juges.';
      },
      sacrifier: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        const a = sec.accomplices.shift();
        if (a && R.chance(0.45)) {
          nudge(x.me, { cred: -5 });
          schedule(x.s, x.pl, 'secret_enquete', R.int(5, 15), { sec: sec.id });
          return `${a.name} refuse de porter le chapeau et parle aux enquêteurs. Catastrophe.`;
        }
        sec.stage = R.chance(0.5) ? 'clos' : sec.stage;
        if (sec.stage !== 'clos') schedule(x.s, x.pl, 'secret_enquete', R.int(20, 50), { sec: sec.id });
        return `${a?.name ?? 'Ton collaborateur'} démissionne et assume tout. Pour l'instant, ça tient.`;
      },
      complot: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        nudge(x.me, { cred: -sec.level, seg: { ouvriers: 2, retraites: 1, cadres: -2 } });
        if (x.party) x.party.cohesion = clamp(x.party.cohesion + 4, 0, 100);
        if (R.chance(BALANCE.secretInvestigation)) schedule(x.s, x.pl, 'secret_enquete', R.int(10, 35), { sec: sec.id });
        return 'Ta base fait bloc. Le reste du pays doute de toi.';
      },
    },
  },
  {
    id: 'secret_enquete', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sec = x.pl.secrets?.find((k) => k.id === p.sec);
      if (!sec || sec.stage === 'clos') return null;
      // zone grise (2N-19) : pas illégal, donc pas d'enquête — seulement l'image
      if (sec.gris) {
        sec.stage = 'clos';
        return null;
      }
      sec.stage = 'enquete';
      nudge(x.me, { symp: -sec.level, cred: -sec.level * 1.2 });
      addNews(x.s, x.c.id, `Le parquet ouvre une enquête visant ${x.me.name}`, 'justice', 'franceinfo', 'neg');
      const canStifle = x.chef && x.c.democracy < 50;
      return {
        from: 'conseiller', role: 'Ton avocat·e', subject: 'Perquisition au QG',
        body: `Les enquêteurs perquisitionnent ton QG au petit matin. ${sec.accomplices[0] ? `${sec.accomplices[0].name} est placé·e en garde à vue.` : ''} Affaire : ${sec.label.toLowerCase()}.`,
        choices: [ch('cooperer', 'Coopérer avec la justice', 'Transparence'), ch('silence', 'Garder le silence', 'Prudence'), ch('attaquer', 'Attaquer les juges dans les médias', 'Contre-attaque'), ...(canStifle ? [ch('etouffer', 'Étouffer l\'affaire', 'Abus de pouvoir')] : [])],
        urgent: true,
        p,
      };
    },
    res: {
      cooperer: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        sec.next = x.s.day + R.int(150, 400);
        schedule(x.s, x.pl, 'secret_proces', sec.next - x.s.day, { sec: sec.id, coop: 1 });
        return 'Tu coopères. Le procès aura lieu dans plusieurs mois, mais ta bonne foi comptera.';
      },
      silence: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        sec.next = x.s.day + R.int(120, 380);
        schedule(x.s, x.pl, 'secret_proces', sec.next - x.s.day, { sec: sec.id });
        return 'Tu ne dis rien. Tes avocats préparent la suite.';
      },
      attaquer: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        nudge(x.me, { cred: -3, seg: { ouvriers: 1, retraites: 1, cadres: -2 } });
        x.c.democracy = clamp(x.c.democracy - 1, 0, 100);
        sec.next = x.s.day + R.int(120, 380);
        schedule(x.s, x.pl, 'secret_proces', sec.next - x.s.day, { sec: sec.id, angry: 1 });
        return 'Tu dénonces des « juges politisés ». Tes soutiens applaudissent, les magistrats beaucoup moins.';
      },
      etouffer: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        sec.stage = 'clos';
        sec.outcome = 'Affaire étouffée';
        x.c.democracy = clamp(x.c.democracy - 6, 0, 100);
        addNews(x.s, x.c.id, `L'enquête visant ${x.me.name} est mystérieusement classée`, 'justice', 'Reuters', 'neg');
        return 'Le dossier disparaît. Le pays glisse un peu plus vers l\'autoritarisme.';
      },
    },
  },
  {
    id: 'secret_proces', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sec = x.pl.secrets?.find((k) => k.id === p.sec);
      if (!sec || sec.stage === 'clos') return null;
      sec.stage = 'proces';
      let sev = sec.level + (sec.denied ? 1 : 0) - (p.coop ? 1 : 0) + (p.angry ? 0.5 : 0) - (x.pl.flags.justiceFavor ? 1 : 0) - (x.c.democracy < 45 ? 2 : 0);
      sev += R.normal(0, 0.8);
      let verdict: string;
      if (sev < 1.8) verdict = 'relaxe';
      else if (sev < 3) verdict = 'amende';
      else if (sev < 4.6) verdict = 'ineligibilite';
      else verdict = 'prison';
      return {
        from: 'conseiller', role: 'Ton avocat·e', subject: 'Le jour du procès',
        body: `Le tribunal rend son jugement dans l'affaire : ${sec.label.toLowerCase()}.\n\nVerdict : ${{ relaxe: 'RELAXE. Tu es blanchi·e.', amende: 'Coupable, condamné·e à une forte amende.', ineligibilite: 'Coupable. Peine d\'inéligibilité avec exécution immédiate.', prison: 'Coupable. Prison ferme.' }[verdict]}`,
        choices: verdict === 'relaxe' ? [ch('ok', 'Savourer')] : [ch('appel', 'Faire appel', 'Recours'), ch('accepter', 'Accepter le jugement')],
        urgent: true,
        p: { ...p, verdict },
      };
    },
    res: {
      ok: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        sec.stage = 'clos';
        sec.outcome = 'Relaxe';
        nudge(x.me, { symp: 4, cred: 3 });
        return 'Tu sors du tribunal sous les applaudissements de tes soutiens.';
      },
      appel: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        if (R.chance(0.4)) {
          sec.level = Math.max(1, sec.level - 1);
          sec.next = x.s.day + R.int(120, 300);
          schedule(x.s, x.pl, 'secret_proces', sec.next - x.s.day, { sec: sec.id, coop: p.coop });
          return 'Ton appel est suspensif : nouveau procès dans quelques mois. En attendant, tu peux continuer.';
        }
        return applyVerdict(x, sec, p.verdict, true);
      },
      accepter: (x, p) => applyVerdict(x, x.pl.secrets!.find((k) => k.id === p.sec)!, p.verdict, false),
    },
  },
  {
    id: 'secret_chantage', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sec = x.pl.secrets?.find((k) => k.id === p.sec);
      if (!sec || sec.stage !== 'cache' || !sec.accomplices.length) return null;
      const a = sec.accomplices.slice().sort((q, r) => q.loyalty - r.loyalty)[0];
      return {
        from: a.name, role: a.role, subject: 'Un message qui glace le sang',
        body: `${a.name} t'écrit : « Je sais ce que je sais sur : ${sec.label.toLowerCase()}. Je veux 0,3 M€ et un poste, sinon je parle à la presse. »`,
        choices: [ch('payer', 'Payer', 'Silence'), ch('refuser', 'Refuser', 'Courage'), ch('menacer', 'Le/la menacer à ton tour', 'Danger')],
        urgent: true,
        p: { ...p, a: a.name },
      };
    },
    res: {
      payer: (x, p) => {
        money(x, -0.3);
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        const a = sec.accomplices.find((q) => q.name === p.a);
        if (a) a.loyalty = clamp(a.loyalty + 25, 0, 100);
        return 'Tu paies. Le silence est acheté… pour l\'instant. Et tu viens d\'ajouter un nouveau secret.';
      },
      refuser: (x, p) => {
        if (R.chance(0.55)) {
          schedule(x.s, x.pl, 'secret_article', R.int(1, 6), { sec: p.sec });
          return 'Tu refuses. Ton maître-chanteur appelle un journaliste dans la foulée…';
        }
        return 'Tu refuses. Il/elle bluffait : rien ne sort.';
      },
      menacer: (x, p) => {
        const sec = x.pl.secrets!.find((k) => k.id === p.sec)!;
        if (R.chance(0.5)) {
          const a = sec.accomplices.find((q) => q.name === p.a);
          if (a) a.loyalty = clamp(a.loyalty + 15, 0, 100);
          return 'Tu as aussi des dossiers sur lui/elle. Il/elle se tait.';
        }
        schedule(x.s, x.pl, 'secret_article', R.int(1, 4), { sec: p.sec });
        sec.level = Math.min(5, sec.level + 1);
        return 'Mauvaise idée : il/elle enregistre tes menaces et les donne à la presse.';
      },
    },
  },
  // ---------- nouveaux événements ----------
  {
    id: 'micro_ouvert', who: 'any', w: 0.9, cd: 90,
    make: (x) => {
      const phrase = R.pick(['« Les retraités, de toute façon, ne votent pas pour nous »', '« Ce sondage, on va le faire mentir, mais franchement je m\'en fous »', '« Lui ? C\'est un imbécile, tout le monde le sait »', '« Les agriculteurs râlent toujours, il faut juste les acheter »', '« Je ne crois pas une seconde à ce que je viens de dire »']);
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: 'Le micro était resté ouvert',
        body: `À la fin d'une interview, un micro est resté ouvert. On t'entend dire : ${phrase}. L'extrait cartonne sur les réseaux.`,
        choices: [ch('excuses', 'S\'excuser', 'Humilité'), ch('contexte', 'Dire que c\'est sorti de son contexte', 'Défense'), ch('assumer', 'Assumer', 'Provocation')],
        urgent: true,
      };
    },
    res: {
      excuses: (x) => {
        nudge(x.me, { symp: -2, cred: -1 });
        return 'Tes excuses limitent la casse.';
      },
      contexte: (x) => {
        if (R.chance(0.5)) {
          nudge(x.me, { cred: -1 });
          return 'L\'argument passe à peu près.';
        }
        nudge(x.me, { cred: -4, symp: -3 });
        return 'La version longue de l\'enregistrement sort : c\'était bien dans le contexte. Aïe.';
      },
      assumer: (x) => {
        nudge(x.me, { symp: -4, noto: 3, cred: -2 });
        return 'Tu assumes. On ne parle que de toi, rarement en bien.';
      },
    },
  },
  {
    id: 'pm_ombre', who: 'chef', w: 3, cd: 90,
    cond: (x) => !!x.gov?.pmId && !!x.s.pols[x.gov.pmId] && x.s.pols[x.gov.pmId].sympathie > x.me.sympathie + 15,
    make: (x) => {
      const pm = x.s.pols[x.gov!.pmId!];
      return {
        from: 'conseiller', role: 'Secrétaire général·e', subject: `${pm.name} te fait de l'ombre`,
        body: `Ton Premier ministre est désormais bien plus populaire que toi (${Math.round(pm.sympathie)} contre ${Math.round(x.me.sympathie)}). Les éditorialistes parlent déjà de lui/elle pour la suite.`,
        choices: [ch('virer', 'Le/la remplacer (fusible)', 'Autorité'), ch('briller', 'Le/la laisser briller', 'Collectif'), ch('cadrer', 'Reprendre la main sur les annonces', 'Contrôle', 1)],
        p: { pm: pm.id },
      };
    },
    res: {
      virer: (x, p) => {
        const pm = x.s.pols[p.pm];
        pm.role = 'Ancien Premier ministre';
        const pool = Object.values(x.s.pols).filter((q) => q.countryId === x.c.id && q.partyId === x.me.partyId && !q.playerId && q.id !== pm.id && !x.gov!.ministers.some((m) => m.polId === q.id));
        const np = pool.sort((a, b) => b.stats.loyaute - a.stats.loyaute)[0];
        if (np) {
          x.gov!.pmId = np.id;
          np.role = 'Premier ministre';
        }
        appr(x, 3);
        return `${pm.name} quitte Matignon. Ta popularité remonte un peu… et tu viens de te faire un rival.`;
      },
      briller: (x) => {
        appr(x, 1);
        return 'Tu joues collectif. Le gouvernement profite de sa popularité.';
      },
      cadrer: (x) => {
        nudge(x.me, { noto: 2 });
        appr(x, 1);
        return 'Les grandes annonces passent désormais par toi.';
      },
    },
  },
  {
    id: 'conseil_ministres', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x) => {
      const g = x.gov;
      if (!g || g.ministers.length < 2) return null;
      const topics: [string, string, string, string, Record<string, number>, Record<string, number>][] = [
        ['Armées', 'Éducation', 'Les Armées veulent 3 milliards de plus, l\'Éducation aussi.', 'défense', { retraites: 2 }, { intermediaires: 2, jeunes: 1 }],
        ['Écologie', 'Économie et Finances', 'L\'Écologie veut une taxe sur les jets privés, Bercy craint la fuite des grandes fortunes.', 'fiscalité verte', { jeunes: 2, cadres: 1 }, { artisans: 2 }],
        ['Intérieur', 'Justice', 'L\'Intérieur veut des comparutions immédiates partout, la Justice manque de magistrats.', 'sécurité', { retraites: 2, artisans: 1 }, { cadres: 1, intermediaires: 1 }],
        ['Santé', 'Comptes publics', 'La Santé réclame un plan pour les urgences, les Comptes publics veulent geler les dépenses.', 'hôpital', { retraites: 2, intermediaires: 1 }, { cadres: 1 }],
        ['Agriculture', 'Écologie', 'L\'Agriculture veut suspendre une norme sur les pesticides, l\'Écologie s\'y oppose.', 'pesticides', { agriculteurs: 3 }, { jeunes: 2 }],
        ['Travail', 'Économie et Finances', 'Le Travail veut un coup de pouce au SMIC, Bercy veut baisser les charges.', 'salaires', { ouvriers: 2, employes: 2 }, { artisans: 2 }],
        ['Affaires étrangères', 'Armées', 'Le Quai d\'Orsay veut une médiation à Ormuz, les Armées veulent envoyer une frégate.', 'Ormuz', { cadres: 1 }, { retraites: 1 }],
      ];
      const valid = topics.filter(([a, b]) => g.ministers.some((m) => m.portfolio === a) && g.ministers.some((m) => m.portfolio === b));
      const tp = valid.length ? R.pick(valid) : topics[0];
      const ma = g.ministers.find((m) => m.portfolio === tp[0]) ?? g.ministers[0];
      const mb = g.ministers.find((m) => m.portfolio === tp[1]) ?? g.ministers[1];
      const na = x.s.pols[ma.polId]?.name ?? tp[0];
      const nb = x.s.pols[mb.polId]?.name ?? tp[1];
      return {
        from: 'conseiller', role: 'Secrétaire général·e', subject: `Conseil des ministres : arbitrage sur ${tp[3]}`,
        body: `${tp[2]}\n\n• ${na} (${tp[0]})\n• ${nb} (${tp[1]})\n\nTu tranches.`,
        choices: [ch('a', `Donner raison à ${na}`, tp[0]), ch('b', `Donner raison à ${nb}`, tp[1]), ch('c', 'Couper la poire en deux', 'Compromis')],
        p: { a: ma.polId, b: mb.polId, sa: tp[4], sb: tp[5] },
      };
    },
    res: {
      a: (x, p) => {
        const a = x.s.pols[p.a];
        const b = x.s.pols[p.b];
        if (a) a.stats.loyaute = clamp(a.stats.loyaute + 6, 0, 100);
        if (b) b.stats.loyaute = clamp(b.stats.loyaute - 6, 0, 100);
        nudge(x.me, { seg: p.sa });
        return `${a?.name ?? 'Ton ministre'} est ravi·e. ${b?.name ?? 'L\'autre'} encaisse… et s\'en souviendra.`;
      },
      b: (x, p) => {
        const a = x.s.pols[p.a];
        const b = x.s.pols[p.b];
        if (b) b.stats.loyaute = clamp(b.stats.loyaute + 6, 0, 100);
        if (a) a.stats.loyaute = clamp(a.stats.loyaute - 6, 0, 100);
        nudge(x.me, { seg: p.sb });
        return `${b?.name ?? 'Ton ministre'} l\'emporte. ${a?.name ?? 'L\'autre'} fait la tête.`;
      },
      c: (x) => {
        if (x.gov?.mods) x.gov.mods.deficit += 0.05;
        return 'Personne n\'est content, personne n\'est fâché. Ça coûte un peu au budget.';
      },
    },
  },
  {
    id: 'voeux', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({
      from: 'dircom', role: 'Directeur·rice de la com', subject: x.chef ? 'Les vœux du 31 décembre' : 'Tes vœux pour la nouvelle année',
      body: x.chef ? 'Ce soir, 20 h : tes vœux aux Français. Douze millions de téléspectateurs. Quel cap pour l\'année ?' : 'Tous les responsables publient leurs vœux ce soir. Quel ton choisis-tu ?',
      choices: [ch('rassembleur', 'Rassembleur et apaisé', 'Unité'), ch('combatif', 'Combatif : « l\'année de toutes les batailles »', 'Énergie'), ch('annonce', 'Une annonce choc', 'Surprise'), ch('sobre', 'Sobre et court', 'Sobriété')],
      urgent: true,
    }),
    res: {
      rassembleur: (x) => {
        appr(x, 2);
        nudge(x.me, { cred: 1 });
        return 'Un discours apaisé, salué même par certains opposants.';
      },
      combatif: (x) => {
        nudge(x.me, { seg: { ouvriers: 1, retraites: 1 }, noto: 1 });
        mom(x, 0.02);
        return 'Ton camp est galvanisé.';
      },
      annonce: (x) => {
        if (R.chance(0.5)) {
          appr(x, 3);
          mom(x, 0.03);
          return 'Ton annonce fait la une de tous les journaux du 1er janvier.';
        }
        nudge(x.me, { cred: -2 });
        return 'L\'annonce tombe à plat : personne ne comprend ce que tu veux faire.';
      },
      sobre: (x) => {
        nudge(x.me, { cred: 1 });
        return 'Sobre, efficace. On salue ta retenue.';
      },
    },
  },
  {
    id: 'putsch_parti', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      if (!x.party) return null;
      const founder = x.party.created || x.party.leaderId === x.me.id;
      return {
        from: 'conseiller', role: 'Bureau politique', subject: founder ? 'Fronde massive dans ton parti' : 'Motion de défiance contre toi',
        body: founder
          ? `La confiance des cadres de ${x.party.short} est au plus bas (${Math.round(x.pl.partyConfidence ?? 0)}/100). Une partie des élus menace de partir.`
          : `Les cadres de ${x.party.short} ne te font plus confiance (${Math.round(x.pl.partyConfidence ?? 0)}/100). Une motion de défiance est déposée : ils veulent une primaire pour te remplacer.`,
        choices: [ch('ceder', 'Lâcher du lest (postes, ligne)', 'Compromis'), ch('tenir', 'Tenir tête', 'Autorité'), ch('vote', 'Demander un vote des militants', 'Démocratie', 1)],
        urgent: true,
      };
    },
    res: {
      ceder: (x) => {
        x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 30) + 20, 0, 100);
        if (x.party) x.party.cohesion = clamp(x.party.cohesion + 8, 0, 100);
        nudge(x.me, { cred: -2 });
        return 'Tu distribues des postes et tu infléchis ta ligne. La fronde se calme.';
      },
      tenir: (x) => {
        if (R.chance(0.5)) {
          x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 30) + 10, 0, 100);
          return 'Ton autorité s\'impose : les frondeurs rentrent dans le rang.';
        }
        if (x.party) {
          x.party.elus = Math.round(x.party.elus * 0.8);
          x.party.members = Math.round(x.party.members * 0.9);
          x.party.cohesion = clamp(x.party.cohesion - 15, 0, 100);
        }
        const c = candidacyOf(x.s, x.me.id);
        if (c && x.party && !x.party.created) c.momentum -= 0.08;
        return 'Une partie des élus claque la porte avec fracas.';
      },
      vote: (x) => {
        const win = R.chance(clamp(0.35 + x.me.stats.charisme / 200 + x.me.sympathie / 200, 0.1, 0.9));
        if (win) {
          x.pl.partyConfidence = 70;
          return 'Les militants votent massivement pour toi. Ta légitimité est renforcée.';
        }
        x.pl.partyConfidence = 40;
        const c = candidacyOf(x.s, x.me.id);
        if (c && x.party && !x.party.created) {
          c.status = 'retire';
          return 'Les militants te désavouent : le parti investira quelqu\'un d\'autre. Tu peux encore partir fonder ton propre mouvement…';
        }
        return 'Tu perds le vote de peu. Tu restes, mais affaibli·e.';
      },
    },
  },
  {
    id: 'montre_luxe', who: 'any', w: 2, cd: 120,
    cond: (x) => normAvatar(x.me.avatar).watch === 'luxe',
    make: (x) => ({
      from: 'dircom', role: 'Directeur·rice de la com', subject: 'Ta montre fait polémique',
      body: 'Un internaute a zoomé sur ton poignet pendant ton dernier passage télé : ta montre coûterait le prix d\'une voiture. « Bling-bling » est en tendance.',
      choices: [ch('cadeau', 'Dire que c\'est un cadeau de famille', 'Défense'), ch('enlever', 'Ne plus la porter', 'Humilité'), ch('assumer', 'Assumer : « j\'ai réussi »', 'Provocation')],
    }),
    res: {
      cadeau: (x) => {
        nudge(x.me, { symp: -1 });
        return 'L\'explication passe moyennement.';
      },
      enlever: (x) => {
        x.me.avatar = { ...normAvatar(x.me.avatar), watch: 'classique' };
        nudge(x.me, { symp: 1 });
        return 'La montre disparaît de ton poignet. L\'affaire retombe.';
      },
      assumer: (x) => {
        nudge(x.me, { seg: { artisans: 2, ouvriers: -3, precaires: -3 }, noto: 2 });
        return 'Tu assumes. Les patrons sourient, les classes populaires beaucoup moins.';
      },
    },
  },
  {
    id: 'relooking', who: 'any', w: 1, cd: 150,
    make: (x) => {
      const cur = normAvatar(x.me.avatar).outfit;
      const opts = [
        ['costume', 'Plus présidentiel : costume-cravate'],
        ['veste_jean', 'Plus proche des gens : veste et jean'],
        ['terrain', 'Plus terrain : tenue de terrain'],
        ['col_roule', 'Plus moderne : col roulé'],
      ].filter(([id]) => id !== cur);
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: 'Proposition de relooking',
        body: `Ton équipe trouve que ton image actuelle (${OUTFIT_BY_ID[cur!]?.name.toLowerCase()}) ne colle plus à ta campagne. Une conseillère en image propose un relooking.`,
        choices: [...opts.slice(0, 3).map(([id, l]) => ch('o_' + id, l, 'Relooking')), ch('non', 'Garder mon style', 'Constance')],
      };
    },
    res: new Proxy({}, {
      get: (_t, key: string) => (x: Ctx) => {
        if (key === 'non') {
          nudge(x.me, { cred: 0.5 });
          return 'Tu gardes ton style. La constance, ça compte aussi.';
        }
        const id = key.slice(2);
        x.me.avatar = { ...normAvatar(x.me.avatar), outfit: id, tie: id === 'costume' ? 0 : -1, outfitSince: x.s.day };
        addNews(x.s, x.c.id, `Le nouveau look de ${x.me.name} fait parler`, 'media');
        return `Nouveau look : ${OUTFIT_BY_ID[id]?.name.toLowerCase()}. Les magazines en parlent. Va voir ta garde-robe dans « Personnage ».`;
      },
    }) as any,
  },
];

function applyVerdict(x: Ctx, sec: Secret, verdict: string, afterAppeal: boolean): string {
  sec.stage = 'clos';
  const pre = afterAppeal ? 'Ton appel est rejeté. ' : '';
  if (verdict === 'amende') {
    sec.outcome = 'Condamnation à une amende';
    money(x, -0.2);
    nudge(x.me, { symp: -3, cred: -3 });
    addNews(x.s, x.c.id, `${x.me.name} condamné·e à une forte amende`, 'justice', 'Le Monde', 'neg');
    return pre + 'Tu paies une forte amende. Ta réputation en prend un coup.';
  }
  if (verdict === 'ineligibilite') {
    const years = R.int(2, 5);
    sec.outcome = `Inéligibilité de ${years} ans`;
    x.pl.flags.ineligibleUntil = x.s.day + years * 365;
    const c = candidacyOf(x.s, x.me.id);
    if (c) c.status = 'retire';
    nudge(x.me, { symp: -6, cred: -8 });
    if (x.chef) x.c.approval = clamp(x.c.approval - 10, 1, 97);
    addNews(x.s, x.c.id, `Coup de tonnerre : ${x.me.name} condamné·e à ${years} ans d'inéligibilité`, 'justice', 'franceinfo', 'neg');
    return pre + `${years} ans d'inéligibilité avec exécution immédiate : tu ne peux plus être candidat·e. Ton camp doit trouver quelqu'un d'autre.`;
  }
  sec.outcome = 'Prison ferme';
  addNews(x.s, x.c.id, `${x.me.name} condamné·e à de la prison ferme`, 'justice', 'Reuters', 'neg');
  if (x.chef) losePower(x, 'Condamné·e à de la prison ferme');
  else {
    x.pl.gameOver = { reason: 'Condamné·e à de la prison ferme', day: x.s.day };
    x.me.role = 'Condamné·e';
    const c = candidacyOf(x.s, x.me.id);
    if (c) c.status = 'retire';
  }
  return pre + 'Prison ferme. C\'est la fin de ta carrière politique.';
}
