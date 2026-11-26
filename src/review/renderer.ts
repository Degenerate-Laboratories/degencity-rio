import { WebGPURenderer } from "three/webgpu";

/** Both review views share the same GPU setup and own their individual lifecycle. */
export async function createReviewRenderer(canvas: HTMLCanvasElement, trackTimestamp = false): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    trackTimestamp,
    forceWebGL: new URLSearchParams(location.search).get("renderer") === "webgl2",
  });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  return renderer;
}

export function rendererLabel(renderer: WebGPURenderer): string {
  return "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
}
