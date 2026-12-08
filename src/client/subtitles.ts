import portuguese from "../content/subtitles-pt-BR.json";
import {onLocaleChange, gameLocale} from "./locale";

const english: Readonly<Record<string, string>> = {
  "Três": "Three", "Dois": "Two", "Um": "One", "Valeu!": "Thanks!",
  "Sim, chefe.": "Yes, boss.", "Vem cá.": "Come here.",
};
const ptBR: Readonly<Record<string, string>> = portuguese;
const ptChannels: Readonly<Record<string, string>> = {
  PHONE: "TELEFONE", RADIO: "RÁDIO", TAPE: "GRAVAÇÃO", "O.S.": "FORA DE CENA", POLICE: "POLÍCIA",
};

export function subtitleText(source: string) {
  const translations = gameLocale() === "pt-BR" ? ptBR : english;
  return Object.hasOwn(translations, source) ? translations[source] : source;
}

export function subtitleChannel(channel: string) {
  return gameLocale() === "pt-BR" && Object.hasOwn(ptChannels, channel) ? ptChannels[channel] : channel;
}

export function createHudSubtitles(node: HTMLElement) {
  let source = "", renderText = () => "";
  function render() {
    node.lang = gameLocale();
    node.textContent = renderText();
  }
  onLocaleChange(render);
  return {
    show(line: string, display: () => string) {
      source = line;
      renderText = display;
      render();
    },
    isShowing(line: string) { return source === line; },
  };
}

export function bilingualSubtitle(portuguese: string, english?: string) {
  if (gameLocale() === "pt-BR" || !english) return portuguese;
  const speaker = /^([^:\n]+: )/.exec(portuguese)?.[1] ?? "";
  return speaker + english;
}
