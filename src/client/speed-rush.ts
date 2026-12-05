// The high-speed "rush" overlay: a blue vignette, radial wind-stripes streaming from the centre, and a glassy blur that
// builds toward the screen edges — all fading in with speed. Pure DOM over the canvas (no render-target cost), gated so
// it is fully off (display:none, no backdrop-filter work) below rushFrom km/h and at full strength by rushFull.
// rushTintA = edge blue alpha at full; rushBlurPx = max edge blur; rushStripeA = max wind-stripe brightness.
const rushFrom = 200, rushFull = 330, rushTintA = .5, rushBlurPx = 6, rushStripeA = .16;
// Only restyle when the intensity actually moves, to avoid thrashing backdrop-filter every frame.
const rushStep = .03;

/**
 * A speed-reactive screen overlay. `update(speedKmh)` ramps it in above rushFrom; `dispose()` removes it. Degrades
 * cleanly where backdrop-filter is unsupported (the tint and stripes still show; only the edge blur is skipped).
 */
export function createSpeedRush() {
  if (typeof document === "undefined") return { update() {}, dispose() {} };
  const root = document.createElement("div");
  root.className = "speed-rush";
  Object.assign(root.style, {
    position: "fixed", inset: "0", zIndex: "30", pointerEvents: "none", overflow: "hidden",
    display: "none", opacity: "0", transition: "opacity .12s linear", contain: "strict",
  } as Partial<CSSStyleDeclaration>);

  // Edge blur: full-screen backdrop blur masked to the rim, so the centre stays sharp and the edges go glassy.
  const blur = document.createElement("div");
  const edgeMask = "radial-gradient(ellipse 72% 72% at 50% 50%, transparent 46%, #000 88%)";
  Object.assign(blur.style, {
    position: "absolute", inset: "0", backdropFilter: `blur(${rushBlurPx}px)`,
    WebkitBackdropFilter: `blur(${rushBlurPx}px)`, maskImage: edgeMask, WebkitMaskImage: edgeMask,
  } as Partial<CSSStyleDeclaration>);

  // Blue vignette: clear centre, blue rim.
  const tint = document.createElement("div");
  Object.assign(tint.style, {
    position: "absolute", inset: "0",
    background: `radial-gradient(ellipse 75% 75% at 50% 50%, rgba(40,96,255,0) 34%, rgba(34,86,255,${rushTintA}) 100%)`,
  } as Partial<CSSStyleDeclaration>);

  // Wind stripes: thin radial spokes from the centre, screened in and faded out at the very centre and rim.
  const stripes = document.createElement("div");
  const spokeMask = "radial-gradient(circle at 50% 50%, transparent 14%, #000 48%, transparent 98%)";
  Object.assign(stripes.style, {
    position: "absolute", inset: "0", mixBlendMode: "screen", maskImage: spokeMask, WebkitMaskImage: spokeMask,
    background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(220,235,255,0) 0deg, rgba(220,235,255,${rushStripeA}) .35deg, rgba(220,235,255,0) .95deg)`,
  } as Partial<CSSStyleDeclaration>);

  root.append(blur, tint, stripes);
  document.body.append(root);

  let shown = -1;
  return {
    update(speedKmh: number) {
      const intensity = Math.max(0, Math.min(1, (speedKmh - rushFrom) / (rushFull - rushFrom)));
      if (Math.abs(intensity - shown) < rushStep && !(intensity === 0 && shown > 0)) return;
      shown = intensity;
      if (intensity <= 0) { root.style.display = "none"; root.style.opacity = "0"; return; }
      root.style.display = "block";
      root.style.opacity = String(intensity);
    },
    dispose() { root.remove(); },
  };
}
