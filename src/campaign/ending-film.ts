import {mixGain,onMix} from "../client/audio-mix";
import {entryGallerySave} from "../client/story-gallery";
import {playEndingCredits} from "./ending-credits";
import {seenEndings, type GallerySave} from "./story-stages";
import {gameLocale} from "../client/locale";
import {subtitleText} from "../client/subtitles";
import {localizeMarkup,setUiText} from "../client/ui-text";
import "./ending-film.css";

import { isEndingCut, type EndingCutId } from "./ending-cuts";
export { isEndingCut, type EndingCutId };

type Line = { storyId?: string; mouth?: string; awaitingVoice?: boolean; who: string; text: string; pt?: string; start: number; end: number };
type Scene = {
  id: string; start: number; end: number; action: string;
  cards?: { at: number; text: string; length?: number }[];
  black?: boolean; fadeIn?: number; fadeOut?: number;
  clip?: { src: string; at: number; length: number };
};
type Music = { id:string; src:string; scene:string; at:number; offset?:number;
  reprise?:{until:string;scene:string;offset?:number} };
type Cut = { music?:Music; id: EndingCutId; title: string; duration: number; audio: string; scenes: Scene[]; lines: Line[] };
type Stage = Awaited<ReturnType<typeof import("./ending-stage").createEndingStage>>;
const base = import.meta.env.BASE_URL + "film/endings/";

/** The game world as the picture: places the scene, aims the game camera, and says whether its cast has loaded. */
export type EndingLineCue = {id:string;seconds:number};
export type WorldStage = {
  readonly hour?:number;
  shot(scene:string,seconds:number,speaker?:string,mouth?:number,cue?:EndingLineCue,behindCard?:boolean):boolean;
  dispose():void;
};

export function playEndingFilm(id: EndingCutId, options: { title:string; onDone: () => void; gallerySave?:()=>GallerySave; onFilmEnd?:(played:boolean)=>void; volume?: number; captions?: boolean; previewScene?: string; startScene?:string; world?: WorldStage; variant?: "gang" }) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const overlay = document.createElement("dialog");
  overlay.className = "ending-film";
  overlay.dataset.ending = id;
  if(options.variant)overlay.dataset.variant=options.variant;
  overlay.dataset.state = "loading";
  overlay.setAttribute("aria-label", "Campaign ending");
  overlay.innerHTML = `<canvas aria-hidden="true"></canvas><video muted playsinline hidden></video>
    <div class="ef-fade" aria-hidden="true"></div><div class="ef-card" hidden></div><div class="ef-action" hidden></div>
    <div class="ef-status" role="status">Preparing ending…</div>
    <div class="ef-caption" hidden><b></b><span></span></div>
    <footer><button type="button" data-control="listen" hidden>Continue with dialogue</button><button type="button" data-control="play" disabled>Play ending</button>
    <button type="button" data-control="captions">Captions</button>
    <button type="button" data-control="leave">Skip ending</button></footer>`;
  const el = <T extends HTMLElement>(selector: string) => overlay.querySelector<T>(selector)!;
  const canvas = el<HTMLCanvasElement>("canvas"), video = el<HTMLVideoElement>("video");
  const fade = el(".ef-fade");
  const status = el(".ef-status"), card = el(".ef-card"), action = el(".ef-action"), caption = el(".ef-caption");
  const speaker = el(".ef-caption b"), words = el(".ef-caption span");
  const play = el<HTMLButtonElement>('[data-control="play"]');
  const listen = el<HTMLButtonElement>('[data-control="listen"]');
  const cc = el<HTMLButtonElement>('[data-control="captions"]');
  const portugueseCaptions = gameLocale() === "pt-BR";
  localizeMarkup(overlay);
  caption.lang = gameLocale();
  const leave = el<HTMLButtonElement>('[data-control="leave"]');
  const audio = new Audio(), score = new Audio();
  let scoreAt=Infinity,scoreUntil=Infinity,repriseAt=Infinity,scoreFailed=false,scoreStarting=false;
  const filmLevel=Math.min(1, Math.max(0, options.volume ?? 1));
  score.preload="auto";
  score.onerror=()=>{scoreFailed=true;};
  audio.preload = "auto";
  video.preload = "auto";
  video.muted=filmLevel===0||!id.startsWith("rival-");
  const releaseMix=onMix(()=>{
    audio.volume=filmLevel*mixGain("dialogue");
    video.volume=filmLevel*mixGain(); // A single baked soundtrack on these inserts.
  });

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
  let cut: Cut | undefined, stage: Stage | undefined, shot: Scene | undefined, behindCard: Scene | undefined;
  let firstTime=0, endTime=0;
  let lastPicture=0,lastPaint=0;
  // A location change can stall the GPU while Chrome's independent audio clock keeps running.
  function seek(t:number) {
    if (silent) { elapsed=t; started=performance.now(); } else audio.currentTime=t;
    lastPicture=t;lastPaint=performance.now();
  }
  let played = false, running = false, closed = false, silent = false, captions = options.captions ?? true;
  let ready = false, frame = 0, elapsed = 0, started = 0, clipVisible = false, held = false;
  let controlsTimer=0;
  let clipStarted=false,clipLastTime=0,clipProgressAt=0;
  let lastLine: Line | undefined, currentVideo = "", lastCard = "";
  let castWait=0, listenOnly=false;
  let requestedPlay=false;
  document.body.append(overlay);
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.showModal();
  // Focus the film so Space advances the visible cue.
  overlay.tabIndex = -1; overlay.focus();

  // Keyboard focus and pause always restore the controls.
  function showControls(){
    overlay.removeAttribute("data-quiet");
    clearTimeout(controlsTimer);
    controlsTimer=window.setTimeout(()=>overlay.setAttribute("data-quiet",""),2100);
  }
  overlay.onpointermove=overlay.onpointerdown=showControls;
  showControls();

  function dispose() {
    if (closed) return;
    closed = true;
    releaseMix();abort.abort();
    cancelAnimationFrame(frame); clearTimeout(controlsTimer);
    window.removeEventListener("keydown", keys, true);
    document.removeEventListener("visibilitychange", visibility);
    clearTake();
    for (const media of [audio, score]) { media.pause(); media.removeAttribute("src"); media.load(); }
    stage?.dispose();
    options.world?.dispose();
    overlay.close();
    overlay.remove();
    if (previous?.isConnected) previous.focus();
  }
  let stopCredits:(()=>void)|undefined,lastStep=-Infinity;
  function done() {
    if(closed)return;
    dispose();options.onFilmEnd?.(played);
    const save=options.gallerySave?.()??entryGallerySave();
    // Standalone previews have no campaign writer. Keep their watched art in this showing only.
    const gallery=played?{...save,seenEndings:[...seenEndings(save),id]}:save;
    stopCredits=playEndingCredits(id,gallery,{...options,scoreId:cut?.music?.id,lastStep});
  }
  function showStatus(message: string) { setUiText(status,message); status.hidden = !message; }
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
    audio.pause(); video.pause(); score.pause(); cancelAnimationFrame(frame);
    overlay.dataset.state = "paused"; setUiText(play,"Resume");
  }
  function visibleClip(active: boolean) {
    clipVisible = active;
    video.hidden = !active;
    overlay.dataset.medium = active ? "clip" : options.world ? "world" : stage ? "engine" : "screenplay";
    action.hidden = active || !!stage || !!options.world;
  }
  // The score follows the film clock on Space, pause and single-scene previews.
  function scoreAtTime(t:number) {
    if (!cut?.music || scoreFailed) return;
    const reprise=t>=repriseAt;
    const elapsed=t-(reprise?repriseAt:scoreAt);
    const offset=elapsed+((reprise?cut.music.reprise?.offset:cut.music.offset)??0);
    const end=Math.min(endTime,reprise?Infinity:scoreUntil);
    if (!running || held || elapsed<0 || t>=end || offset>=score.duration) {
      if(!score.paused) score.pause();
      return;
    }
    const fade=Math.min(1,elapsed/.65,(end-t)/.9);
    // Ease down before a line and back up after the answer. Adjacent voices
    // share a dip so the music never jumps to full volume between sentences.
    let room=1;
    for(const line of cut.lines){
      if(line.start>t+.26)break;
      if(line.end>t-.85)room=Math.min(room,Math.max(0,(line.start-t)/.26,(t-line.end)/.85));
    }
    score.volume=filmLevel*mixGain("music")*(.24+.48*room)*Math.max(0,fade);
    if(score.readyState && !score.seeking && Math.abs(score.currentTime-offset)>.35) score.currentTime=offset;
    if(!scoreStarting && score.paused){
      scoreStarting=true;
      void score.play().catch(error=>{if(error.name!=="AbortError")scoreFailed=true;}).finally(()=>{scoreStarting=false;});
    }
  }
  let paintedAt=0;
  function paint(seekTime?:number) {
    if (!cut || closed) return;
    const now=performance.now();
    let t=Math.max(firstTime,seekTime ?? time());
    if (seekTime===undefined && id.startsWith("rival-") && options.world && running && lastPaint && now-lastPaint>700 && t-lastPicture>.6 && !shot?.black) {
      t=lastPicture;seek(t);
      if(clipVisible&&shot?.clip)video.currentTime=Math.max(0,t-shot.start-shot.clip.at);
    }
    lastPicture=t;lastPaint=now;
    if (t >= endTime) { done(); return; }
    const s = cut.scenes.find(s => t < s.end) ?? cut.scenes.at(-1)!;
    paintedAt=t;
    const local = Math.max(0, t - s.start);
    const entering=shot!==s;
    if (entering) {
      const index=cut.scenes.indexOf(s);
      behindCard=s.black?cut.scenes[index+1]:undefined;
      // Building a location can take a full frame on a cold GPU. Start the
      // title and the narrator together after submitting that first frame.
      if(options.world&&behindCard&&!behindCard.black)hold(true);
      shot = s; overlay.dataset.scene = s.id; overlay.toggleAttribute("data-black",!!s.black); setUiText(action,s.action);
      // Let the idle decoder prepare the next insert. Keep the same source across
      // intervening dialogue, with no second player or repeated HTTP ranges.
      const take=s.clip??cut.scenes.slice(index+1).find(next=>next.clip)?.clip;
      const src=take?.src??"";
      if(src!==currentVideo){
        if(currentVideo)clearTake();
        currentVideo=src;
        if(src&&!rejectedClips.has(src))void loadTake(src);
      }
      video.dataset.clip=s.clip?.src.split("/").pop()??"";
      requestedPlay=false;clipStarted=false;clipLastTime=0;clipProgressAt=0;
      visibleClip(false);
    }
    const clip = s.clip;
    let waitingForClip=false;
    // The police mix leaves silence on either side of each insert for the transition.
    const clipFade = clip && id==="police" ? Math.max(0, Math.min(.35, clip.at, s.end-s.start-clip.at-clip.length)) : 0;
    const clipEnd = clip ? clip.at + clip.length : 0;
    const finishing = clipFade>0 && clipStarted && !video.ended;
    const atClip=!!clip && !rejectedClips.has(clip.src) && local>=clip.at && (local<clipEnd || finishing);
    if (clip && atClip) {
      const target=local-clip.at;
      if(!clipProgressAt || video.currentTime!==clipLastTime){
        clipLastTime=video.currentTime;clipProgressAt=performance.now();
      }
      if(id==="deadline" && clipStarted && !video.seeking && Math.abs(video.currentTime-target)>.45)video.currentTime=target;
      if(running && !requestedPlay && video.readyState>=2 && video.paused && !video.ended){
        if(!clipFade && !clipStarted && target>.2)video.currentTime=target;
        requestedPlay=true;
        void video.play().catch(error=>{if(currentVideo!==clip.src || error.name==="AbortError")return;
          if(error.name==="NotAllowedError" && !video.muted)video.muted=true;
          else rejectedClips.add(clip.src);}).finally(()=>{if(currentVideo===clip.src)requestedPlay=false;});
      }
      // Hold the mix on the cue until Chrome presents the take or the decoder stalls.
      waitingForClip=!video.ended&&(!clipStarted||video.readyState<2||target-video.currentTime>.25 || (clipFade>0 && local>=clipEnd-.12));
      if(waitingForClip && performance.now()-clipProgressAt>(id==="police"?4000:8000)){
        rejectedClips.add(clip.src);waitingForClip=false;video.pause();visibleClip(false);
      }else visibleClip(clipStarted && (id==="ransom" || (id==="deadline" || !video.seeking) && (id==="police" || !video.ended))); // Deadline holds its last frame while seeking.
    } else {
      if (!video.paused) video.pause();
      if (clipVisible) visibleClip(false);
    }
    let clipShade=0;
    if (id.startsWith("rival-") && options.variant!=="gang" && clip && atClip)
      clipShade=Math.max(0,1-video.currentTime/.35,1-(clip.length-video.currentTime)/.35);
    if (clipFade && clip && !rejectedClips.has(clip.src)) {
      clipShade = local < clip.at ? local / clipFade
        : !video.ended ? Math.max(1-video.currentTime/clipFade, 1-(clip.length-video.currentTime)/clipFade)
        : 1-Math.max(0,local-clipEnd)/clipFade;
    }
    const explainClip=!!clip&&rejectedClips.has(clip.src)&&local>=clip.at&&local<clipEnd;
    if(stage||options.world)action.hidden=!explainClip;
    const line = cut.lines.find(l => t >= l.start && t < l.end);
    if (line !== lastLine) {
      lastLine = line;
      speaker.textContent = portugueseCaptions && line?.who === "Narrator" ? "Narrador" : line?.who ?? "";
      words.textContent = line ? (portugueseCaptions ? line.pt ?? subtitleText(line.text) : line.text) : "";
    }
    caption.hidden = !(line && (captions || line.awaitingVoice));
    const title = s.cards?.find(c => local >= c.at && (id==="ransom" && s.black || local < c.at + (c.length ?? 3)))?.text ?? "";
    if (lastCard !== title) { lastCard = title; setUiText(card,title); card.hidden = !title; }
    const shade=Math.max(1-(endTime-t)/.85,clipShade,s.black?1:0,s.fadeIn?1-local/s.fadeIn:0,s.fadeOut?1-(s.end-t)/s.fadeOut:0);
    fade.style.opacity=String(Math.min(1,shade));
    if (options.world) {
      const elapsedLine=t-(line?.start??t);
      const frameRate=id==="deadline"?25:line?.mouth?line.mouth.length/(line.end-line.start):0;
      const frame=Math.floor(elapsedLine*frameRate);
      const mouth=parseInt(line?.mouth?.[frame]??"0",16)/15;
      // Stage the next location under the black title. Keep its action at
      // zero until the current narration and time card have finished.
      const worldReady=behindCard&&!behindCard.black
        ? options.world.shot(behindCard.id,0,undefined,0,undefined,true)
        : options.world.shot(s.id,local,line?.who,mouth,line?.storyId?{id:line.storyId,seconds:elapsedLine}:undefined);
      const missingCast=!worldReady && !atClip && !s.black;
      if (missingCast && !castWait) castWait=performance.now();
      if (!missingCast) castWait=0;
      listen.hidden=listenOnly || !castWait || performance.now()-castWait<8000;
      hold((missingCast && !listenOnly) || waitingForClip || !!(entering&&behindCard&&!behindCard.black));
      const covered=!listenOnly&&!clipVisible&&(missingCast&&s.start===firstTime||waitingForClip&&clip?.at===0&&!clipStarted);
      overlay.toggleAttribute("data-covered",covered);
      if(covered)fade.style.opacity="1";
      if (missingCast && listenOnly) action.hidden=false;
    }
    else if (stage) {
      hold(waitingForClip);
      if(!clipVisible) try { stage.shot(s.id, local, s.end - s.start, line?.who); }
      catch (error) { console.error("Ending picture unavailable", error); stage.dispose(); stage = undefined; visibleClip(false); }
    }
    scoreAtTime(t);
  }
  function tick() {
    paint();
    if (!running || closed) return;
    frame=requestAnimationFrame(tick);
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
    lastPaint=0;started = performance.now(); clipProgressAt=0; played = true; running = true; overlay.dataset.state = "playing";
    showStatus(""); setUiText(play,"Pause"); tick();
  }
  function visibility() { if (document.hidden) pause(); }
  /** Playtest Space: on to the next line or scene, whichever starts first. */
  function skipAhead() {
    if (!cut) return;
    // A busy renderer can leave the soundtrack ahead of the last visible cue.
    // Step from the picture the player saw, including a line just after a cut.
    const after = (start:number) => start > paintedAt + .0001;
    const nextCard=shot?.cards?.map(card=>shot!.start+card.at).find(after);
    const to = Math.min(nextCard ?? endTime, cut.lines.find(l => after(l.start))?.start ?? endTime, cut.scenes.find(s => after(s.start))?.start ?? endTime);
    if (to >= endTime) { done(); return; }
    // Media clocks may round a seek just below the requested scene boundary.
    const inside = Math.min(to + .001, endTime);
    seek(inside);
    paint(inside);
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (running) pause(); else done(); }
    else if (e.code === "Space") {
      e.preventDefault(); e.stopImmediatePropagation();
      if(e.repeat)return;
      if (running) { lastStep=performance.now(); skipAhead(); } else void start();
    }
  }
  listen.onclick=()=>{listenOnly=true;captions=true;cc.setAttribute("aria-pressed","true");paint();};
  play.onclick = () => { if (running) pause(); else void start(); };
  cc.setAttribute("aria-pressed", String(captions));
  cc.onclick = () => { captions = !captions; cc.setAttribute("aria-pressed", String(captions)); paint(); };
  leave.onclick = done;
  overlay.oncancel = e => { e.preventDefault(); };
  window.addEventListener("keydown", keys, true);
  document.addEventListener("visibilitychange", visibility);
  audio.ontimeupdate=()=>{
    if(id.startsWith("rival-")&&options.world&&running&&!held&&lastPaint&&performance.now()-lastPaint>600){
      hold(true);video.pause();
    }
  };
  audio.onended = done;
  audio.onerror = () => {
    if (closed || silent || !cut) return;
    const wasRunning = running; pause();
    elapsed = Math.max(firstTime,audio.currentTime); silent = true; captions = true; cc.setAttribute("aria-pressed", "true");
    showStatus("Audio unavailable. Play with subtitles.");
    setUiText(play,"Play with subtitles");
    if (wasRunning) void start();
  };
  video.onplaying=()=>{clipStarted=true;clipProgressAt=performance.now();};
  video.onerror = () => { if (!closed && currentVideo && video.error) { rejectedClips.add(currentVideo); visibleClip(false); } };
  void (async () => {
    try {
      const response = await fetch(base + (options.variant==="gang"?"gang-timeline.json":"timeline.json"), { signal: abort.signal });
      if (!response.ok) throw Error("Missing ending timeline");
      const data: { cuts: Cut[] } = await response.json();
      cut = data.cuts.find(c => c.id === id);
      if (!cut?.scenes.length) throw Error("Ending has no scenes");
      if (closed) return;
      if(cut.music){
        const music=cut.music, cue=cut.scenes.find(s=>s.id===music.scene);
        if(cue){scoreAt=cue.start+music.at;score.src=new URL(music.src,document.baseURI).href;}
        if(music.reprise){
          scoreUntil=cut.scenes.find(s=>s.id===music.reprise!.until)?.start??Infinity;
          repriseAt=cut.scenes.find(s=>s.id===music.reprise!.scene)?.start??Infinity;
        }
      }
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
      overlay.dataset.state = "error"; showStatus("Couldn’t load this ending."); setUiText(leave,"Continue");
    }
  })();
  return ()=>{dispose();stopCredits?.();};
}
