import portuguese from "../content/subtitles-pt-BR.json";
import {onLocaleChange, gameLocale} from "./locale";

const english: Readonly<Record<string, string>> = {
  "Três": "Three", "Dois": "Two", "Um": "One", "Valeu!": "Thanks!",
  "Sim, chefe.": "Yes, boss.", "Vem cá.": "Come here.",
  "Seu Léo! O senhor não teve alta!": "Mr. Léo! You haven't been discharged!",
  "Bom dia, cria.": "Morning, cria.",
  "Foi mal a coronhada. O relógio dele tava adiantado.": "Sorry about the gun butt. His watch was fast.",
  "Meu relógio tá certo. Tu vai na caçamba.": "My watch is right. You're in the back.",
  "Era do Fabinho.": "Was Fabinho's.",
  "Veste.": "Put it on.",
  "Coé, bonde. Tô na escuta até a bateria acabar.": "Coé, bonde. I'm on the radio till the battery dies.",
  "Laje da Babilônia acesa. Tem gente de tubo no ombro.": "Babilônia rooftops are lit. Guys with tubes on their shoulders.",
  "Tubo! Laje da direita!": "Rocket! Right-hand roof!",
  "Tomei. Ainda anda.": "Took one. Still rolling.",
  "A frente aguenta mais duas.": "The front takes two more.",
  "Fogos na Tabajaras! Os homi tão subindo a Ladeira!": "Fireworks on the Tabajaras! The cops are coming up the Ladeira!",
  "Acharam a casa vazia. Tão abrindo a geladeira do Neblina.": "They found the house empty. They're opening Neblina's fridge.",
  "Deixa. Só tem cerveja.": "Let them. It's only beer.",
  "Ih. Me viram. Tão subindo pro—": "Uh-oh. They've seen me. They're coming up to—",
  "Kauã? Kauã.": "Kauã? Kauã.",
  "Depois.": "Later.",
  "De novo.": "Again.",
  "Biel, não freia.": "Biel, don't brake.",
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
  let source = "", renderText = () => "", side:"ally"|"enemy"|undefined;
  function render() {
    node.lang = gameLocale();
    const text=renderText(),end=side&&text.startsWith("[")?text.indexOf("]")+1:0;
    if(!end){node.textContent=text;return;}
    const tag=document.createElement("span");tag.className="raid-tag "+side;tag.textContent=text.slice(0,end);
    node.replaceChildren(tag,text.slice(end));
  }
  onLocaleChange(render);
  return {
    show(line: string, display: () => string, faction?:"ally"|"enemy") {
      side=faction;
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
