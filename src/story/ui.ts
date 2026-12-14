import {mixGain,onMix} from "../client/audio-mix";
// The story's screen layer: captions, the objective, mission titles, choices, cards and the fade to black. Plain
// DOM on <body>, outside the game's #hud, so it still shows while the HUD is hidden for a watched scene.
import "./story.css";
import type { StoryUi } from "./types";
import {onLocaleChange,gameLocale} from "../client/locale";
import {subtitleChannel,subtitleText} from "../client/subtitles";
import {localizeMarkup,setUiText,uiText} from "../client/ui-text";

export function createStoryUi(signal?: AbortSignal): StoryUi {
  const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, name = "", text = "", localize = true) => {
    const el = document.createElement(tag);
    el.className = name;
    if(localize)setUiText(el,text);else el.textContent=text;
    parent.append(el);
    return el;
  };
  const layer = add(document.body, "div", "story-ui");
  const black = add(layer, "div", "story-black"), film = add(layer, "div", "story-film"), card = add(layer, "div", "story-card");
  const loading = add(layer, "div", "story-loading"), status = add(loading, "span"), retry = add(loading, "button", "story-retry", "Retry");
  loading.hidden = retry.hidden = true;
  status.setAttribute("role", "status");
  let revealStatus = 0, waiting = "";
  // Films sit beside the page, wherever the build is served from.
  let activeVideo: HTMLVideoElement | undefined;
  let stopFilm: (() => void) | undefined;
  const at = (file: string) => new URL(`./film/${file}`, document.baseURI).href;
  const objective = add(layer, "div", "story-objective"), title = add(layer, "div", "story-title");
  const caption = add(layer, "div", "story-caption"), hint = add(layer, "div", "story-hint");
  const choice = add(layer, "div", "story-choice");
  caption.setAttribute("aria-live", "polite");
  let endFade = () => {};
  let cue: Parameters<StoryUi["caption"]> | undefined;
  function renderCaption() {
    caption.replaceChildren();
    if (!cue) return;
    const [speaker, text, channel, note] = cue;
    caption.lang = gameLocale();
    // The screenplay's age and extra numbers identify the take, while the subtitle uses the speaker name.
    const who = add(caption, "div", "who", speaker.replace(/-\d+$/, ""), false);
    if (channel) add(who, "small", "", subtitleChannel(channel), false);
    if (text) add(caption, "p", channel ? "voice" : "", subtitleText(text), false);
    else if (note) add(caption, "p", "take", `[${subtitleText(note)}]`, false);
  }
  const stopLocalizing = onLocaleChange(()=>{renderCaption();localizeMarkup(layer);});

  /** A yes/no ask that never takes the controls away: keys 1 and 2 or a click. Resolves "yes" or "no". */
  function ask(prompt: string, on: boolean): Promise<"yes" | "no"> {
    choice.replaceChildren();
    if (!on) return Promise.resolve("no");
    add(choice, "p", "ask", prompt);
    const answers = [add(choice, "button", "option", "Yes · 1"), add(choice, "button", "option", "No · 2")];
    return new Promise(done => {
      const key = (event: KeyboardEvent) => {
        if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.code !== "Digit1" && event.code !== "Numpad1" && event.code !== "Digit2" && event.code !== "Numpad2") return;
        if (document.querySelector("dialog[open]") || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
        event.preventDefault(); event.stopPropagation();
        finish(event.code.endsWith("1") ? "yes" : "no");
      };
      const finish = (answer: "yes" | "no") => {
        window.removeEventListener("keydown", key, true);
        answers.forEach(button => (button.onclick = null));
        choice.classList.remove("open");
        setTimeout(() => choice.replaceChildren(), 250);
        done(answer);
      };
      answers[0].onclick = () => finish("yes");
      answers[1].onclick = () => finish("no");
      choice.classList.add("open");
      window.addEventListener("keydown", key, { capture: true, signal });
    });
  }

  return {
    loading(message = "", again) {
      // The same black covers scenery and cast. Keep short waits silent, including
      // a change of phase, and show failures as soon as Retry can do something.
      if (message === waiting && !again) return;
      waiting = message;
      loading.hidden = !message;
      retry.hidden = !again;
      retry.onclick = again ?? null;
      if (!message || again || status.textContent) {
        clearTimeout(revealStatus);
        revealStatus = 0;
        setUiText(status, message);
      } else if (!revealStatus) {
        revealStatus = window.setTimeout(() => {
          revealStatus = 0;
          setUiText(status, waiting);
        }, 650);
      }
    },
    caption(...line) { cue = line; renderCaption(); },
    clearCaption() { cue = undefined; renderCaption(); },
    objective(text) {
      objective.replaceChildren();
      if (text) { add(objective, "small", "", "Objective"); add(objective, "span", "", text); }
    },
    title(text) {
      title.replaceChildren();
      const line = add(title, "span", "", text);
      line.addEventListener("animationend", () => line.remove());
    },
    black(on, seconds = .3) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) seconds = 0;
      endFade();
      const opacity = on ? "1" : "0";
      // A title card or a skipped opening may have already finished this fade.
      if ((black.style.opacity || "0") === opacity) return Promise.resolve();
      // Reading the layout first makes a fade asked for as soon as the layer is built still run.
      void black.offsetWidth;
      black.style.transition = `opacity ${seconds}s linear`;
      black.style.opacity = opacity;
      // The browser starts a transition a frame or two late, so the timer ends it: the screen is at its final
      // value when this resolves. A new fade ends the one before it the same way.
      return new Promise(done => {
        // A discarded scene must never resume its beat after a fade.
        const end = () => { clearTimeout(timer); black.style.transition = "none"; if (!signal?.aborted) done(); };
        const timer = setTimeout(end, seconds * 1000);
        endFade = end;
        if (seconds <= 0) end();
      });
    },
    card(lines = []) {
      card.replaceChildren();
      for (const line of lines) add(card, "p", "", line);
    },
    film(id, note, muted, options) {
      stopFilm?.();
      const video = add(film, "video");
      activeVideo = video;
      video.playsInline = true;
      video.muted = muted;
      const releaseMix = onMix(() => { video.volume = mixGain(); });
      return new Promise<void>(done => {
        let timer: ReturnType<typeof setTimeout>;
        let titled = false;
        const finish = () => {
          clearTimeout(timer);
          releaseMix();
          stopFilm = undefined;
          activeVideo = undefined;
          video.onended = video.onerror = video.ontimeupdate = null;
          video.pause();
          video.removeAttribute("src");
          video.load();
          film.replaceChildren();
          if (options?.title) title.replaceChildren();
          done();
        };
        const fallback = () => {
          if (activeVideo !== video) return;
          if (options?.optional) { finish(); return; }
          activeVideo = undefined;
          clearTimeout(timer);
          video.pause();
          film.replaceChildren();
          const img = add(film, "img");
          img.alt = uiText(note);
          img.onerror = () => {
            if (img.parentElement === film) { img.remove(); add(film, "p", "shot", note); }
          };
          img.src = at(`stills/${id}.webp`);
          timer = setTimeout(finish, 4000);
        };
        // A stalled download can have neither an error nor an ended event.
        const watchdog = () => {
          if (activeVideo !== video) return;
          clearTimeout(timer);
          timer = setTimeout(fallback, options?.optional ? 3000 : 8000);
        };
        stopFilm = finish;
        video.onended = () => {
          if (matchMedia("(prefers-reduced-motion: reduce)").matches) { finish(); return; }
          const fade = video.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: "forwards" });
          fade.onfinish = () => { if (activeVideo === video) finish(); };
        };
        video.onerror = fallback;
        video.ontimeupdate = () => {
          watchdog();
          if (!titled && options?.title && video.currentTime >= (options.start ?? 0) + 1.2) {
            titled = true;
            add(title, "span", "", options.title);
          }
        };
        video.src = at(`cutscenes/${id}.mp4`);
        if (options?.start) video.currentTime = options.start;
        watchdog();
        void video.play().catch(fallback);
      });
    },
    stopFilm() { stopFilm?.(); },
    muteFilm(muted) { if (activeVideo && activeVideo.muted !== muted) activeVideo.muted = muted; },
    hint(text = "") { setUiText(hint,text); },
    choose(prompt) { return ask(prompt, true); },
    dispose() { stopLocalizing();clearTimeout(revealStatus);stopFilm?.();endFade();layer.remove(); },
  };
}
