// The story's screen layer: captions, the objective, mission titles, cards and the fade to black. Plain DOM on
// <body>, outside the game's #hud, so it still shows while the HUD is hidden for a watched scene.
import "./story.css";
import type { StoryUi } from "./types";

export function createStoryUi(): StoryUi {
  const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, name = "", text = "") => {
    const el = document.createElement(tag);
    el.className = name; el.textContent = text; parent.append(el);
    return el;
  };
  const layer = add(document.body, "div", "story-ui");
  const black = add(layer, "div", "story-black"), card = add(layer, "div", "story-card");
  const objective = add(layer, "div", "story-objective"), title = add(layer, "div", "story-title");
  const caption = add(layer, "div", "story-caption"), hint = add(layer, "div", "story-hint");
  caption.setAttribute("aria-live", "polite");
  let endFade = () => {};

  return {
    caption(speaker, text, channel, note) {
      caption.replaceChildren();
      // The screenplay tells a character's ages and the extras apart with a number, "LÉO-8": the name is enough here.
      const who = add(caption, "div", "who", speaker.replace(/-\d+$/, ""));
      if (channel) add(who, "small", "", channel);
      if (text) add(caption, "p", channel ? "voice" : "", text);
      else if (note) add(caption, "p", "take", `[${note}]`);
    },
    clearCaption() { caption.replaceChildren(); },
    objective(text) {
      objective.replaceChildren();
      if (text) { add(objective, "small", "", "Objective"); add(objective, "span", "", text); }
    },
    title(text) {
      title.replaceChildren();
      const line = add(title, "span", "", text);
      line.addEventListener("animationend", () => line.remove());
    },
    black(on, seconds = 0.5) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) seconds = 0;
      endFade();
      // Reading the layout first makes a fade asked for as soon as the layer is built still run.
      void black.offsetWidth;
      black.style.transition = `opacity ${seconds}s linear`;
      black.style.opacity = on ? "1" : "0";
      // The browser starts a transition a frame or two late, so the timer ends it: the screen is at its final
      // value when this resolves. A new fade ends the one before it the same way.
      return new Promise(done => {
        const end = () => { clearTimeout(timer); black.style.transition = "none"; done(); };
        const timer = setTimeout(end, seconds * 1000);
        endFade = end;
        if (seconds <= 0) end();
      });
    },
    card(lines = []) {
      card.replaceChildren();
      for (const line of lines) add(card, "p", "", line);
    },
    hint(text = "") { hint.textContent = text; },
    dispose() { layer.remove(); },
  };
}
