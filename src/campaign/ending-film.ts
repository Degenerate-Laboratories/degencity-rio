import "./ending-film.css";
import { playtest } from "../client/qa-console";

import { isEndingCut, type EndingCutId } from "./ending-cuts";
export { isEndingCut, type EndingCutId };

type Line = { mouth?:string; awaitingVoice?: boolean; who: string; text: string; start: number; end: number };
type Scene = {
  id: string; start: number; end: number; action: string; black?:boolean;
  cards?: { at: number; text: string }[];
  clip?: { src: string; at: number; length: number };
};
type Cut = { id: EndingCutId; title: string; duration: number; audio: string; scenes: Scene[]; lines: Line[] };
type Stage = Awaited<ReturnType<typeof import("./ending-stage").createEndingStage>>;
const base = import.meta.env.BASE_URL + "film/endings/";

/** The game world as the picture: places the scene, aims the game camera, and says whether its cast has loaded. */
export type WorldStage = { shot(scene: string, seconds: number, speaker?:string,mouth?:number): boolean; dispose(): void };

export function playEndingFilm(id: EndingCutId, options: { onDone: () => void; volume?: number; captions?: boolean; previewScene?: string; startScene?:string; world?: WorldStage }) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const overlay = document.createElement("dialog");
  overlay.className = "ending-film";
  overlay.dataset.ending = id;
  overlay.dataset.state = "loading";
  overlay.setAttribute("aria-label", "Campaign ending");
  overlay.innerHTML = `<canvas aria-hidden="true"></canvas><video muted playsinline hidden></video>
    <div class="ef-card" hidden></div><div class="ef-action" hidden></div>
    <div class="ef-status" role="status">Preparing ending…</div>
    <div class="ef-caption" hidden><b></b><span></span></div>
    <footer><button type="button" data-control="play" disabled>Play ending</button>
    <button type="button" data-control="captions">Captions</button>
    <button type="button" data-control="leave">Skip ending</button></footer>`;
  const el = <T extends HTMLElement>(selector: string) => overlay.querySelector<T>(selector)!;
  const canvas = el<HTMLCanvasElement>("canvas"), video = el<HTMLVideoElement>("video");
  const status = el(".ef-status"), card = el(".ef-card"), action = el(".ef-action"), caption = el(".ef-caption");
  const speaker = el(".ef-caption b"), words = el(".ef-caption span");
  const play = el<HTMLButtonElement>('[data-control="play"]');
  const cc = el<HTMLButtonElement>('[data-control="captions"]');
  const leave = el<HTMLButtonElement>('[data-control="leave"]');
  const audio = new Audio();
  audio.preload = "auto";
  audio.volume = Math.min(1, Math.max(0, options.volume ?? 1));
  video.preload = "auto";
  video.volume = audio.volume;
  video.muted=audio.volume===0||!id.startsWith("rival-");
  const abort = new AbortController();
  const rejectedClips = new Set<string>();
  let clipFetch: AbortController | undefined;
  let clipUrl = "";
  function clearTake() {
    clipFetch?.abort();
    clipFetch = undefined;
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (clipUrl) {
      URL.revokeObjectURL(clipUrl);
      clipUrl = "";
    }
  }
  async function loadTake(src: string) {
    if (!id.startsWith("rival-")) {
      video.src = base + src;
      video.load();
      return;
    }
    // The whole short insert fits in memory. A local URL lets the decoder seek and
    // resume without reopening an HTTP range across the offline worker's activation.
    const request = new AbortController();
    clipFetch = request;
    try {
      const response = await fetch(base + src, { signal: request.signal });
      if (!response.ok) throw Error("Clip unavailable");
      const blob = await response.blob();
      if (closed || request.signal.aborted) return;
      clipUrl = URL.createObjectURL(blob);
      video.src = clipUrl;
      video.load();
    } catch {
      if (!request.signal.aborted) rejectedClips.add(src);
    }
  }
  let cut: Cut | undefined, stage: Stage | undefined, shot: Scene | undefined;
  let firstTime=0, endTime=0;
  let lastPicture=0,lastPaint=0;
  // A location change can stall the GPU while Chrome's independent audio clock keeps running.
  function seek(t:number) {
    if (silent) { elapsed=t; started=performance.now(); } else audio.currentTime=t;
    lastPicture=t;lastPaint=performance.now();
  }
  let running = false, closed = false, silent = false, captions = options.captions ?? true;
  let ready = false, frame = 0, elapsed = 0, started = 0, clipVisible = false, held = false;
  let clipStarted=false,clipLastTime=0,clipProgressAt=0;
  let lastLine: Line | undefined, currentVideo = "", lastCard = "";
  document.body.append(overlay);
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.showModal();
  // Space would press a focused Skip; in a playtest it steps through the film instead.
  if (playtest || id==="police") { overlay.tabIndex = -1; overlay.focus(); } else leave.focus();

  function dispose() {
    if (closed) return;
    closed = true;
    abort.abort();
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", keys, true);
    document.removeEventListener("visibilitychange", visibility);
    clearTake();
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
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
    running = false;lastPaint=0;
    audio.pause(); video.pause(); cancelAnimationFrame(frame);
    overlay.dataset.state = "paused"; play.textContent = "Resume";
  }
  function visibleClip(active: boolean) {
    clipVisible = active;
    video.hidden = !active;
    overlay.dataset.medium = active ? "clip" : options.world ? "world" : stage ? "engine" : "screenplay";
    action.hidden = active || !!stage || !!options.world;
  }
  function paint() {
    if (!cut || closed) return;
    const now=performance.now();
    let t=Math.max(firstTime,time());
    if (options.world && running && lastPaint && now-lastPaint>700 && t-lastPicture>.6) {
      t=lastPicture;seek(t);
      if(clipVisible&&shot?.clip)video.currentTime=Math.max(0,t-shot.start-shot.clip.at);
    }
    lastPicture=t;lastPaint=now;
    if (t >= endTime) { done(); return; }
    const s = cut.scenes.find(s => t < s.end) ?? cut.scenes.at(-1)!;
    const local = Math.max(0, t - s.start);
    if (shot !== s) {
      if(options.world&&running)hold(true);
      shot = s; overlay.dataset.scene = s.id; overlay.toggleAttribute("data-black",!!s.black); action.textContent = s.action;
      if (currentVideo) clearTake();
      currentVideo = s.clip?.src ?? "";
      video.dataset.clip = currentVideo.split("/").pop() ?? "";
      clipStarted=false;clipLastTime=0;clipProgressAt=performance.now();
      visibleClip(false);
      if (currentVideo && !rejectedClips.has(currentVideo)) {
        void loadTake(currentVideo);
      }
    }
    const line=cut.lines.find(l=>t>=l.start&&t<l.end);
    const fraction=line?(t-line.start)/(line.end-line.start):0;
    const sample=line?.mouth?.[Math.floor(fraction*line.mouth.length)];
    const worldReady=options.world?.shot(s.id,local,line?.who,sample?parseInt(sample,16)/15:0)??true;
    const clip = s.clip;
    let waitingForClip=false;
    if (clip && !rejectedClips.has(clip.src) && local >= clip.at && local < clip.at + clip.length) {
      const target=local-clip.at;
      if(video.currentTime!==clipLastTime){
        clipLastTime=video.currentTime;clipProgressAt=performance.now();
      }
      if(!worldReady)video.pause();
      if(running && worldReady && video.readyState>=2 && video.paused && !video.ended){
        if(!clipStarted && target>.2)video.currentTime=target;
        void video.play().catch(error=>{
          if(error.name==="NotAllowedError"&&!video.muted){video.muted=true;return;}
          if(error.name!=="AbortError")rejectedClips.add(clip.src);
        });
      }
      // Hold the mix on the cue until Chrome presents the take. A stalled decoder
      // gets four seconds before the corresponding live camera takes over.
      waitingForClip=!video.ended&&(!clipStarted||video.readyState<2||target-video.currentTime>.25);
      if(!worldReady)clipProgressAt=performance.now();
      if(waitingForClip && performance.now()-clipProgressAt>4000){
        rejectedClips.add(clip.src);waitingForClip=false;video.pause();visibleClip(false);
      }else {
        visibleClip(clipStarted&&!video.seeking);
        video.style.opacity=String(Math.min(1,Math.max(0,target/.35),Math.max(0,(clip.length-target)/.35)));
      }
    } else {
      if (!video.paused) video.pause();
      if (clipVisible) visibleClip(false);
    }
    if(clip&&rejectedClips.has(clip.src)&&local>=clip.at&&local<clip.at+clip.length)action.hidden=false;
    if (line !== lastLine) { lastLine = line; speaker.textContent = line?.who ?? ""; words.textContent = line?.text ?? ""; }
    caption.hidden = !(line && (captions || line.awaitingVoice));
    const title = s.cards?.find(c => local >= c.at && local < c.at + 3)?.text ?? "";
    if (lastCard !== title) { lastCard = title; card.textContent = title; card.hidden = !title; }
    if (options.world) {
      hold(!worldReady||waitingForClip);
    } else if (stage) {
      hold(waitingForClip);
      if(clipVisible)return;
      try { stage.shot(s.id, local, s.end - s.start, line?.who); }
      catch (error) { console.error("Ending picture unavailable", error); stage.dispose(); stage = undefined; visibleClip(false); }
    }
  }
  function tick() { paint(); if (running && !closed) frame = requestAnimationFrame(tick); }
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
    lastPaint=0;started = performance.now(); running = true; overlay.dataset.state = "playing";
    showStatus(""); play.textContent = "Pause"; tick();
  }
  function visibility() { if (document.hidden) pause(); }
  /** Playtest Space: on to the next line or scene, whichever starts first. */
  function skipAhead() {
    if (!cut) return;
    const t = time(), after = (start: number) => start > t + .05;
    const nextCard=shot?.cards?.map(card=>shot!.start+card.at).find(after);
    const to = Math.min(nextCard ?? endTime, cut.lines.find(l => after(l.start))?.start ?? endTime, cut.scenes.find(s => after(s.start))?.start ?? endTime);
    if (to >= endTime) { done(); return; }
    seek(to);
    paint();
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (running) pause(); else done(); }
    else if (e.code === "Space" && (playtest || !(e.target instanceof HTMLButtonElement))) {
      e.preventDefault(); e.stopImmediatePropagation();
      if(e.repeat)return;
      if ((playtest || id==="police") && running) skipAhead(); else if (running) pause(); else void start();
    }
  }
  play.onclick = () => { if (running) pause(); else void start(); };
  cc.setAttribute("aria-pressed", String(captions));
  cc.onclick = () => { captions = !captions; cc.setAttribute("aria-pressed", String(captions)); paint(); };
  leave.onclick = done;
  overlay.oncancel = e => { e.preventDefault(); };
  window.addEventListener("keydown", keys, true);
  document.addEventListener("visibilitychange", visibility);
  audio.ontimeupdate=()=>{
    if(options.world&&running&&!held&&lastPaint&&performance.now()-lastPaint>600){
      hold(true);video.pause();
    }
  };
  audio.onended = done;
  audio.onerror = () => {
    if (closed || silent || !cut) return;
    const wasRunning = running; pause();
    elapsed = Math.max(firstTime,audio.currentTime); silent = true; captions = true; cc.setAttribute("aria-pressed", "true");
    showStatus("Audio unavailable. Play with subtitles."); play.textContent = "Play with subtitles";
    if (wasRunning) void start();
  };
  video.onplaying=()=>{clipStarted=true;clipProgressAt=performance.now();};
  video.onerror = () => { if (!closed && currentVideo && video.error) { rejectedClips.add(currentVideo); visibleClip(false); } };
  void (async () => {
    try {
      const response = await fetch(base + "timeline.json", { signal: abort.signal });
      if (!response.ok) throw Error("Missing ending timeline");
      const data: { cuts: Cut[] } = await response.json();
      cut = data.cuts.find(c => c.id === id);
      if (!cut?.scenes.length) throw Error("Ending has no scenes");
      if (closed) return;
      const single=options.previewScene ? cut.scenes.find(scene=>scene.id===options.previewScene) : undefined;
      if(options.previewScene && !single)throw Error("Unknown scene in ending");
      if(single)cut={...cut,scenes:[single]};
      firstTime=single?.start ?? cut.scenes.find(s=>s.id===options.startScene)?.start ?? 0;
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
