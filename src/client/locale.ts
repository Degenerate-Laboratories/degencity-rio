export type Locale = "en" | "pt-BR";

const key = "rio-locale";
const previousKey = "rio-subtitle-locale";
const listeners = new Set<() => void>();

function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "pt-BR";
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(key) ?? localStorage.getItem(previousKey);
    if (isLocale(saved)) return saved;
  } catch { /* Storage can be blocked. */ }
  for (const language of navigator.languages ?? [navigator.language]) {
    const base = language.toLowerCase().split("-")[0];
    if (base === "pt") return "pt-BR";
    if (base === "en") return "en";
  }
  return "en";
}

let locale = initialLocale();

export function gameLocale() {
  return locale;
}

export function onLocaleChange(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setLocale(next: Locale) {
  try { localStorage.setItem(key, next); } catch { /* The choice still applies for this visit. */ }
  if (next === locale) return;
  locale = next;
  document.documentElement.lang = locale;
  for (const listener of listeners) listener();
}

export function bindLanguageControls(root: ParentNode) {
  document.documentElement.lang = locale;
  const selects = root.querySelectorAll<HTMLSelectElement>("select[data-language]");
  const buttons = root.querySelectorAll<HTMLButtonElement>("button[data-language]");
  function sync() {
    for (const select of selects) select.value = locale;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.value === locale));
  }
  for (const select of selects) select.addEventListener("change", () => {
    if (isLocale(select.value)) setLocale(select.value);
  });
  for (const button of buttons) button.addEventListener("click", () => {
    if (isLocale(button.value)) setLocale(button.value);
  });
  sync();
  onLocaleChange(sync);
}
