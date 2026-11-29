// Le double clic de confirmation : dès que ton personnage dit ou décide quelque chose (réponses d'interview, de débat,
// de meeting, décisions des messages…), le premier clic sélectionne la réponse et le second la valide.
// Fini les réponses envoyées par erreur. Les mini-jeux (où le timing compte) et les simples réglages n'y sont pas soumis.
const SEL = '.answer, .choice, [data-confirm]';
let armed: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function disarm() {
  if (timer) clearTimeout(timer);
  timer = null;
  armed?.classList.remove('armed');
  armed = null;
}

export const confirmOn = () => !localStorage.getItem('pouvoir_noconfirm');

export function installConfirmClicks() {
  window.addEventListener(
    'click',
    (e) => {
      if (!confirmOn()) return;
      const el = (e.target as HTMLElement | null)?.closest?.(SEL) as HTMLElement | null;
      if (!el || el.closest('[data-noconfirm]') || (el as HTMLButtonElement).disabled) {
        disarm();
        return;
      }
      // second clic sur la même réponse : on laisse passer, c'est validé
      if (armed === el && document.contains(el)) {
        disarm();
        return;
      }
      // premier clic : on sélectionne seulement
      e.stopPropagation();
      e.preventDefault();
      disarm();
      armed = el;
      el.classList.add('armed');
      timer = setTimeout(disarm, 6000);
    },
    true,
  );
  // Échap annule la sélection
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && armed) disarm();
  });
}
