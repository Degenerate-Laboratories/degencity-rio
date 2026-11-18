import {
  atlasAxis, core, locations, projectRio, projection, routes,
  type AtlasLocation, type Point2, type RioAtlasData,
} from "../content/geography/rio-geography";
import atlasDataUrl from "../content/geography/rio-atlas-osm.json?url";
import "./rio-map.css";

const side = projection.sideMetres;
const sideKilometres = (side / 1000).toFixed(1);
const square: Point2[] = [[0, 0], [side, 0], [side, side], [0, side]];
const corePolygon = core.map(projectRio);
const landmarks = locations.map((location) => ({ ...location, point: projectRio(location.coordinates) }));
const majorLandmarks = landmarks.filter((location) => location.kind !== "Fictional venue");

const colors = {
  frame: "#16282c",
  sea: "#10343b",
  land: "#3a4839",
  green: "#314d39",
  coast: "#7b9c8c",
  path: "#586a59",
  street: "#71816a",
  connector: "#b0a587",
  major: "#c4aa81",
  core: "#e2bb6d",
  extension: "#74c9bd",
  story: "#eca38c",
  text: "#fff0d7",
};

const routeMarkup = routes.map((route, index) => `
  <button type="button" class="rio-map-route" data-route-index="${index}" aria-pressed="false">
    <strong>${route.name}</strong><span>${route.state}</span>
  </button>`
).join("");

const landmarkMarkup = landmarks.map((landmark, index) => `
  <button type="button" class="rio-map-location" data-location-index="${index}" aria-pressed="false">
    <span class="rio-map-location-dot" data-location-kind="${landmark.kind}" aria-hidden="true"></span>
    <span>${landmark.name}</span>
  </button>`
).join("");

function coordinateDms(point: number[]) {
  const [lon, lat] = point;
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"} · ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? "W" : "E"}`;
}

export function mountRioMap(container: HTMLElement): () => void {
  const section = document.createElement("section");
  section.className = "rio-atlas";
  section.dataset.reviewContext = "Rio map";
  section.innerHTML = `
    <header class="rio-atlas-head">
      <div>
        <h1>Rio atlas</h1>
        <p>Copacabana’s street core, the Corcovado skyline and the waterfront corridor to Santos Dumont.</p>
      </div>
      <div class="rio-atlas-size"><strong>${sideKilometres} × ${sideKilometres} km</strong><span>Planning square</span></div>
    </header>
    <div class="rio-atlas-layout">
      <div class="rio-map-frame">
        <div class="rio-map-controls" aria-label="Map view controls">
          <button type="button" data-map-action="fit">Full square</button>
          <button type="button" data-map-action="copa">Frame Copa</button>
          <button type="button" data-map-action="north" aria-pressed="false">North up</button>
          <div class="rio-map-zooms" aria-label="Zoom controls">
            <button type="button" aria-label="Zoom out" data-map-action="out">−</button>
            <button type="button" aria-label="Zoom in" data-map-action="in">+</button>
          </div>
        </div>
        <div class="rio-map-view">
          <canvas tabindex="0" aria-label="Rio planning atlas. Use plus and minus to zoom, arrow keys to pan, or choose a place in the locations list."></canvas>
          <p class="rio-map-status" role="status">Loading local map data…</p>
        </div>
        <div class="rio-map-tools">
          <div class="rio-map-layers" aria-label="Map layers">
            <label><input type="checkbox" data-map-layer="roads" checked> Roads</label>
            <label><input type="checkbox" data-map-layer="landcover" checked> Green cover</label>
            <label><input type="checkbox" data-map-layer="story" checked> Fictional pins</label>
          </div>
          <span class="rio-map-help">Drag to pan · Scroll to zoom</span>
        </div>
        <div class="rio-map-legend">
          <span><i class="rio-map-swatch core"></i>Copa core</span>
          <span><i class="rio-map-swatch corridor"></i>Route concept</span>
          <span><i class="rio-map-swatch story"></i>Fictional venue</span>
        </div>
      </div>
      <aside class="rio-map-inspect" aria-label="Atlas details">
        <div class="rio-map-card" aria-live="polite">
          <p class="rio-map-card-kind"></p>
          <h2 class="rio-map-card-title"></h2>
          <p class="rio-map-card-detail"></p>
          <p class="rio-map-card-coords"></p>
          <div class="rio-map-missions"></div>
        </div>
        <div class="rio-map-list">
          <h3>Route concepts</h3>
          <div class="rio-map-route-list">${routeMarkup}</div>
        </div>
        <details class="rio-map-list">
          <summary>Places</summary>
          <div class="rio-map-location-list">${landmarkMarkup}</div>
        </details>
      </aside>
    </div>
    <p class="rio-map-credit">
      © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
      / <a href="https://download.geofabrik.de/south-america/brazil/sudeste.html" target="_blank" rel="noreferrer">Geofabrik</a> ·
      <a href="${atlasDataUrl}" download="rio-atlas-osm.json">Download ODbL 1.0 extract</a>
    </p>
  `;
  container.append(section);

  const canvas = section.querySelector("canvas")!;
  const view = section.querySelector<HTMLElement>(".rio-map-view")!;
  const context = canvas.getContext("2d");
  const status = section.querySelector<HTMLElement>(".rio-map-status")!;
  if (!context) {
    status.textContent = "A 2D browser canvas is required for the atlas. Places and route details are available in the sidebar.";
  }

  const controller = new AbortController();
  const listener = { signal: controller.signal };
  const placeButtons = [...section.querySelectorAll<HTMLButtonElement>("[data-location-index]")];
  const routeButtons = [...section.querySelectorAll<HTMLButtonElement>("[data-route-index]")];
  const layers = { roads: true, landcover: true, story: true };
  let data: RioAtlasData | undefined;
  let selectedPlace = 0;
  let selectedRoute = -1;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let zoom = 1;
  let center: Point2 = [side / 2, side / 2];
  let north = false;
  let frame = 0;
  let drag: { id: number; start: Point2; center: Point2; moved: boolean } | undefined;

  function write(selector: string, value: string) {
    section.querySelector(selector)!.textContent = value;
  }

  function showMissions(missions: string[]) {
    const list = section.querySelector<HTMLElement>(".rio-map-missions")!;
    list.replaceChildren(...missions.map((mission) => {
      const mark = document.createElement("span");
      mark.textContent = mission;
      return mark;
    }));
  }

  function showDetails() {
    placeButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selectedPlace)));
    routeButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selectedRoute)));
    if (selectedRoute >= 0) {
      const route = routes[selectedRoute];
      const length = data?.routes[route.id]?.lengthMetres;
      section.dataset.reviewContext = route.name;
      write(".rio-map-card-kind", route.state);
      write(".rio-map-card-title", route.name);
      write(".rio-map-card-detail", route.description);
      write(".rio-map-card-coords", length === undefined ? "Planning trace" : `${(length / 1000).toFixed(1)} km · Planning trace`);
      showMissions(route.missions);
      return;
    }

    const location = landmarks[selectedPlace];
    section.dataset.reviewContext = location.name;
    write(".rio-map-card-kind", location.kind);
    write(".rio-map-card-title", location.name);
    write(".rio-map-card-detail", location.description);
    write(".rio-map-card-coords", location.kind === "Fictional venue" ? "Indicative story marker" : coordinateDms(location.coordinates));
    showMissions(location.missions);
  }

  function angle() { return north ? atlasAxis : 0; }

  function unitScale() {
    const extent = side * (Math.abs(Math.cos(angle())) + Math.abs(Math.sin(angle())));
    return Math.max(Math.min(width, height) - 58, 1) / extent * zoom;
  }

  function screen(point: Point2): Point2 {
    const x = point[0] - center[0], y = point[1] - center[1];
    const cosine = Math.cos(angle()), sine = Math.sin(angle()), scale = unitScale();
    return [
      width / 2 + scale * (cosine * x - sine * y),
      height / 2 - scale * (sine * x + cosine * y),
    ];
  }

  function worldDelta(screenX: number, screenY: number): Point2 {
    const scale = unitScale(), cosine = Math.cos(angle()), sine = Math.sin(angle());
    return [(cosine * screenX - sine * screenY) / scale, (-sine * screenX - cosine * screenY) / scale];
  }

  function trace(ctx: CanvasRenderingContext2D, path: Point2[], close = false) {
    for (let index = 0; index < path.length; index++) {
      const [x, y] = screen(path[index]);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    if (close) ctx.closePath();
  }

  function fillPolygons(ctx: CanvasRenderingContext2D, polygons: Point2[][][], color: string) {
    ctx.fillStyle = color;
    for (const polygon of polygons) {
      ctx.beginPath();
      for (const ring of polygon) trace(ctx, ring, true);
      ctx.fill("evenodd");
    }
  }

  function strokeLines(ctx: CanvasRenderingContext2D, paths: Point2[][], color: string, weight: number) {
    ctx.beginPath();
    for (const path of paths) trace(ctx, path);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  function drawGrid(ctx: CanvasRenderingContext2D) {
    ctx.beginPath();
    for (let metre = 1000; metre < side; metre += 1000) {
      trace(ctx, [[metre, 0], [metre, side]]);
      trace(ctx, [[0, metre], [side, metre]]);
    }
    ctx.strokeStyle = "#c1d1ac13";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawScale(ctx: CanvasRenderingContext2D) {
    const scale = unitScale();
    const distance = scale > 0.17 ? 500 : scale >= 0.065 ? 1000 : 2000;
    const w = distance * scale;
    const x = 20, y = height - 24;
    ctx.fillStyle = "#14272ce8";
    ctx.fillRect(x - 7, y - 24, w + 14, 32);
    ctx.fillStyle = colors.text;
    ctx.font = "11px system-ui";
    ctx.textAlign = "left";
    ctx.fillText(distance < 1000 ? `${distance} m` : `${distance / 1000} km`, x, y - 8);
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y - 4);
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.text;
    ctx.stroke();
  }

  function drawCompass(ctx: CanvasRenderingContext2D) {
    const sx = width - 34, sy = 35;
    const theta = north ? 0 : atlasAxis;
    const nx = Math.sin(theta), ny = -Math.cos(theta);
    ctx.beginPath();
    ctx.arc(sx, sy, 23, 0, Math.PI * 2);
    ctx.fillStyle = "#14272ce8";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - nx * 7, sy - ny * 7);
    ctx.lineTo(sx + nx * 9, sy + ny * 9);
    ctx.strokeStyle = colors.core;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", sx + nx * 16, sy + ny * 16);
  }

  function drawLandmark(ctx: CanvasRenderingContext2D, location: AtlasLocation & { point: Point2 }, active: boolean) {
    const [x, y] = screen(location.point);
    if (x < 7 || y < 7 || x > width - 7 || y > height - 7) return;

    const real = location.kind !== "Fictional venue";
    const fill = location.id === "copa" ? colors.core : real ? colors.extension : colors.story;
    const radius = active ? 6 : real ? 4.3 : 3.4;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#14252a";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!active && ((location.id === "botafogo" && zoom < 1.28) || location.id === "steps")) return;
    if (!active && !real && (zoom < 1.7 || width < 580)) return;
    ctx.font = active ? "bold 13px system-ui" : "600 11px system-ui";
    ctx.textBaseline = "middle";
    const spacing = ctx.measureText(location.name).width + 15;
    const origin = x + spacing > width - 8 ? x - spacing : x + 9;
    const labelY = y < 22 ? y + 15 : y;
    ctx.fillStyle = "#14272cee";
    ctx.fillRect(origin - 4, labelY - 8, spacing - 5, 16);
    ctx.fillStyle = active ? colors.text : fill;
    ctx.textAlign = "left";
    ctx.fillText(location.name, origin, labelY);
  }

  function draw() {
    frame = 0;
    if (!context || !width || !height) return;
    const ctx = context;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = colors.frame;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    trace(ctx, square, true);
    ctx.clip();
    ctx.fillStyle = colors.sea;
    ctx.fillRect(0, 0, width, height);
    if (data) {
      fillPolygons(ctx, data.land.map((ring) => [ring]), colors.land);
      if (layers.landcover) fillPolygons(ctx, data.areas.green, colors.green);
      fillPolygons(ctx, data.areas.water, colors.sea);
      strokeLines(ctx, data.coast, colors.coast, 1.15);
    }
    drawGrid(ctx);

    if (data && layers.roads) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const roadStyles = [
        ["path", colors.path, 0.55],
        ["street", colors.street, 0.78],
        ["connector", colors.connector, 1.05],
        ["major", colors.major, 1.35],
      ] as const;
      for (const [kind, color, weight] of roadStyles) strokeLines(ctx, data.roads[kind], color, weight);
    }

    fillPolygons(ctx, [[corePolygon]], "#ebbe522d");
    ctx.beginPath();
    trace(ctx, corePolygon, true);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = colors.core;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (data) {
      for (const [index, route] of routes.entries()) {
        const routeData = data.routes[route.id];
        if (!routeData) continue;
        const active = index === selectedRoute;
        ctx.globalAlpha = active ? 0.97 : 0.26;
        if (index !== 0) ctx.setLineDash([4, 4]);
        strokeLines(ctx, [routeData.path], index === 0 ? colors.core : colors.extension, active ? 3.25 : 1.55);
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }

    if (zoom > 1.5 && layers.story) {
      for (const location of landmarks) {
        if (location.kind === "Fictional venue" && location !== landmarks[selectedPlace]) drawLandmark(ctx, location, false);
      }
    }
    for (const location of majorLandmarks) {
      if (location !== landmarks[selectedPlace]) drawLandmark(ctx, location, false);
    }
    if (selectedPlace >= 0) drawLandmark(ctx, landmarks[selectedPlace], true);
    ctx.restore();
    ctx.beginPath();
    trace(ctx, square, true);
    ctx.strokeStyle = "#88aca5";
    ctx.lineWidth = 1;
    ctx.stroke();
    drawCompass(ctx);
    drawScale(ctx);
  }

  function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function fitSquare() {
    zoom = 1;
    center = [side / 2, side / 2];
  }

  function changeZoom(next: number, origin: Point2 = [width / 2, height / 2]) {
    const previous = worldDelta(origin[0] - width / 2, origin[1] - height / 2);
    zoom = Math.max(1, Math.min(7, next));
    const updated = worldDelta(origin[0] - width / 2, origin[1] - height / 2);
    center = [center[0] + previous[0] - updated[0], center[1] + previous[1] - updated[1]];
    scheduleDraw();
  }

  function focusCopa() {
    zoom = 3.55;
    center = projectRio([-43.1843, -22.9728]);
    selectedPlace = 0;
    selectedRoute = -1;
    showDetails();
  }

  function selectPlace(index: number, recenter: boolean) {
    selectedPlace = index;
    selectedRoute = -1;
    if (recenter) {
      center = landmarks[index].point;
      zoom = Math.max(2, zoom);
    }
    showDetails();
    scheduleDraw();
  }

  function resize() {
    const bounds = view.getBoundingClientRect();
    width = Math.round(bounds.width);
    height = Math.round(bounds.height);
    ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    scheduleDraw();
  }

  section.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.locationIndex !== undefined) {
      selectPlace(Number(button.dataset.locationIndex), true);
      return;
    }
    if (button.dataset.routeIndex !== undefined) {
      selectedRoute = Number(button.dataset.routeIndex);
      selectedPlace = -1;
      fitSquare();
      showDetails();
    }

    switch (button.dataset.mapAction) {
      case "fit": fitSquare(); break;
      case "copa": focusCopa(); break;
      case "in": changeZoom(zoom * 1.35); break;
      case "out": changeZoom(zoom / 1.35); break;
      case "north": {
        north = !north;
        button.setAttribute("aria-pressed", String(north));
        fitSquare();
        break;
      }
    }
    scheduleDraw();
  }, listener);

  section.addEventListener("change", (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const layer = event.target.dataset.mapLayer;
    if (layer === "roads" || layer === "landcover" || layer === "story") {
      layers[layer] = event.target.checked;
      if (layer === "story" && !layers.story && selectedPlace >= 0 && landmarks[selectedPlace].kind === "Fictional venue") {
        selectedPlace = 0;
        showDetails();
      }
      scheduleDraw();
    }
  }, listener);

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    changeZoom(zoom * Math.exp(-event.deltaY * 0.0015), [event.offsetX, event.offsetY]);
  }, { ...listener, passive: false });

  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, start: [event.offsetX, event.offsetY], center: [...center], moved: false };
    canvas.setPointerCapture(event.pointerId);
  }, listener);

  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const x = event.offsetX - drag.start[0], y = event.offsetY - drag.start[1];
    if (!drag.moved && Math.hypot(x, y) < 4) return;
    drag.moved = true;
    canvas.classList.add("dragging");
    const difference = worldDelta(x, y);
    center = [drag.center[0] - difference[0], drag.center[1] - difference[1]];
    scheduleDraw();
  }, listener);

  canvas.addEventListener("pointerup", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved) {
      let nearest = -1, best = 15;
      for (const [index, location] of landmarks.entries()) {
        if (location.kind === "Fictional venue" && (!layers.story || zoom <= 1.5) && index !== selectedPlace) continue;
        const [x, y] = screen(location.point);
        const distance = Math.hypot(x - event.offsetX, y - event.offsetY);
        if (distance < best) { nearest = index; best = distance; }
      }
      if (nearest >= 0) selectPlace(nearest, false);
    }
    drag = undefined;
    canvas.classList.remove("dragging");
  }, listener);

  canvas.addEventListener("lostpointercapture", () => {
    drag = undefined;
    canvas.classList.remove("dragging");
  }, listener);

  canvas.addEventListener("keydown", (event) => {
    const steps = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -70], ArrowDown: [0, 70] };
    if (Object.hasOwn(steps, event.key)) {
      const [x, y] = steps[event.key as keyof typeof steps];
      const difference = worldDelta(x, y);
      center = [center[0] + difference[0], center[1] + difference[1]];
    } else if (event.key === "+" || event.key === "=") changeZoom(zoom * 1.35);
    else if (event.key === "-") changeZoom(zoom / 1.35);
    else if (event.key === "0") fitSquare();
    else return;
    event.preventDefault();
    scheduleDraw();
  }, listener);

  const observer = new ResizeObserver(resize);
  observer.observe(view);
  showDetails();
  resize();

  if (context) {
    fetch(atlasDataUrl, listener).then((response) => {
      if (!response.ok) throw new Error(`Map data request failed with ${response.status}`);
      return response.json() as Promise<RioAtlasData>;
    }).then((atlas) => {
      if (controller.signal.aborted) return;
      data = atlas;
      view.dataset.rioMapReady = "true";
      status.hidden = true;
      showDetails();
      if (frame) cancelAnimationFrame(frame);
      draw();
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      status.textContent = "Map data could not load. Reload the atlas to try again.";
      console.error(error);
    });
  }

  return () => {
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    section.remove();
  };
}
