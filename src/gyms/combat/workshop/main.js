// Demo bootstrap — mirrors ../wumpus-torture-simulator/src/main.js (MIT ©
// 2026 winchxyz): load the body, createGame, register tools, run the loop,
// expose window.TS for console poking. `?check` runs the self-check instead.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { initBloodPanel } from './blood-panel.js';
import { createGame } from './game.js';
import { HANDS } from './tools/hands.js';
import { BLUNT } from './tools/blunt.js';
import { SHARP } from './tools/sharp.js';
import { NASTY } from './tools/nasty.js';
import { EXPLOSIVE } from './tools/explosive.js';
import { CLEAN } from './tools/clean.js';
import { BOW } from './tools/bow.js';
import { createExtraTools } from './tools/extra-tools.js';
import { init as initGore } from './gore.js';

import daviUrl from '../assets/models/davi.glb?url';
import liaUrl from '../assets/models/lia.glb?url';
import licenseUrl from './LICENSE-wumpus.txt?url';
import { addWorkshopMetrics } from './metrics';
import { firearmTools } from './firearms';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const roster = { davi: { name: 'Davi Vale', url: daviUrl }, lia: { name: 'Lia Nascimento', url: liaUrl } };
const requested = new URLSearchParams(location.search).get('actor');
const selected = Object.hasOwn(roster, requested) ? requested : 'lia';
const selector = document.getElementById('player-model');
for (const [id, actor] of Object.entries(roster)) selector.add(new Option(actor.name, id));
selector.value = selected;
document.getElementById('player-field').hidden = false;
selector.onchange = () => {
  const url = new URL(location.href);
  url.searchParams.set('actor', selector.value);
  location.assign(url);
};
const status = document.getElementById('loading');
document.getElementById('notice-license').href = licenseUrl;

async function loadPlayer() {
  const body = await loader.loadAsync(roster[selected].url);
  body.scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    // The garment and body are a single authored shell. It cuts as one surface.
    mesh.userData.chamberSkin = true;
    mesh.userData.chamberHead = true;
    mesh.userData.chamberCoverage = false;
  });
  const player = { baseId: selected, sourceScale: 1, roles: body.parser.json.extras.humanoid };
  return { body, player, donors: [body.scene] };
}

function showLoadError(error) {
  status.hidden = false;
  status.textContent = 'Could not open ' + selected + '. ' + error.message;
  console.error(status.textContent);
  throw error;
}
const [, actor] = await Promise.all([RAPIER.init(), loadPlayer()]).catch(showLoadError);
const {body, donors, player} = actor;
let game;
try { game = createGame(document.getElementById('c'), donors, player); }
catch (error) { showLoadError(error); }
game.registerTools([HANDS, BLUNT, SHARP, NASTY, EXPLOSIVE, CLEAN, BOW]);
game.events.on('reset', () => BOW.clear());
game.gore = initGore(game);
initBloodPanel(game);
game.registerTools([...createExtraTools(game), ...firearmTools()]);
await game.renderer.compileAsync(game.scene, game.camera);
document.getElementById('loading').hidden = true;

const palette = document.getElementById('palette');
const families = [
  { id: 'hands', group: 'Hands', label: 'Hands' },
  { id: 'blunt', group: 'Blunt', label: 'Impact' },
  { id: 'sharp', group: 'Sharp', label: 'Blades' },
  { id: 'nasty', group: 'Nasty', label: 'Acid & rigs', selected: 'acid' },
  { id: 'explosive', group: 'Boom', label: 'Explosives' },
  { id: 'clean', label: 'Mop' },
  { id: 'bow', label: 'Bow' },
  { id: 'sidearm', group: 'Firearms', label: 'Firearms' },
];
const rigModes = new Map([['grater','Cheese grater'], ['grinder','Meat grinder'], ['spin','Spin cycle']]);
const variants = document.getElementById('variant');
function equip(id) {
  if (rigModes.has(id)) {
    game.onUp({});
    NASTY.rig = id;
    id = 'nasty';
  }
  game.setTool(id);
}
for (const [i, family] of families.entries()) {
  family.options = family.id === 'nasty' ? [...rigModes] : [[family.id, game.tools.find(t => t.id === family.id).name]];
  if (family.group) for (const tool of game.tools.filter(t => t.group === family.group && t.id !== family.id)) {
    family.options.push([tool.id, tool.name]);
  }
  const b = document.createElement('button');
  b.textContent = family.label;
  b.dataset.id = family.id;
  b.title = family.label + ' (' + (i + 1) + ')';
  b.onclick = () => equip(family.selected ?? family.options[0][0]);
  palette.appendChild(b);
}
game.events.on('family', id => palette.querySelector('[data-id="' + id + '"]')?.click());
variants.onchange = () => equip(variants.value);
const hint = document.getElementById('tool-hint');
const hints = {
  hands:'Drag a torn skin edge to open it. Press an exposed organ or lift a loose one. Drag empty space to orbit.',
  blunt:'Swing across the skin. Repeated heavy contact can tear a bruised patch.',
  sharp:'Draw once for a shallow slit. Work back across the same cut to deepen it.',
  grater:'Rub back and forth on the same patch to expose the layers.',
  grinder:'Hold the running grinder against the body.',
  spin:'Hold the drum against the character to apply repeated impacts.',
  explosive:'Place a charge and let its fragments travel through the room.',
  clean:'Drag along the floor to smear pooled blood and push spilled organs.',
  bow:'Click to fire an arrow. Press F for a volley.',
};
const goreToggle = document.getElementById('gore-toggle');
const pressure = document.getElementById('pressure');
const reserve = document.getElementById('reserve');
const outlets = document.getElementById('outlets');
const lastHit = document.getElementById('last-hit');
function showTool() {
  const tool = game.tool;
  const id = tool?.id === 'nasty' ? tool.rig : tool?.id;
  const family = families.find(f => f.options.some(([key]) => key === id));
  if (!family) return;
  family.selected = id;
  variants.replaceChildren(...family.options.map(([key,name]) => new Option(name,key)));
  variants.value = id;
  variants.hidden = family.options.length < 2;
  hint.textContent = (!game.settings.gore ? 'Injuries are off. ' : '') + (tool.hint ?? hints[id] ?? '');
  for (const b of palette.children) {
    const active = b.dataset.id === family.id;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }
}
game.events.on('tool', showTool);
game.setTool('hands');
function showCirculation() {
  const c = game.gore.circulation;
  const head = c.pressure('torso', 'supply');
  pressure.max = Math.max(1, game.settings.blood.pressure);
  pressure.value = head;
  pressure.setAttribute('aria-valuetext', head.toFixed(2) + ' times baseline');
  pressure.title = 'Current pressure ' + head.toFixed(2) + '×';
  reserve.textContent = Math.round(c.reserve * 100) + '% blood';
  const count = game.gore.ruptureCount;
  outlets.textContent = count ? '· ' + count + (count === 1 ? ' open vessel' : ' open vessels') : '';
  const melee = game.ragdoll.melee.last;
  if (melee?.state === 'blocked' && (game.tool?.id===melee.tool || game.tool?.rig===melee.tool)) {
    lastHit.textContent = 'Stopped by coverage';
    return;
  }
  const hit = game.gore.lastHit;
  const names = hit?.names.filter(n => !n.includes('/')).join(', ');
  lastHit.textContent = hit ? [hit.kind, hit.layers.join(' → '), names].filter(Boolean).join(' · ') : '';
}
function showSettings({ gore }) {
  goreToggle.textContent = gore ? 'Injuries on' : 'Injuries off';
  goreToggle.setAttribute('aria-pressed', String(gore));
  showTool();
  showCirculation();
}
goreToggle.onclick = () => game.changeSetting('gore', !game.settings.gore);
game.events.on('settings', showSettings);
game.events.on('reset', showCirculation);
showSettings(game.settings);
document.getElementById('reset').onclick = () => game.reset();
const sound = game.audio;
const mute = document.getElementById('mute');
const voices = document.getElementById('voices');
for (const name of sound.names) voices.add(new Option(name[0].toUpperCase() + name.slice(1), name));
const listen = document.getElementById('listen');
function showSound() {
  mute.setAttribute('aria-pressed', String(sound.muted));
  mute.textContent = sound.muted ? 'Unmute' : 'Mute';
  listen.disabled = sound.muted;
}
mute.onclick = async () => {
  await sound.unlock();
  sound.setMuted(!sound.muted);
  showSound();
  if (!sound.muted) sound.play('pop', { gain: .48 });
};
listen.onclick = async () => {
  await sound.unlock();
  sound.play(voices.value, { gain: .65, minGap: 0 });
};
showSound();
window.TS = game;
addWorkshopMetrics(game, showCirculation);


