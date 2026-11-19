// The document's first image paints before either the renderer or the cast manifest loads.
const frame = document.querySelector("[data-montage]");
if (frame) {
  const current = frame.querySelector("img");
  const base = new URL("../", document.currentScript.src);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const show = async () => {
    const response = await fetch(new URL("loading/cast.json", base));
    if (!response.ok) return;
    const slides = await response.json();
    let index = 0;
    async function next() {
      if (frame.closest("[hidden]")) return;
      if (!document.hidden && slides.length > 1) {
        index = (index + 1) % slides.length;
        const slide = slides[index], image = new Image();
        image.src = new URL(slide.src, base).href;
        try {
          await image.decode();
          const old = current.cloneNode(false);
          old.removeAttribute("id");
          old.alt = "";
          old.setAttribute("aria-hidden", "true");
          current.src = image.src;
          current.alt = slide.label;
          current.dataset.slide = slide.id;
          if (!reduced.matches) {
            current.after(old);
            old.animate([{opacity:1},{opacity:0}],{duration:700}).finished.finally(() => old.remove());
          }
        } catch { /* A missing illustration leaves the current one on screen. */ }
      }
      setTimeout(next, 3250);
    }
    setTimeout(next, 1250);
  };
  void show().catch(() => {});
}
