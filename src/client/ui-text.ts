import captions from "../content/subtitles-pt-BR.json";
import interfaceCopy from "../content/interface-pt-BR.json";
import {gameLocale,type Locale} from "./locale";

const translations: Readonly<Record<string, string>> = { ...captions, ...interfaceCopy };
const token = /\{(\d+)\}/g;
const normalize = (text: string) => text.trim().replace(/\s+/g, " ");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const insert = (text: string, values: readonly (string | number)[]) =>
  text.replace(token, (literal, index: string) => String(values[Number(index)] ?? literal));

type Pattern = { expression: RegExp; translation: string; positions: number[] };
let patterns: Map<string, Pattern[]> | undefined;

function templatePatterns() {
  const result = new Map<string, Pattern[]>();
  // Longest fixed phrases first. Generic separators such as "{0} · {1}" have no translatable copy.
  const sources = Object.keys(translations).filter(source => /\{\d+\}/.test(source))
    .sort((a, b) => b.replace(token, "").length - a.replace(token, "").length);
  for (const source of sources) {
    const fragments = source.split(/\{\d+\}/);
    const prefix = fragments[0], suffix = fragments.at(-1) ?? "";
    const first = /^\S+(?=\s|$)/.exec(prefix.trimEnd())?.[0];
    const last = /\S+$/.exec(suffix)?.[0];
    const bucketKey = first && /\p{L}{2}/u.test(first) ? "first:" + first
      : last && /\p{L}{2}/u.test(last) ? "last:" + last : undefined;
    if (!bucketKey) continue;
    const positions: number[] = [];
    let expression = "", left = 0;
    for (const match of source.matchAll(token)) {
      expression += escape(source.slice(left, match.index)) + "(.*?)";
      positions.push(Number(match[1]));
      left = match.index + match[0].length;
    }
    expression += escape(source.slice(left));
    const bucket = result.get(bucketKey) ?? [];
    bucket.push({ expression: new RegExp("^" + expression + "$", "u"), translation: translations[source], positions });
    result.set(bucketKey, bucket);
  }
  return result;
}

export function uiText(source: string, ...values: (string | number)[]): string {
  if (gameLocale() === "en") return values.length ? insert(source, values) : source;
  const key = normalize(source);
  if (!key) return source;
  if (values.length) return insert(Object.hasOwn(translations, key) ? translations[key] : source, values.map(v => typeof v === "string" ? uiText(v) : v));
  if (Object.hasOwn(translations, key)) return source.replace(source.trim(), () => translations[key]);
  patterns ??= templatePatterns();
  const first = /^\S+/.exec(key)?.[0], last = /\S+$/.exec(key)?.[0];
  for (const bucketKey of ["first:" + first, "last:" + last]) {
    for (const {expression, translation, positions} of patterns.get(bucketKey) ?? []) {
      const match = expression.exec(key);
      if (!match) continue;
      const args: string[] = [];
      positions.forEach((position, index) => { args[position] = uiText(match[index + 1]); });
      return insert(translation, args);
    }
  }
  const parts = source.split(/( · | → | \/ )/);
  return parts.length > 1 ? parts.map((part, i) => i % 2 ? part : uiText(part)).join("") : source;
}

const fixedLanguage = "script, style, textarea, kbd, button[data-language], [data-language-neutral], #subtitles, .story-caption, .ef-caption";
const attributes = ["aria-label", "aria-description", "title", "alt", "placeholder"] as const;
const sourceText = new WeakMap<Text, { source: string; visible: string; locale: Locale }>();
const sourceAttributes = new WeakMap<Element, Map<string, { source: string; visible: string }>>();

export function setUiText(node: Node, source: string | null) {
  const previous = node.firstChild instanceof Text ? sourceText.get(node.firstChild) : undefined;
  const locale = gameLocale();
  if(previous?.source === source && previous.locale === locale && previous.visible === node.textContent) return;
  const visible = uiText(source ?? "");
  if (node.textContent !== visible) node.textContent = visible;
  if (node.firstChild instanceof Text) sourceText.set(node.firstChild, { source: source ?? "", visible, locale });
}

/** Translate HTML built from static markup without touching markup, controls, or saved content. */
export function localizeMarkup(root: HTMLElement) {
  const locale = gameLocale();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.data.trim() || node.parentElement?.closest(fixedLanguage)) continue;
    const last = sourceText.get(node);
    const source = last?.visible === node.data ? last.source : node.data;
    const visible = uiText(source);
    if (visible !== node.data) node.data = visible;
    sourceText.set(node, {source, visible, locale});
  }
  const selector = attributes.map(name => "[" + name + "]").join(",");
  const nodes = [root, ...root.querySelectorAll(selector)];
  for (const node of nodes) {
    if (node.closest(fixedLanguage)) continue;
    const saved = sourceAttributes.get(node) ?? new Map();
    for (const attr of attributes) {
      const current = node.getAttribute(attr);
      if (!current) continue;
      const last = saved.get(attr);
      const source = last?.visible === current ? last.source : current;
      const visible = uiText(source);
      if (current !== visible) node.setAttribute(attr, visible);
      saved.set(attr, {source, visible});
    }
    if (saved.size) sourceAttributes.set(node, saved);
  }
}
