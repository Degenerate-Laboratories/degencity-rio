// The play HUD beyond the radar: wanted stars, health, the weapon in hand, the speedometer, the clock, short
// notices, a red edge when hurt, the weapon wheel (hold Tab) and the phone (P). Plain DOM over the canvas.
import type { Weather } from "./light";

export interface WeaponCard { id: string; name: string; ammo?: number; magazine?: number; locked?: boolean }
export interface Contact { name: string; note: string; call(): string }
export interface HudHooks {
  weapons(): WeaponCard[];
  current(): number;
  equip(index: number): void;
  contacts: Contact[];
  openMap(): void;
  sound(): boolean;
  toggleSound(): boolean;
  weather(): { hour: number; weather: Weather; auto: boolean };
  setWeather(w: Weather | "auto"): void;
  setHour(h: number): void;
  /** Captions for a phone call, shown where dialogue goes. */
  caption(text: string): void;
}

const $ = (id: string) => document.getElementById(id)!;
const weatherName: Record<Weather, string> = { clear: "Sol", cloudy: "Nublado", rain: "Chuva" };
const icons: Record<string, string> = {
  unarmed: '<path d="M14 30c-3 0-5-2-5-5V15c0-2 1-3 3-3s3 1 3 3V9c0-2 1-3 3-3s3 1 3 3v-1c0-2 1-3 3-3s3 1 3 3v2c0-2 1-3 3-3s3 1 3 3v12c0 6-4 10-10 10z"/>',
  pistol: '<path d="M4 9h34l2 3v4H24l-2 3-1 9h-8l2-10-2-2H4z"/>',
  machine: '<path d="M2 9h40v3h4v3h-4v2H27l-2 3v9h-6l1-9-3-3H9l-3-3H2zM29 18h5v10h-5z"/>',
  locked: '<path d="M14 18v-5a10 10 0 0 1 20 0v5h3v14H11V18zm5 0h10v-5a5 5 0 0 0-10 0z"/>',
};
const svg = (id: string) => `<svg viewBox="0 0 48 36" aria-hidden="true">${icons[id] ?? icons.locked}</svg>`;

export function createHud(hooks: HudHooks) {
  const stars = $("heat"), health = $("health"), weapon = $("weapon"), speedo = $("speedo"), toasts = $("toasts"), hurt = $("hurt"), clock = $("clock");
  const wheel = $("wheel"), phone = $("phone"), screen = $("phone-screen");
  stars.innerHTML = "<i></i>".repeat(5);
  let wheelOpen = false, wheelX = 0, wheelY = 0, pick = -1, shownWeapon = "", lastHealth = 100;
  let phoneOpen = false, page: "home" | "contacts" | "weather" | "call" = "home", focus = 0, calling: number | undefined;

  function toast(text: string) {
    const item = document.createElement("div");
    item.textContent = text; toasts.prepend(item);
    while (toasts.children.length > 3) toasts.lastElementChild!.remove();
    setTimeout(() => item.classList.add("out"), 3600);
    setTimeout(() => item.remove(), 4200);
  }

  // Weapon wheel: segments round a ring. Mouse movement while it is open points at one; release Tab to take it.
  function drawWheel() {
    const list = hooks.weapons(), n = list.length;
    wheel.innerHTML = '<div class="hub"><b></b><span></span></div>' + list.map((w, i) => {
      const a = i / n * Math.PI * 2 - Math.PI / 2;
      return `<button data-i="${i}" class="${w.locked ? "locked" : ""}${i === pick ? " on" : ""}" style="left:${50 + Math.cos(a) * 36}%;top:${50 + Math.sin(a) * 36}%">${svg(w.locked ? "locked" : w.id)}<small>${w.locked ? "—" : w.name}</small></button>`;
    }).join("");
    const chosen = list[pick];
    wheel.querySelector(".hub b")!.textContent = chosen && !chosen.locked ? chosen.name : "Armas";
    wheel.querySelector(".hub span")!.textContent = chosen?.magazine ? `${chosen.ammo} / ${chosen.magazine}` : chosen && !chosen.locked ? "" : "Mouse para escolher";
    wheel.style.setProperty("--n", String(n));
    wheel.style.setProperty("--a", pick < 0 ? "-999deg" : `${pick / n * 360 - 180 / n}deg`);
  }
  function openWheel(open: boolean) {
    if (open === wheelOpen) return;
    wheelOpen = open; wheel.hidden = !open;
    if (open) { pick = hooks.current(); wheelX = wheelY = 0; drawWheel(); }
    else if (pick >= 0 && !hooks.weapons()[pick]?.locked) hooks.equip(pick);
  }
  wheel.addEventListener("click", event => {
    const button = (event.target as HTMLElement).closest("button");
    if (button) { pick = Number(button.dataset.i); openWheel(false); }
  });
  // Captured ahead of the camera's own listener, so pointing at a weapon does not turn the view.
  document.addEventListener("mousemove", event => {
    if (!wheelOpen) return;
    event.stopImmediatePropagation();
    wheelX = Math.max(-120, Math.min(120, wheelX + event.movementX)); wheelY = Math.max(-120, Math.min(120, wheelY + event.movementY));
    if (Math.hypot(wheelX, wheelY) < 30) return;
    const n = hooks.weapons().length, a = (Math.atan2(wheelY, wheelX) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2), next = Math.round(a / (Math.PI * 2) * n) % n;
    if (next !== pick) { pick = next; drawWheel(); }
  }, { capture: true });

  // Phone: home screen of apps, a contact list that calls, and a weather and time app for the day clock.
  const apps = [
    { id: "contacts", name: "Contatos", glyph: "☎" }, { id: "map", name: "Mapa", glyph: "◎" },
    { id: "weather", name: "Clima", glyph: "☂" }, { id: "sound", name: "Som", glyph: "♪" },
  ];
  const skies: [string, Weather | "auto"][] = [["Sol", "clear"], ["Nublado", "cloudy"], ["Chuva", "rain"], ["Automático", "auto"]];
  const hours: [string, number][] = [["Manhã", 8], ["Tarde", 15], ["Pôr do sol", 18], ["Noite", 22]];
  const stamp = (hour: number) => `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.floor(hour % 1 * 60)).padStart(2, "0")}`;
  function items() { return [...screen.querySelectorAll<HTMLElement>("[data-go]")]; }
  function drawPhone() {
    const w = hooks.weather();
    $("phone-time").textContent = stamp(w.hour);
    if (page === "home") {
      screen.innerHTML = `<div class="big">${stamp(w.hour)}</div><div class="date">Rio · ${weatherName[w.weather]}</div><div class="apps">${apps.map(a =>
        `<button data-go="${a.id}"><span>${a.glyph}</span>${a.id === "sound" ? (hooks.sound() ? "Som ligado" : "Som mudo") : a.name}</button>`).join("")}</div>`;
    } else if (page === "contacts") {
      screen.innerHTML = `<h4>Contatos</h4><div class="list">${hooks.contacts.map((c, i) =>
        `<button data-go="call:${i}"><span class="face">${c.name[0]}</span><b>${c.name}</b><small>${c.note}</small></button>`).join("")}</div>`;
    } else if (page === "weather") {
      screen.innerHTML = `<h4>Clima</h4><div class="now">${weatherName[w.weather]}${w.auto ? " · auto" : ""}</div><div class="grid">${skies.map(([n, v]) =>
        `<button data-go="sky:${v}" class="${(v === "auto" ? w.auto : !w.auto && w.weather === v) ? "on" : ""}">${n}</button>`).join("")}</div>
        <h4>Hora</h4><div class="grid">${hours.map(([n, h]) => `<button data-go="hour:${h}">${n}</button>`).join("")}</div>`;
    } else if (calling !== undefined) {
      const c = hooks.contacts[calling];
      screen.innerHTML = `<div class="calling"><span class="face ring">${c.name[0]}</span><b>${c.name}</b><small id="call-state">Chamando…</small></div>`;
    }
    focus = Math.min(focus, Math.max(0, items().length - 1));
    items().forEach((el, i) => el.classList.toggle("focus", i === focus));
  }
  function go(action: string) {
    if (action === "contacts" || action === "weather") { page = action; focus = 0; }
    else if (action === "map") { openPhone(false); hooks.openMap(); return; }
    else if (action === "sound") hooks.toggleSound();
    else if (action.startsWith("sky:")) hooks.setWeather(action.slice(4) as Weather | "auto");
    else if (action.startsWith("hour:")) hooks.setHour(Number(action.slice(5)));
    else if (action.startsWith("call:")) {
      const index = calling = Number(action.slice(5)); page = "call"; drawPhone();
      setTimeout(() => {
        if (calling !== index || !phoneOpen) return;
        const line = hooks.contacts[index].call();
        const state = document.getElementById("call-state");
        if (state) state.textContent = "Em chamada";
        hooks.caption(`${hooks.contacts[index].name}: ${line}`);
        setTimeout(() => { hooks.caption(""); if (calling === index) { calling = undefined; page = "contacts"; if (phoneOpen) drawPhone(); } }, 3800);
      }, 1500);
      return;
    }
    drawPhone();
  }
  function back() { if (page === "home") openPhone(false); else { page = "home"; calling = undefined; focus = 0; drawPhone(); } }
  function openPhone(open: boolean) {
    phoneOpen = open; phone.classList.toggle("up", open);
    if (open) { page = "home"; focus = 0; calling = undefined; drawPhone(); if (document.pointerLockElement) document.exitPointerLock(); }
  }
  screen.addEventListener("click", event => { const el = (event.target as HTMLElement).closest<HTMLElement>("[data-go]"); if (el) go(el.dataset.go!); });

  // Keys the HUD takes before the game sees them: Tab for the wheel, 1–3 and the scroll wheel for weapons, P for
  // the phone and, while it is up, the arrows, Enter, Backspace and Esc.
  let started = false;
  window.addEventListener("keydown", event => {
    if (!started || event.altKey || event.metaKey || event.ctrlKey) return;
    const take = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    if (event.code === "Tab") { take(); if (!event.repeat) openWheel(true); return; }
    if (/^Digit[1-9]$/.test(event.code) && !phoneOpen) { const i = Number(event.code.slice(5)) - 1; if (hooks.weapons()[i] && !hooks.weapons()[i].locked) hooks.equip(i); return; }
    if (event.code === "KeyP") { take(); if (!event.repeat) openPhone(!phoneOpen); return; }
    if (!phoneOpen) return;
    const list = items(), cols = page === "home" || page === "weather" ? 2 : 1;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Backspace", "Escape"].includes(event.code)) take(); else return;
    if (event.code === "Escape") openPhone(false);
    else if (event.code === "Backspace") back();
    else if (event.code === "Enter") { if (list[focus]) go(list[focus].dataset.go!); }
    else {
      const step = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: -1, ArrowRight: 1 }[event.code]!;
      focus = (focus + step + list.length) % Math.max(1, list.length); list.forEach((el, i) => el.classList.toggle("focus", i === focus));
    }
  }, { capture: true });
  window.addEventListener("keyup", event => { if (event.code === "Tab") openWheel(false); }, { capture: true });
  window.addEventListener("wheel", event => {
    if (!started || phoneOpen || wheelOpen || !document.pointerLockElement) return;
    const list = hooks.weapons(), n = list.length;
    let i = hooks.current();
    do i = (i + Math.sign(event.deltaY) + n) % n; while (list[i].locked);
    hooks.equip(i);
  }, { passive: true });
  window.addEventListener("blur", () => openWheel(false));

  return {
    toast,
    /** Time slows while the wheel is open. */
    get slow() { return wheelOpen ? 0.25 : 1; },
    get busy() { return wheelOpen || phoneOpen; },
    start() { started = true; },
    close() { openWheel(false); openPhone(false); },
    /** Heat strip: lit stars, flashing while they search. */
    heat(count: number, searching: boolean) {
      [...stars.children].forEach((star, i) => star.classList.toggle("on", i < count));
      stars.classList.toggle("search", searching); stars.hidden = !count;
    },
    health(value: number) {
      health.style.setProperty("--left", Math.round(value) + "%");
      health.classList.toggle("low", value < 30);
      if (value < lastHealth - 0.5) { hurt.style.opacity = String(Math.min(0.85, 0.35 + (lastHealth - value) / 25)); setTimeout(() => { hurt.style.opacity = "0"; }, 120); }
      lastHealth = value;
    },
    /** The weapon in hand on foot, or nothing in a car. */
    weapon(card: WeaponCard | undefined) {
      const key = card ? card.id + card.ammo : "";
      if (key === shownWeapon) return;
      shownWeapon = key; weapon.hidden = !card;
      if (card) weapon.innerHTML = `${svg(card.id)}<div><b>${card.magazine ? card.ammo : ""}</b><small>${card.magazine ? "/ " + card.magazine : card.name}</small></div>`;
    },
    /** Speed, gear and nitro while driving; nothing on foot. */
    speed(kmh: number | undefined, gear: string, nitro: number) {
      speedo.hidden = kmh === undefined || phoneOpen;
      if (kmh === undefined) return;
      speedo.style.setProperty("--v", String(Math.min(1, kmh / 320)));
      speedo.style.setProperty("--nos", String(nitro));
      speedo.querySelector("b")!.textContent = String(Math.round(kmh));
      speedo.querySelector("i")!.textContent = gear;
    },
    clock(hour: number, weather: Weather) {
      clock.textContent = `${stamp(hour)} · ${weatherName[weather]}`;
      if (phoneOpen) $("phone-time").textContent = stamp(hour);
    },
  };
}
