// 2R-08 · Le jeu en anglais et en espagnol. Les textes de l'interface passent par un dictionnaire
// (src/data/json/i18n.json) : un traducteur parcourt l'écran et remplace chaque texte français connu.
// Les événements, dialogues et noms propres restent en français pour l'instant. Tout marche hors ligne.
import dict from './data/json/i18n.json';

export type Lang = 'fr' | 'en' | 'es';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
];
export function currentLang(): Lang {
  try {
    const l = localStorage.getItem('pouvoir_lang');
    return l === 'en' || l === 'es' ? l : 'fr';
  } catch {
    return 'fr';
  }
}
export function setLang(l: Lang) {
  if (l === 'fr') localStorage.removeItem('pouvoir_lang');
  else localStorage.setItem('pouvoir_lang', l);
  location.reload();
}

const D = dict as unknown as Record<'en' | 'es', Record<string, string>>;
/** Quelques textes qui contiennent un nombre. */
const RULES: Record<'en' | 'es', [RegExp, string][]> = {
  en: [[/^Répondre \((\d+)\)$/, 'Respond ($1)'], [/^(\d+) jours passés\.$/, '$1 days passed.'], [/^1 jour passé\.$/, '1 day passed.'], [/^(\d+) créneaux?$/, '$1 slot(s)']],
  es: [[/^Répondre \((\d+)\)$/, 'Responder ($1)'], [/^(\d+) jours passés\.$/, 'Han pasado $1 días.'], [/^1 jour passé\.$/, 'Ha pasado 1 día.'], [/^(\d+) créneaux?$/, '$1 franja(s)']],
};

/** Traduit un texte (pour le code) ; renvoie le texte français s'il n'y a pas de traduction. */
export function t(fr: string): string {
  const l = currentLang();
  if (l === 'fr') return fr;
  return D[l][fr] ?? fr;
}
function translate(l: 'en' | 'es', s: string): string | null {
  const k = s.trim();
  if (!k || k.length > 160) return null;
  const v = D[l][k];
  if (v !== undefined) return s.replace(k, v);
  for (const [re, rep] of RULES[l]) if (re.test(k)) return s.replace(k, k.replace(re, rep));
  return null;
}
const ATTRS = ['placeholder', 'title', 'aria-label'];
function walk(l: 'en' | 'es', root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    const v = translate(l, root.nodeValue ?? '');
    if (v !== null && v !== root.nodeValue) root.nodeValue = v;
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable) return;
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur) {
      const v = translate(l, cur);
      if (v !== null && v !== cur) el.setAttribute(a, v);
    }
  }
  for (const c of Array.from(el.childNodes)) walk(l, c);
}

/** Lance le traducteur de l'écran (à appeler une fois au démarrage). */
export function startTranslator() {
  const l = currentLang();
  if (l === 'fr' || typeof MutationObserver === 'undefined') return;
  document.documentElement.lang = l;
  walk(l, document.body);
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') walk(l, m.target);
      else if (m.type === 'attributes') walk(l, m.target);
      else m.addedNodes.forEach((n) => walk(l, n));
    }
  });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
