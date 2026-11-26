import '../combat.css';
import { CombatMetrics, metricsMarkup } from '../metrics';

import { weaponChoices } from '../weapons';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const reportWeapons = new Set(weaponChoices.map(([id]) => id));

export function addWorkshopMetrics(game, showCirculation) {
  document.body.insertAdjacentHTML('beforeend', metricsMarkup);
  const panel = document.getElementById('performance');
  panel.style.top = '158px';
  panel.style.maxHeight = 'calc(100% - 255px)';
  const play = document.getElementById('workshop-play');
  const entry = document.getElementById('workshop-entry');
  const renderer = game.renderer, canvas = renderer.domElement, gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let query, mode = 'auto', quality = 'balanced';
  const adapter = {
    backend: { trackTimestamp: !!timer },
    hasFeature: () => !!timer,
    getPixelRatio: () => renderer.getPixelRatio(),
    get info() {
      return { render: { drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles } };
    },
    async resolveTimestampsAsync() {
      const pending = query;
      query = undefined;
      if (!pending || !timer) return;
      try {
        for (let i = 0; i < 30; i++) {
          if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return;
          if (gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6;
          await pause(16);
        }
      } finally { gl.deleteQuery(pending); }
    },
  };
  const buildFile = new URL(import.meta.url).pathname.split('/').at(-1);
  const build = /^index-[\w-]+\.js$/.test(buildFile ?? '') ? buildFile : 'development';
  const metrics = new CombatMetrics(adapter, canvas, panel, 'WebGL 2', build, () => ({
    stage: 'workshop', view: 'shoulder', opponent: 'passive', speed: 1, reducedMotion: false,
    quality, weapon: reportWeapons.has(game.tool?.id) ? game.tool.id
      : game.tool?.id === 'sharp' || game.tool?.id === 'throwing-knife' ? 'knife' : null,
    enemies: 1, blood: game.settings.gore, bloodPressure: game.settings.blood.pressure,
    blasts: game.blastCount,
  }));
  // The original room remains idle behind the opening notice when the page loads.
  let started = false, last = performance.now(), nextReadout = 0, fxMs = 0, effects = { particles: 0, stains: 0 };
  const updateGore = game.gore.update.bind(game.gore);
  game.gore.update = dt => {
    const start = performance.now();
    updateGore(dt);
    fxMs = performance.now() - start;
  };
  const graphics = document.getElementById('perf-quality');
  function setQuality(next) {
    mode = next;
    quality = next === 'auto' ? 'balanced' : next;
    const high = quality === 'standard', low = quality === 'low';
    renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : low ? .75 : 1,
      Math.sqrt((low ? 1_000_000 : 1_500_000) / (innerWidth * innerHeight))));
    game.resize();
    metrics.clear();
  }
  setQuality(mode);
  graphics.onchange = () => setQuality(graphics.value);
  addEventListener('resize', () => setQuality(mode));
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  game.events.on('reset', () => { game.blastCount = 0; metrics.clear(); });
  game.events.on('tool', () => metrics.clear());

  play.disabled = false;
  play.textContent = 'Play';
  play.onclick = () => {
    started = true;
    last = performance.now();
    entry.hidden = true;
    metrics.start(document.getElementById('auto-reports').checked);
  };

  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    const frameMs = Math.max(0, now - last);
    last = now;
    if (!started || document.hidden) return;
    const start = performance.now();
    const dt = Math.min(frameMs, 100) / 1000;
    game.update(dt);
    if (now >= nextReadout) {
      showCirculation();
      const gore = game.gore.stats();
      effects = { particles: gore.drops + gore.puffs + gore.spurts, stains: gore.decals + gore.bloodStains };
      nextReadout = now + 500;
    }
    metrics.beforeRender(now);
    const render = performance.now();
    if (timer && adapter.backend.trackTimestamp) {
      query = gl.createQuery();
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    }
    try { renderer.render(game.scene, game.camera); }
    finally { if (query) gl.endQuery(timer.TIME_ELAPSED_EXT); }
    const end = performance.now();
    metrics.record({
      at: now, frame: frameMs, cpu: end - start, sim: game.stepCpu,
      render: end - render, steps: game.stepCount, lost: Math.max(0, frameMs - 100) + game.stepLoss,
      effects: fxMs, ...effects,
    });
  });
}
