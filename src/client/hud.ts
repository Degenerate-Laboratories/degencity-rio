import {localizeMarkup,setUiText,uiText} from "./ui-text";
import {onLocaleChange} from "./locale";
// The play HUD beyond the radar: cash, wanted stars, health, the weapon in hand, the speedometer, the clock, short
// notices, a red edge when hurt, the weapon wheel (hold Tab) and the phone (P). Plain DOM over the canvas.
import type { Weather } from "./light";
import { reais } from "./money";
import {phoneTime} from "./phone/inbox";

export interface WeaponCard { id: string; name: string; icon?: string; ammo?: number; magazine?: number; reserve?: number; locked?: boolean }
export interface HudHooks {
  weapons(): WeaponCard[];
  /** Things to do, shown on the wheel in place of the weapons while a scene offers them. */
  actions?(): (WeaponCard & { pick(): void })[] | undefined;
  current(): number;
  equip(index: number): void;
  phone: { readonly open:boolean; readonly inCall:boolean; close():void; key(event:KeyboardEvent):void; };
  openPhone():void;
}

const $ = (id: string) => document.getElementById(id)!;
const weatherName: Record<Weather, string> = { clear: "Clear", cloudy: "Cloudy", rain: "Rain" };
const icons: Record<string, string> = {
  wait: '<g fill="none" stroke="currentColor" stroke-width="3"><circle cx="24" cy="18" r="15"/><path d="M24 7v11l7 4"/></g>',
  unarmed: '<path d="M14 30c-3 0-5-2-5-5V15c0-2 1-3 3-3s3 1 3 3V9c0-2 1-3 3-3s3 1 3 3v-1c0-2 1-3 3-3s3 1 3 3v2c0-2 1-3 3-3s3 1 3 3v12c0 6-4 10-10 10z"/>',
  pistol: '<path d="M4 9h34l2 3v4H24l-2 3-1 9h-8l2-10-2-2H4z"/>',
  machine: '<path d="M2 9h40v3h4v3h-4v2H27l-2 3v9h-6l1-9-3-3H9l-3-3H2zM29 18h5v10h-5z"/>',
  long: '<path d="M1 15h9l3-4h18v2h15v3H31l-4 2-2 8h-5l1-8h-4l-3 5-4-2 1-4-10 4z"/>',
  shotgun: '<path d="M1 18l10-4 7-3h28v3H25v2H15l-4 4-8 4zM23 15h15v3H23z"/>',
  rotary: '<path d="M2 13h7l3-5h10l2 3h20v3H24v2h21v3H24v2h20v2H21l-2 4h-5l2-7H8l-5 3z"/>',
  launcher: '<path d="M3 11h35l6-3v15l-6-3H21l-3 8h-5l2-8H3z"/>',
  blade: '<path d="M2 25l12-9 3 2 4-4 2 2 21-11c-4 9-12 16-21 18l-3-3-3 4-3-2-8 7z"/>',
  phone: '<path fill-rule="evenodd" d="M16 3h16a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm1 4v20h14V7zm5 22h4v2h-4z"/>',
  paw: '<circle cx="13" cy="14" r="4"/><circle cx="20" cy="7" r="4"/><circle cx="28" cy="7" r="4"/><circle cx="35" cy="14" r="4"/><path d="M24 15c7 0 12 7 12 12 0 4-4 5-7 4-3-1-7-1-10 0-3 1-7 0-7-4 0-5 5-12 12-12z"/>',
  pad: '<path fill-rule="evenodd" d="M12 9h24a9 9 0 0 1 9 9v3a7 7 0 0 1-12 5l-2-2H17l-2 2a7 7 0 0 1-12-5v-3a9 9 0 0 1 9-9zm0 5v3H9v3h3v3h3v-3h3v-3h-3v-3zm20 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm5 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/>',
  shower: '<path d="M8 8a7 7 0 0 1 14 0v2a10 10 0 0 1 10 9H12a10 10 0 0 1 7-9V8a4 4 0 0 0-8 0zm6 14h3l-2 5h-3zm7 0h3v5h-3zm7 0h3l2 5h-3z"/>',
  broom: '<path d="M31 2l3 2-9 15 3 2-2 3-10-6 2-3 3 2zM14 20l10 6-3 8H6z"/>',
  wallet: '<path fill-rule="evenodd" d="M6 8h32a3 3 0 0 1 3 3v3H30a5 5 0 0 0 0 10h11v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3zm24 9h13v4H30a2 2 0 0 1 0-4z"/>',
  locked: '<path d="M14 18v-5a10 10 0 0 1 20 0v5h3v14H11V18zm5 0h10v-5a5 5 0 0 0-10 0z"/>',
};
const svg = (id: string) => `<svg viewBox="0 0 48 36" aria-hidden="true">${icons[id] ?? icons.machine}</svg>`;

export function createHud(hooks: HudHooks) {
  const stars = $("heat"), health = $("health"), weapon = $("weapon"), speedo = $("speedo"), toasts = $("toasts"), hurt = $("hurt"), clock = $("clock"), money = $("cash");
  const wheel = $("wheel");
  const surf=document.createElement("div");
  surf.id="surf-meters";surf.hidden=true;
  Object.assign(surf.style,{position:"absolute",left:"50%",bottom:"19%",transform:"translateX(-50%)",background:"#101827dc",color:"white",padding:".55em .9em",borderRadius:".4em",pointerEvents:"none"});
  const meters=["Breath","Spotted","Hull"].map(label=>{
    const row=document.createElement("label"),bar=document.createElement("progress"),caption=document.createElement("span");
    setUiText(caption,label);row.append(caption," ",bar);row.hidden=true;row.style.display="none";bar.max=100;surf.append(row);
    return {row,bar};
  });
  $("hud").append(surf);
  stars.innerHTML = "<i></i>".repeat(5);
  // Keep the localized Health label. The visible digits and accessible meter share one value.
  health.setAttribute("role","meter");
  health.setAttribute("aria-valuemin","0");
  health.setAttribute("aria-valuemax","100");
  health.setAttribute("aria-valuenow","100");
  health.append(document.createElement("i"));
  let wheelOpen = false, wheelX = 0, wheelY = 0, pick = -1, shownWeapon = "", lastHealth = 100;
  let hitTimer:number|undefined;

  /** A short notice; `cash` shows it green, for money. */
  function toast(text: string, kind?: "cash") {
    const item = document.createElement("div");
    setUiText(item, text); if (kind) item.className = kind; toasts.prepend(item);
    while (toasts.children.length > 3) toasts.lastElementChild!.remove();
    setTimeout(() => item.classList.add("out"), 3600);
    setTimeout(() => item.remove(), 4200);
  }

  // Weapon wheel: segments round a ring. Mouse movement while it is open points at one; release Tab to take it.
  const pageSize=6,offered=()=>hooks.actions?.()??hooks.weapons();
  let wheelPage=0;
  function changeWheelPage(step:number) {
    const pages=Math.ceil(offered().length/pageSize);
    wheelPage=(wheelPage+step+pages)%pages;pick=wheelPage*pageSize;
    wheelX=wheelY=0;drawWheel();
  }
  function drawWheel() {
    const list=offered(), start=wheelPage*pageSize;
    const cards=list.slice(start,start+pageSize), n=cards.length;
    wheel.innerHTML = '<div class="hub"><b></b><span></span></div>' + cards.map((w, i) => {
      const a = i / n * Math.PI * 2 - Math.PI / 2;
      return `<button data-i="${start+i}" class="${w.locked ? "locked" : ""}${start+i === pick ? " on" : ""}" style="left:${50 + Math.cos(a) * 36}%;top:${50 + Math.sin(a) * 36}%">${svg(w.locked ? "locked" : w.icon ?? w.id)}<small>${w.locked ? "—" : w.name}</small></button>`;
    }).join("");
    const chosen = list[pick];
    setUiText(wheel.querySelector(".hub b")!, chosen && !chosen.locked ? chosen.name : hooks.actions?.() ? "Léo" : "Weapons");
    setUiText(wheel.querySelector(".hub span")!, "‹  "+(wheelPage+1)+" / "+Math.ceil(list.length/pageSize)+"  ›");
    wheel.querySelector(".hub")!.setAttribute("title",uiText("Scroll or use left and right arrows"));
    localizeMarkup(wheel);
    wheel.style.setProperty("--n", String(n));
    wheel.style.setProperty("--a", pick < 0 ? "-999deg" : `${(pick-start) / n * 360 - 180 / n}deg`);
  }
  function openWheel(open: boolean, commit = true) {
    if (open === wheelOpen) return;
    wheelOpen = open; wheel.hidden = !open;
    const acts = hooks.actions?.();
    if (open) { pick = acts ? -1 : hooks.current(); wheelPage=Math.max(0,Math.floor(pick/pageSize)); wheelX = wheelY = 0; drawWheel(); }
    else if (!commit) return;
    else if (acts) acts[pick]?.pick();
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
    const start=wheelPage*pageSize, n = Math.min(pageSize,offered().length-start), a = (Math.atan2(wheelY, wheelX) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2), next = start + Math.round(a / (Math.PI * 2) * n) % n;
    if (next !== pick) { pick = next; drawWheel(); }
  }, { capture: true });

  // Capture the handset before QA, calls, and world controls see a key.
  let started = false;
  window.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]") || (event.target instanceof HTMLElement && event.target.closest("#graphics"))) return;
    if (hooks.phone.open) {
      if (event.code === "KeyJ" && !(document.activeElement instanceof HTMLInputElement)) return;
      event.stopImmediatePropagation(); hooks.phone.key(event); return;
    }
    if (!started || event.altKey || event.metaKey || event.ctrlKey) return;
    const take = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    if (event.code === "Tab") { take(); if (!event.repeat) openWheel(true); return; }
    if(wheelOpen && ["ArrowLeft","ArrowRight"].includes(event.code)) {take();changeWheelPage(event.code==="ArrowLeft"?-1:1);return;}
    if (/^Digit[0-9]$/.test(event.code) && !wheelOpen) { const i = Number(event.code.slice(5)) || 10; if (hooks.weapons()[i] && !hooks.weapons()[i].locked) hooks.equip(i); return; }
    if (event.code === "KeyP") { take(); if (!event.repeat) { openWheel(false,false); hooks.openPhone(); } }
  }, { capture: true });
  window.addEventListener("keyup", event => { if (event.code === "Tab") openWheel(false); }, { capture: true });
  window.addEventListener("wheel", event => {
    if (!started || hooks.phone.open || !event.deltaY) return;
    if(wheelOpen){changeWheelPage(Math.sign(event.deltaY));return;}
    if(!document.pointerLockElement)return;
    const list = hooks.weapons(), n = list.length;
    let i = hooks.current();
    do i = (i + Math.sign(event.deltaY) + n) % n; while (list[i].locked);
    hooks.equip(i);
  }, { passive: true });
  window.addEventListener("blur", () => openWheel(false));
  onLocaleChange(()=>{shownWeapon="";if(wheelOpen)drawWheel();});

  return {
    toast,
    surf(breath?:number,spotted?:number,hull?:number){
      const hide=breath===undefined&&spotted===undefined&&hull===undefined;
      if(surf.hidden!==hide)surf.hidden=hide;
      for(let i=0;i<meters.length;i++){
        const value=i===0?breath:i===1?spotted:hull;
        const {row,bar}=meters[i],hidden=value===undefined;
        if(row.hidden!==hidden){row.hidden=hidden;row.style.display=hidden?"none":"block";}
        if(value!==undefined){
          const percent=Math.max(0,Math.min(100,Math.round(value)));
          if(bar.value!==percent)bar.value=percent;
        }
      }
    },
    /** Time slows while the wheel is open. */
    get slow() { return wheelOpen ? 0.25 : 1; },
    get inCall() { return hooks.phone.inCall; },
    get busy() { return wheelOpen || hooks.phone.open; },
    start() { started = true; },
    close() { openWheel(false); hooks.phone.close(); },
    /** Heat strip: lit stars, flashing while they search. */
    heat(count: number, searching: boolean) {
      [...stars.children].forEach((star, i) => star.classList.toggle("on", i < count));
      stars.classList.toggle("search", searching); stars.hidden = !count;
    },
    health(value: number) {
      const now=Math.max(0,Math.min(100,Math.round(value))),loss=lastHealth-now;
      if(!loss)return;
      lastHealth=now;
      health.setAttribute("aria-valuenow",String(now));
      health.style.setProperty("--fraction",String(now/100));
      health.classList.toggle("low",now<30);
      health.classList.toggle("damaged",loss>0);
      // One burst has one release. An older timeout must never cut the next hit short.
      clearTimeout(hitTimer);
      if(loss>0){
        hurt.style.setProperty("--impact",String(Math.min(.82,.18+loss/40)));
        hurt.classList.add("hit");
        hitTimer=window.setTimeout(()=>hurt.classList.remove("hit"),120);
      }else hurt.classList.remove("hit");
    },
    /** Cash in hand. A change makes it pop. */
    cash(value: number, change = 0) {
      money.textContent = reais(value);
      if (change) { money.classList.remove("pop"); void money.offsetWidth; money.classList.add("pop"); }
    },
    /** The weapon in hand on foot, or nothing in a car. */
    weapon(card: WeaponCard | undefined) {
      const key = card ? card.id + card.ammo + "/" + card.reserve : "";
      if (key === shownWeapon) return;
      shownWeapon = key; weapon.hidden = !card;
      if (card) weapon.innerHTML = `${svg(card.icon ?? card.id)}<div><b>${card.magazine ? card.ammo : ""}</b><small>${card.magazine ? "/ " + (card.reserve ?? card.magazine) + " · " : ""}${uiText(card.name)}</small></div>`;
    },
    /** Speed, gear, nitro and the vehicle name while driving; nothing on foot. */
    speed(kmh: number | undefined, gear: string, nitro: number, name = "") {
      speedo.hidden = kmh === undefined || hooks.phone.open;
      if (kmh === undefined) return;
      speedo.style.setProperty("--v", String(Math.min(1, kmh / 320)));
      speedo.style.setProperty("--nos", String(nitro));
      speedo.querySelector("b")!.textContent = String(Math.round(kmh));
      speedo.querySelector("i")!.textContent = gear;
      speedo.querySelector("em")!.textContent = name;
    },
    clock(hour: number, weather: Weather) {
      setUiText(clock, `${phoneTime(hour)} · ${weatherName[weather]}`);
    },
  };
}
