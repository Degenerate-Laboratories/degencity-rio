import "./ending-film.css";
import { playtest } from "../client/qa-console";

import { isEndingCut, type EndingCutId } from "./ending-cuts";
export { isEndingCut, type EndingCutId };

type Line = { mouth?: string; awaitingVoice?: boolean; who: string; text: string; start: number; end: number };
type Scene = {
  id: string; start: number; end: number; action: string;
  music?: { id:string; at:number; file?:string; offset?:number };
  black?: boolean; fadeIn?: number; fadeOut?: number;
  cards?: { at: number; text: string }[];
  clip?: { src: string; at: number; length: number };
};
type Cut = { id: EndingCutId; title: string; duration: number; audio: string; scenes: Scene[]; lines: Line[] };
type Stage = Awaited<ReturnType<typeof import("./ending-stage").createEndingStage>>;
const base = import.meta.env.BASE_URL + "film/endings/";

/** The game world as the picture: places the scene, aims the game camera, and says whether its cast has loaded. */
export type FilmVoice = {who:string; opening:number};
export type WorldStage = { readonly hour?: number; shot(scene: string, seconds: number, voice?:FilmVoice): boolean; dispose(): void };

export function playEndingFilm(id: EndingCutId, options: { onDone: () => void; volume?: number; captions?: boolean; previewScene?: string; world?: WorldStage }) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const overlay = document.createElement("dialog");
  overlay.className = "ending-film";
  overlay.dataset.ending = id;
  overlay.dataset.state = "loading";
  overlay.setAttribute("aria-label", "Campaign ending");
  overlay.innerHTML = `<canvas aria-hidden="true"></canvas><video muted playsinline hidden></video>
    <div class="ef-black" hidden></div><div class="ef-card" hidden></div><div class="ef-action" hidden></div>
    <div class="ef-status" role="status">Preparing ending…</div>
    <div class="ef-caption" hidden><b></b><span></span></div>
    <footer><button type="button" data-control="play" disabled>Play ending</button>
    <button type="button" data-control="captions">Captions</button>
    <button type="button" data-control="leave">Skip ending</button></footer>`;
  const el = <T extends HTMLElement>(selector: string) => overlay.querySelector<T>(selector)!;
  const canvas = el<HTMLCanvasElement>("canvas"), video = el<HTMLVideoElement>("video");
  const status = el(".ef-status"), card = el(".ef-card"), action = el(".ef-action"), caption = el(".ef-caption");
  const black = el(".ef-black");
  const advanceLines = playtest || id === "ransom";
  const speaker = el(".ef-caption b"), words = el(".ef-caption span");
  const play = el<HTMLButtonElement>('[data-control="play"]');
  const cc = el<HTMLButtonElement>('[data-control="captions"]');
  const leave = el<HTMLButtonElement>('[data-control="leave"]');
  const audio = new Audio();
  audio.preload = "auto";
  audio.volume = Math.min(1, Math.max(0, options.volume ?? 1));
  video.muted = true;
  let score:HTMLAudioElement|undefined, scoreAt=0, scoreOffset=0, scoreLevel=.45;
  function syncScore(t:number, speaking:boolean) {
    if(!score || score.error)return;
    const seconds=t-scoreAt;
    if(!running || held || seconds<0){score.pause();return;}
    if(score.readyState<2)return;
    const gain=Math.max(0,Math.min(1,seconds/.45,(endTime-t)/.65));
    score.volume=audio.volume*scoreLevel*gain*(speaking?.32:.85);
    const position=scoreOffset+seconds;
    if(position>=score.duration){score.pause();return;}
    if(!score.seeking && Math.abs(score.currentTime-position)>.4)score.currentTime=position;
    if(score.paused)void score.play().catch(()=>{});
  }
  const abort = new AbortController();
  const rejectedClips = new Set<string>();
  let cut: Cut | undefined, stage: Stage | undefined, shot: Scene | undefined;
  let firstTime=0, endTime=0;
  let running = false, closed = false, silent = false, captions = options.captions ?? true;
  let ready = false, frame = 0, elapsed = 0, started = 0, clipVisible = false, held = false;
  let transportTimer=0;
  let lastLine: Line | undefined, currentVideo = "", lastCard = "";
  document.body.append(overlay);
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.showModal();
  // Keep Space on the next line when a cut supports stepping.
  if (advanceLines) { overlay.tabIndex = -1; overlay.focus(); } else leave.focus();

  function dispose() {
    if (closed) return;
    closed = true;
    abort.abort();
    cancelAnimationFrame(frame);
    clearTimeout(transportTimer);
    window.removeEventListener("keydown", keys, true);
    document.removeEventListener("visibilitychange", visibility);
    for (const media of score?[audio,video,score]:[audio,video]) { media.pause(); media.removeAttribute("src"); media.load(); }
    stage?.dispose();
    options.world?.dispose();
    overlay.close();
    overlay.remove();
    if (previous?.isConnected) previous.focus();
  }
  function done() { if (!closed) { dispose(); options.onDone(); } }
  function showStatus(message: string) { status.textContent = message; status.hidden = !message; }
  function time() { return silent ? elapsed + (running && !held ? (performance.now() - started) / 1000 : 0) : audio.currentTime; }
  // The clock waits while the world loads the people in the shot.
  function hold(on: boolean) {
    if (on && !audio.paused) audio.pause();
    if (held === on) return;
    if (on && silent) elapsed = time();
    held = on;
    if (!on) { started = performance.now(); if (running && !silent) void audio.play().catch(() => {}); }
  }
  function pause() {
    if (!running) return;
    if (silent) elapsed = time();
    running = false;
    audio.pause(); video.pause(); score?.pause(); cancelAnimationFrame(frame); clearTimeout(transportTimer);
    overlay.dataset.state = "paused"; play.textContent = "Resume";
  }
  function visibleClip(active: boolean) {
    clipVisible = active;
    video.hidden = !active;
    overlay.dataset.medium = active ? "clip" : options.world ? "world" : stage ? "engine" : "screenplay";
    action.hidden = active || !!stage || !!options.world;
  }
  let clipRequestedAt=0, clipPlaying=false, waitingAt=0;
  video.onplaying=()=>{clipPlaying=true;};
  video.onwaiting=()=>{clipPlaying=false;clipRequestedAt=performance.now();};
  function paint() {
    if (!cut || closed) return;
    let t = time();
    if(id==="ransom" && shot && t>=shot.end && shot.end<endTime){
      // Streaming a distant location can occupy a whole frame. Park the mix
      // before moving the cast so the following line or insert starts in view.
      hold(true);
      t=shot.end+.0001;
      if(silent)elapsed=t;else audio.currentTime=t;
    }
    if (t >= endTime) { done(); return; }
    const s = cut.scenes.find(s => t < s.end) ?? cut.scenes.at(-1)!;
    const local = Math.max(0, t - s.start);
    if (shot !== s) {
      shot = s; overlay.dataset.scene = s.id; action.textContent = s.action;
      if(waitingAt)showStatus("");
      currentVideo = s.clip?.src ?? ""; video.pause();clipPlaying=false;waitingAt=0;
      visibleClip(false);
      if (currentVideo && !rejectedClips.has(currentVideo)) {
        clipRequestedAt=performance.now(); video.src = base + currentVideo; video.load();
      }
    }
    const clip = s.clip;
    if (clip && !clipPlaying && performance.now()-clipRequestedAt>12000 && running) rejectedClips.add(clip.src);
    const inClip = clip && !rejectedClips.has(clip.src) && local >= clip.at && local < clip.at + clip.length;
    if (inClip && video.readyState >= 2) {
      const target = local - clip.at;
      if (clipPlaying && Math.abs(video.currentTime - target) > .55 && !video.seeking) video.currentTime = target;
      if (running && video.paused && !video.ended) void video.play().catch(error => { if(error.name!=="AbortError")rejectedClips.add(clip.src); });
      // Keep the last presented frame on screen until the edit point.
      visibleClip(clipPlaying);
    } else {
      if (!video.paused) video.pause();
      if (clipVisible) visibleClip(false);
    }
    const line = cut.lines.find(l => t >= l.start && t < l.end);
    if (line !== lastLine) { lastLine = line; speaker.textContent = line?.who ?? ""; words.textContent = line?.text ?? ""; }
    caption.hidden = !(line && (captions || line.awaitingVoice));
    const title = s.cards?.find(c => local >= c.at && local < c.at + 3)?.text ?? "";
    if (lastCard !== title) { lastCard = title; card.textContent = title; card.hidden = !title; }
    const shade = s.black ? 1 : Math.max(s.fadeIn ? 1-local/s.fadeIn : 0, s.fadeOut ? 1-(s.end-t)/s.fadeOut : 0);
    if (options.world) {
      const sample = line?.mouth?.[Math.floor((t-line.start)*25)];
      const ready = options.world.shot(s.id, local, line && {who:line.who,opening:sample?parseInt(sample,16)/15:0});
      // The insert can run while the next live cast loads behind it. A missing
      // clip falls back to the same game camera. Space still advances on a hold.
      hold(inClip ? !clipPlaying && !video.ended : !s.black && !ready);
      if(held && !waitingAt)waitingAt=performance.now();
      if(!held && waitingAt){showStatus("");waitingAt=0;}
      if(held && performance.now()-waitingAt>1200)showStatus(advanceLines?"Preparing shot…  Space to advance":"Preparing shot…");

    }
    else if (!clipVisible && stage) {
      try { stage.shot(s.id, local, s.end - s.start, line?.who); }
      catch (error) { console.error("Ending picture unavailable", error); stage.dispose(); stage = undefined; visibleClip(false); }
    }
    syncScore(t,!!line);
    black.hidden = !held && shade<=0;
    if(!black.hidden)black.style.opacity=held?"1":String(Math.min(1,shade));
  }
  function tick() {
    paint();
    if (!running || closed) return;
    // The game already renders world shots. Keep the edit, fade and mouth
    // sampling on the media clock when Chrome idles the covered canvas.
    if (id==="ransom" && options.world) transportTimer=window.setTimeout(tick,32);
    else frame=requestAnimationFrame(tick);
  }
  async function start() {
    if (closed || running || !ready || !cut) return;
    if (!silent) {
      try { await audio.play(); }
      catch (error) {
        if (closed) return;
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          showStatus(cut.title); play.focus(); return;
        }
        if (!audio.error && error instanceof DOMException && error.name === "AbortError") return;
        silent = true; elapsed = Math.max(firstTime,audio.currentTime); captions = true;
      }
    }
    if (closed || running) return;
    started = performance.now(); running = true; overlay.dataset.state = "playing";
    showStatus(""); play.textContent = "Pause"; tick();
  }
  function visibility() { if (document.hidden) pause(); }
  /** Advance to the next line or shot, including silent action beats. */
  function skipAhead() {
    if (!cut) return;
    const t = time(), after = (start: number) => start > t + .05;
    const to = Math.min(cut.lines.find(l => after(l.start))?.start ?? endTime, cut.scenes.find(s => after(s.start))?.start ?? endTime);
    if (to >= endTime) { done(); return; }
    if (silent) { elapsed = to; started = performance.now(); } else audio.currentTime = to;
    paint();
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (running) pause(); else done(); }
    else if (e.code === "Space" && (advanceLines || e.target !== cc && e.target !== leave)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if(e.repeat && advanceLines)return;
      if (advanceLines && running) skipAhead(); else if (running) pause(); else void start();
    }
  }
  play.onclick = () => { if (running) pause(); else void start(); };
  cc.setAttribute("aria-pressed", String(captions));
  cc.onclick = () => { captions = !captions; cc.setAttribute("aria-pressed", String(captions)); paint(); };
  leave.onclick = done;
  overlay.oncancel = e => { e.preventDefault(); };
  window.addEventListener("keydown", keys, true);
  document.addEventListener("visibilitychange", visibility);
  audio.onended = done;
  audio.onerror = () => {
    if (closed || silent || !cut) return;
    const wasRunning = running; pause();
    elapsed = Math.max(firstTime,audio.currentTime); silent = true; captions = true; cc.setAttribute("aria-pressed", "true");
    showStatus("Audio unavailable. Play with subtitles."); play.textContent = "Play with subtitles";
    if (wasRunning) void start();
  };
  video.onerror = () => { if (!closed && currentVideo) { rejectedClips.add(currentVideo); visibleClip(false); } };
  void (async () => {
    try {
      const response = await fetch(base + "timeline.json", { signal: abort.signal });
      if (!response.ok) throw Error("Missing ending timeline");
      const data: { cuts: Cut[] } = await response.json();
      cut = data.cuts.find(c => c.id === id);
      if (!cut?.scenes.length) throw Error("Ending has no scenes");
      if (closed) return;
      const scoredScene=cut.scenes.find(s=>s.music?.file);
      if(scoredScene?.music?.file){
        const cue=scoredScene.music;
        scoreAt=scoredScene.start+cue.at;scoreOffset=cue.offset??0;
        try{
          const level=JSON.parse(localStorage.getItem("rio-graphics")??"{}").music;
          if(Number.isFinite(level))scoreLevel=Math.max(0,Math.min(100,level))/100;
        }catch{ /* Use the standard music level when storage is unavailable. */ }
        score=new Audio(import.meta.env.BASE_URL+"music/"+cue.file);
        score.preload="auto";
      }
      const single=options.previewScene ? cut.scenes.find(scene=>scene.id===options.previewScene) : undefined;
      if(options.previewScene && !single)throw Error("Unknown scene in ending");
      if(single)cut={...cut,scenes:[single]};
      firstTime=single?.start ?? 0;
      endTime=single?.end ?? cut.duration;
      elapsed=firstTime;
      audio.src = base + cut.audio;
      audio.load();
      if(firstTime)audio.currentTime=firstTime;
      if (!options.world) try {
        const { createEndingStage } = await import("./ending-stage");
        if (closed) return;
        const prepared = await createEndingStage(canvas);
        if (closed) { prepared.dispose(); return; }
        stage = prepared;
        await stage.prepare(cut.scenes.map(s => s.id));
      } catch (error) {
        if (closed) return;
        console.error("Ending stage unavailable", error); stage?.dispose(); stage = undefined;
      }
      if (closed) return;
      ready = true; play.disabled = false;
      overlay.dataset.state = "ready"; showStatus(cut.title); paint(); await start();
    } catch (error) {
      if (closed) return;
      console.error("Ending unavailable", error);
      overlay.dataset.state = "error"; showStatus("Couldn’t load this ending."); leave.textContent = "Continue";
    }
  })();
  return dispose;
}
