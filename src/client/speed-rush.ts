// The high-speed "rush" overlay: a faint cool-grey peripheral tint, a neutral glassy edge blur over the real scene, and a
// live wind-trail OPTICAL-FLOW field. The trails are not looping comets with fixed screen homes — they are streaks that
// stream outward from the centre with optical expansion (fastest in the periphery, like the view through a windshield at
// speed) and, the instant a head passes the corner, RESPAWN at a fresh random origin near the centre. Nothing holds a
// fixed position, nothing replays the same path, nothing sits still: the field continuously moves relative to the camera.
// Driven per frame from `update(speedKmh)` (called every frame by the main loop). Pure DOM/CSS above the WebGPU canvas
// (no render-target or shader cost), fully off (display:none) below rushFrom km/h.
const rushFrom = 160, rushFull = 300;              // km/h: off below rushFrom; onset ~175, clearly present by 200 (~0.29), intense by 300
const rushBlurPx = 800;                              // px: max edge blur at full speed (neutral/colourless; radius scales with --blur)
const rushBlurGamma = .85;                         // blur ramp shape (intensity^gamma): <1 brings the peripheral distortion in a touch earlier
const rushTintColor = "150,170,205";               // desaturated cool blue-grey (premium-sim look, NOT electric blue)
const rushTintMid = .015, rushTintA = .11;         // tint alpha at the mid ring (72%) / outer rim (100%) at FULL tint — deliberately barely there
const rushTintGamma = 2.0;                         // tint ramp shape (intensity^gamma): >1 keeps it near-invisible until high speed, a subtle accent at max

// Wind-trail optical-flow field. Positions are kept in HALF-DIAGONAL units (0 at centre, 1 at the screen corner), so the
// field is resolution-independent and adapts to resize for free; they are converted to px each frame.
const rushTrailCount = 7;                          // streaks alive in the flow at once
const rushBirthFrac = .010;                          // a head is (re)born within this fraction of the half-diagonal of the centre
const rushInnerClearFrac = .85;                     // centre stays clear: a streak fades in (quadratically) over this fraction of the half-diagonal
const rushExitFrac = 1.12;                          // respawn once a head passes this fraction of the half-diagonal (just past the corner)
const rushFadeOutFrac = .14;                        // a streak fades out over this last fraction of its travel before the exit radius
const rushFlowMin = 1.8, rushFlowMax = 5.5;         // outward flow speed (half-diagonals/sec) at rushFrom..rushFull — ties to vehicle speed
const rushOriginOffsetY = -0.15;                     // field origin vertical offset in half-diagonals: -0.2 ≈ horizon line (upper third of screen)
const rushExpandBase = .30, rushExpand = 1.6;       // optical expansion: speed = flow * (base + rushExpand * radius); periphery moves fastest
const rushLenMinPct = 8, rushLenMaxPct = 42;        // streak length as a % of the half-diagonal, across min..max of (radius + speed)
const rushTrailWidth = 5;                           // px: streak thickness
const rushHeadMin = 8, rushHeadMax = 15;            // px: head dot diameter (varied per streak)
const rushHeadGlow = 10;                            // px: glow radius around a head
const rushAngleDrift = 12;                          // deg: heading wobble off true-radial so the flow is directional, not a symmetric burst
const rushSpeedVary = .7;                           // per-streak speed spread: multiplier in 0.7..(0.7+this)
const rushRampPerSec = 9;                           // how fast field intensity eases toward the speed target (per second) — no pop-in/out
const rushTrailStrength = .54;                       // the trails' share of the speed ramp: overall strength multiplier on --rush
const rushFieldFloor = .55, rushFieldGamma = .5;    // trails stay solidly visible the moment they are on: opacity = floor + (1-floor)*cur^gamma
const rushVisibleGamma = 2.0;                        // visibility envelope shape (intensity^gamma): >1 fades out earlier than field opacity

const HEAD_BG = "radial-gradient(circle, rgba(245,250,255,1) 0%, rgba(215,232,255,.85) 38%, rgba(200,224,255,0) 72%)";
const TAIL_BG = "linear-gradient(to left, rgba(235,245,255,.95) 0%, rgba(235,245,255,.4) 22%, rgba(235,245,255,0) 100%)";

type Streak = { el: HTMLDivElement; tail: HTMLElement; head: HTMLElement; hx: number; hy: number; vd: number; sp: number };

/**
 * A speed-reactive screen overlay. `update(speedKmh)` ramps it in above rushFrom and steps a live optical-flow field of
 * wind trails whose speed and length track the car; `dispose()` removes it. The tint and neutral edge blur are separate
 * layers on their own ramps (--tint, --blur). Degrades cleanly where backdrop-filter is unsupported (tint + trails still
 * show).
 */
export function createSpeedRush() {
  if (typeof document === "undefined") return { update() {}, dispose() {} };
  const root = document.createElement("div");
  root.className = "speed-rush";
  Object.assign(root.style, {
    position: "fixed", inset: "0", width: "100%", height: "100%", zIndex: "30", pointerEvents: "none",
    overflow: "hidden", display: "none", contain: "strict",
  } as Partial<CSSStyleDeclaration>);
  root.style.setProperty("--rush", "0"); root.style.setProperty("--blur", "0"); root.style.setProperty("--tint", "0");

  // Edge blur: a full-screen, COLOURLESS backdrop blur whose radius scales with --blur (its own speed ramp), masked to
  // the rim so the centre stays razor-sharp and only the periphery smears like wind pressure on glass. A very smooth
  // multi-stop mask eases the blur in progressively toward the edges with no visible ring. The real scene keeps its colours.
  const blur = document.createElement("div");
  const edgeMask = "radial-gradient(ellipse 82% 82% at 50% 50%, transparent 28%, rgba(0,0,0,.35) 58%, #000 92%)";
  const blurCss = `blur(calc(var(--blur) * ${rushBlurPx}px))`;
  Object.assign(blur.style, {
    position: "absolute", inset: "0", backdropFilter: blurCss, WebkitBackdropFilter: blurCss,
    maskImage: edgeMask, WebkitMaskImage: edgeMask,
  } as Partial<CSSStyleDeclaration>);

  // Peripheral cool-grey tint: clear centre, a faint desaturated accent building only at the very rim. Its own LATE ramp
  // (--tint, quadratic) keeps it near-invisible until high speed — an atmospheric hint, never a colour cast on the scene.
  const tint = document.createElement("div");
  Object.assign(tint.style, {
    position: "absolute", inset: "0", opacity: "var(--tint)",
    background: `radial-gradient(ellipse at center, transparent 40%, rgba(${rushTintColor},${rushTintMid}) 72%, rgba(${rushTintColor},${rushTintA}) 100%)`,
  } as Partial<CSSStyleDeclaration>);

  // Trails container: all streaks live at the screen centre (left/top 50%) and are positioned each frame by a translate3d
  // in half-diagonal→px units plus a rotate to their heading. Whole field fades in with speed via --rush.
  const trails = document.createElement("div");
  // A soft dark halo on the whole field so the bright streaks keep contrast over Rio's bright sky and sand, not just dark scenes.
  Object.assign(trails.style, { position: "absolute", inset: "0", opacity: "var(--rush)", filter: "drop-shadow(0 0 1.5px rgba(0,0,0,.55))" } as Partial<CSSStyleDeclaration>);

  const streaks: Streak[] = [];
  function respawn(s: Streak, seed: boolean) {
    const ang = Math.random() * Math.PI * 2;
    // Area-uniform radius (r = sqrt of a uniform over r²) so streaks spread evenly, not clustered near the centre.
    // Spawn around the shifted visual origin (0, rushOriginOffsetY)
    const a = seed ? rushBirthFrac : rushBirthFrac * 0.25, b = seed ? rushExitFrac : rushBirthFrac;
    const r = Math.sqrt(a * a + Math.random() * (b * b - a * a));                     // seed: whole field · rebirth: near centre
    s.hx = Math.cos(ang) * r;
    s.hy = Math.sin(ang) * r;
    s.vd = ang + (Math.random() * 2 - 1) * rushAngleDrift * Math.PI / 180;            // outward, wobbled off true-radial
    s.sp = 0.7 + Math.random() * rushSpeedVary;
    const sz = rushHeadMin + Math.random() * (rushHeadMax - rushHeadMin);
    s.head.style.width = s.head.style.height = `${sz.toFixed(1)}px`;
    s.head.style.marginLeft = s.head.style.marginTop = `${(-sz / 2).toFixed(1)}px`;
    s.tail.style.filter = `blur(${(0.5 + Math.random() * 1.1).toFixed(2)}px)`;
  }
  for (let i = 0; i < rushTrailCount; i++) {
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "absolute", left: "50%", top: "50%", width: "0", height: "0", opacity: "0",
      willChange: "transform, opacity",
    } as Partial<CSSStyleDeclaration>);
    const tail = document.createElement("div");                                        // extends backward (local -X) from the head
    Object.assign(tail.style, {
      position: "absolute", left: "0", top: "0", height: `${rushTrailWidth}px`, marginTop: `${-rushTrailWidth / 2}px`,
      borderRadius: `${rushTrailWidth / 2}px`, transform: "translateX(-100%)", transformOrigin: "100% 50%", background: TAIL_BG,
    } as Partial<CSSStyleDeclaration>);
    const head = document.createElement("div");                                        // bright dot at the leading tip (local origin)
    Object.assign(head.style, {
      position: "absolute", left: "0", top: "0", borderRadius: "50%", background: HEAD_BG,
      filter: `drop-shadow(0 0 ${rushHeadGlow}px rgba(195,222,255,.9))`,
    } as Partial<CSSStyleDeclaration>);
    el.append(tail, head);
    const s: Streak = { el, tail, head, hx: 0, hy: 0, vd: 0, sp: 1 };
    respawn(s, true);
    streaks.push(s); trails.append(el);
  }

  root.append(blur, tint, trails);
  document.body.append(root);

  function step(dt: number, intensity: number) {
    const half = Math.hypot(innerWidth, innerHeight) / 2;                              // px per half-diagonal unit
    const flow = rushFlowMin + intensity * (rushFlowMax - rushFlowMin);                // half-diagonals/sec
    for (const s of streaks) {
      let r = Math.hypot(s.hx, s.hy);
      const v = flow * (rushExpandBase + rushExpand * r) * s.sp;                       // outward speed grows with radius (expansion)
      s.hx += Math.cos(s.vd) * v * dt; s.hy += Math.sin(s.vd) * v * dt;
      r = Math.hypot(s.hx, s.hy);
      if (r > rushExitFrac) { respawn(s, false); s.el.style.opacity = "0"; continue; }
      let o = r < rushInnerClearFrac ? Math.pow(r / rushInnerClearFrac, 2) : 1;        // quadratic fade in from the deep clear centre
      o *= .04 + .96 * r;                                                              // radial bias: even dimmer center, full toward rim
      const edge = (rushExitFrac - r) / (rushExitFrac * rushFadeOutFrac);
      if (edge < 1) o *= Math.max(0, edge);                                            // fade out before the corner
      const lenPct = rushLenMinPct + (rushLenMaxPct - rushLenMinPct) * Math.min(1, r * 0.6 + intensity * 0.5);
      s.tail.style.width = `${(lenPct / 100 * half).toFixed(1)}px`;
      s.el.style.transform = `translate3d(${(s.hx * half).toFixed(1)}px,${((s.hy + rushOriginOffsetY) * half).toFixed(1)}px,0) rotate(${(s.vd * 180 / Math.PI).toFixed(1)}deg)`;
      s.el.style.opacity = o.toFixed(3);
    }
  }

  let cur = 0, lastTs = 0, visible = false;
  return {
    update(speedKmh: number | undefined) {
      const ts = performance.now();
      const sp = speedKmh ?? 0;
      const target = Math.max(0, Math.min(1, (sp - rushFrom) / (rushFull - rushFrom)));
      if (target <= 0) {
        const vis = Math.pow(cur, rushVisibleGamma);              // visibility envelope fades to zero first
        if (vis <= 0.002) {                                       // fully off: hide and reset
          if (visible) { root.style.display = "none"; visible = false; }
          lastTs = 0; cur = 0; return;
        }
      }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016; lastTs = ts;
      cur += (target - cur) * Math.min(1, dt * rushRampPerSec);   // ease toward the speed target
      if (!visible) { root.style.display = "block"; visible = true; }
      const field = rushTrailStrength * (rushFieldFloor + (1 - rushFieldFloor) * Math.pow(cur, rushFieldGamma));
      const vis = Math.pow(cur, rushVisibleGamma);                // visibility envelope
      root.style.setProperty("--rush", (field * vis).toFixed(3)); // trails share of the speed ramp * visibility
      root.style.setProperty("--blur", Math.pow(cur, rushBlurGamma).toFixed(3));      // neutral edge distortion
      root.style.setProperty("--tint", Math.pow(cur, rushTintGamma).toFixed(3));      // faint cool accent, ramps in late
      step(dt, cur);
    },
    dispose() { root.remove(); },
  };
}
