import {
  BoxGeometry, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh,
  MeshStandardMaterial, Object3D, SphereGeometry,
} from "three";
import type {GLTF} from "three/addons/loaders/GLTFLoader.js";
import {acquirePedestrianSource,createPedestrian} from "./pedestrian-model";
import type { DrivingSurface } from "./driving";
import type { getDistrict } from "./geography";

import {buildStreetWalks, walkPosition, type WalkPath} from "./pedestrian-routes";

type District = ReturnType<typeof getDistrict>;
type Anchor = { id: string; x: number; y: number; z: number };
type Route = { x: number; z: number; dx: number; dz: number; length: number; yaw: number; social: boolean; walk?: WalkPath };
type Shape = "round" | "box" | "shirt" | "head" | "limb" | "skirt";
type Part = { node: Object3D; owner: Group; color: number };
type Batch = { mesh: InstancedMesh; parts: Part[] };

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Elliptical cross-sections keep the nose, jaw, shoulders and waist distinct
// in silhouette. All actors share these surface meshes.
function rings(profile: number[][], sides = 12) {
  const points: number[] = [], indices: number[] = [];
  for (let row = 0; row < profile.length; row++) {
    const [y, rx, rz, bias = 0] = profile[row];
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2;
      points.push(Math.sin(angle) * rx, y, Math.cos(angle) * rz + bias);
      if (row > 0) {
        const a = (row - 1) * sides + i, b = (row - 1) * sides + (i + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function streetRoutes(district: District, surface: DrivingSurface): Route[] {
  return buildStreetWalks(district.roads, surface, district.spawn).map(walk => {
    const {x,z,yaw} = walkPosition(walk, 0);
    return {x,z,yaw,dx:Math.sin(yaw),dz:Math.cos(yaw),length:walk.length,social:false,walk};
  });
}

function plazaRoutes(district:District):Route[] {
  if(district.id!=="lapa")return [];
  // Pedestrian desire lines across the paved square run tangential to the arcades.
  const pairs=[[-49,-263,-75,-280],[-60,-245,-70,-237],[-71,-258,-62,-280],
    [-47,-280,-30,-293],[-77,-266,-82,-247],[-65,-230,-42,-229],[-60,-249,-46,-267]];
  return pairs.map(([x,z,ex,ez])=>{
    const length=Math.hypot(ex-x,ez-z),dx=(ex-x)/length,dz=(ez-z)/length;
    return {x,z,dx,dz,length,yaw:Math.atan2(dx,dz),social:false};
  });
}

function stairRoutes(anchors: Anchor[], surface: DrivingSurface): Route[] {
  const foot = anchors.find(anchor => anchor.id === "lapa.steps.foot");
  const top = anchors.find(anchor => anchor.id === "lapa.steps.overlook");
  if (!foot || !top) return [];
  const span = Math.hypot(top.x-foot.x, top.z-foot.z);
  const dx = (top.x-foot.x)/span, dz = (top.z-foot.z)/span;
  const routes: Route[] = [];
  // Keep the center clear while locals climb between adjacent landings.
  for (const [start, length, offset] of [[3.5,8,-1.45],[13,12,1.2],[28,8,-.95]]) {
    const x = foot.x + dx*start - dz*offset, z = foot.z + dz*start + dx*offset;
    let clear = true;
    for (let d=0; d<=length; d+=.5) {
      if (!surface.canMove(x+dx*d,z+dz*d,.23,false)) { clear=false; break; }
    }
    if (clear) routes.push({x,z,dx,dz,length,yaw:Math.atan2(dx,dz),social:false});
  }
  return routes;
}

function partyRoutes(anchors: Anchor[], surface: DrivingSurface) {
  const result: Route[] = [];
  for (const anchor of anchors) {
    if (!["marina.yacht.reception","marina.yacht.salon","estate.terrace","estate.reception"].includes(anchor.id)) continue;
    const random = seeded(hash(anchor.id));
    const target = anchor.id.startsWith("estate") ? 6 : 4;
    const people: Route[] = [];
    for (let attempt = 0; attempt < 70 && people.length < target; attempt++) {
      const angle = random() * Math.PI * 2, r = 1 + random() * 2.5;
      const x = anchor.x + r * Math.sin(angle), z = anchor.z + r * Math.cos(angle);
      if (!surface.canMove(x,z,.28,false) || Math.abs(surface.groundHeight(x,z) - anchor.y) > .35 ||
          people.some(other => Math.hypot(x-other.x,z-other.z) < .82)) continue;
      people.push({x,z,dx:0,dz:0,length:0,yaw:angle+Math.PI,social:true});
    }
    result.push(...people);
  }
  return result;
}

const tones = [0x845b42,0xb67855,0xd0a17a,0x9e6a50,0x674533,0xc49571];
const shirts = [0xe6cd89,0x627e7d,0xb95c51,0x809bc1,0x737348,0xb7a488,0xddddd2,0x454d61];
const evening = [0xad5341,0x293649,0xeee3cf,0x38685c,0x735466,0xceb376];
const trousers = [0x3e4b57,0x746b55,0x36363c,0x70797c,0x9c8068];
const hair = [0x2e2320,0x43342e,0x26242a,0x614734,0x8a7964];

export function createPopulation(district: District, surface: DrivingSurface, anchors: Anchor[]) {
  const group = new Group();
  group.name = "District residents";
  const rigs = new Group();
  const pieces = new Map<Shape, Part[]>();

  const routes = [...stairRoutes(anchors,surface), ...partyRoutes(anchors,surface), ...plazaRoutes(district), ...streetRoutes(district,surface)];
  const actors = routes.map((route, index) => {
    const random = seeded(hash(district.id + ":" + index));
    const choose = (colors: number[]) => colors[Math.floor(random() * colors.length)];
    const skin = choose(tones), hairColor = choose(hair), top = choose(route.social ? evening : shirts);
    const pants = choose(trousers), shoe = random() < .3 ? 0xbab0a0 : 0x38312c;
    const suit = route.social && random() < .55;
    const longHair = random() < .36;
    const root = new Group();
    root.scale.setScalar(.94 + .13 * random());
    rigs.add(root);
    function joint(parent: Object3D, x: number, y: number, z: number) {
      const node = new Object3D();
      node.position.set(x,y,z);
      parent.add(node);
      return node;
    }
    function part(parent: Object3D, shape: Shape, color: number, x: number,y: number,z: number,w: number,h: number,d: number) {
      const node = joint(parent,x,y,z);
      node.scale.set(w,h,d);
      if (!pieces.has(shape)) pieces.set(shape,[]);
      pieces.get(shape)!.push({node,owner:root,color});
      return node;
    }
    const trunk = joint(root,0,.93,0), skull = joint(trunk,0,.65,.005);
    const shoulder = .20 + random() * .047;
    part(trunk,"shirt",top,0,.015,0,shoulder*2,.54,.27);
    part(trunk,"box",pants,0,.014,.01,.31,.047,.226);
    part(trunk,"round",skin,0,.55,0,.133,.16,.14);
    part(skull,"head",skin,0,0,0,.205,.247,.20);
    part(skull,"round",hairColor,0,.108,-.014,.218,.122,.214);
    part(skull,"round",skin,0,.001,.103,.037,.047,.040);
    part(skull,"box",0x895d52,0,-.046,.092,.042,.006,.007);
    if (longHair) part(skull,"round",hairColor,0,.007,-.066,.234,.238,.125);
    if (!longHair && random() < .4) part(skull,"round",hairColor,.011,.142,-.01,.195,.084,.167);
    for (const side of [-1,1]) {
      part(skull,"round",skin,side*.105,.006,.006,.041,.06,.046);
      part(skull,"box",0x392822,side*.043,.04,.094,.023,.008,.007);
      part(skull,"box",hairColor,side*.044,.055,.092,.033,.007,.010);
      if (suit) {
        part(trunk,"box",0xe7d9c7,side*.043,.465,.129,.045,.091,.014).rotation.z = -side*.52;
      }
    }
    const skirt = longHair && random() < (route.social ? .60 : .20);
    if (skirt) part(trunk,"skirt",route.social ? top : pants,0,-.205,0,.39,.31,.28);
    const hips: Object3D[] = [], knees: Object3D[] = [], shoulders: Object3D[] = [], elbows: Object3D[] = [];
    for (const side of [-1,1]) {
      const hip = joint(root,side*.092,.91,0), knee = joint(hip,0,-.405,0);
      part(hip,"limb",skirt ? skin : pants,0,-.19,0,.173,.42,.198);
      part(knee,"limb",skirt ? skin : pants,0,-.205,0,.142,.422,.149);
      part(knee,"round",shoe,0,-.434,.041,.143,.114,.251);
      const upper = joint(trunk,side*(shoulder-.015),.469,.002), elbow = joint(upper,0,-.265,0);
      const sleeves = suit ? .255 : .146;
      part(upper,"limb",skin,0,-.132,0,.10,.271,.111);
      part(upper,"limb",top,0,-sleeves/2,0,.13,sleeves,.146);
      part(elbow,"limb",suit ? top : skin,0,-.103,0,.089,.221,.10);
      part(elbow,"round",skin,0,-.224,.015,.075,.107,.081);
      upper.rotation.z = side*.105;
      hips.push(hip); knees.push(knee); shoulders.push(upper); elbows.push(elbow);
    }
    const pace = .75 + random() * .62;
    const offset = random() * (route.length || 8);
    return {route,root,trunk,skull,hips,knees,shoulders,elbows,pace,offset,seed:random()*8,top,moving:false};
  });

  const geometries: Record<Shape, BufferGeometry> = {
    box:new BoxGeometry(), round:new SphereGeometry(.5,10,8),
    shirt:rings([[0,.39,.44],[.19,.40,.45],[.62,.47,.53],[.86,.50,.47],[.96,.34,.37],[1,.17,.15]]),
    head:rings([[-.49,.18,.23,.08],[-.39,.31,.39,.08],[-.16,.44,.48],[.14,.5,.50],[.37,.44,.46],[.51,.17,.16]]),
    limb:rings([[-.5,.29,.34],[-.4,.4,.41],[.06,.49,.49],[.32,.5,.5],[.49,.34,.36]],10),
    skirt:rings([[-.5,.55,.52],[-.42,.55,.53],[.31,.45,.49],[.5,.40,.43]]),
  };
  const fabric = new MeshStandardMaterial({roughness:.85,metalness:0});
  const batches: Batch[] = [];
  for (const [shape, parts] of pieces) {
    const mesh = new InstancedMesh(geometries[shape],fabric,parts.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    parts.forEach((part,i) => mesh.setColorAt(i,new Color(part.color)));
    group.add(mesh);
    batches.push({mesh,parts});
  }

  const detailed=new Map<Group,ReturnType<typeof createPedestrian>>();
  const streetUsers = actors.filter(actor => actor.route.walk).map(actor => actor.root.position);
  let source:GLTF|undefined,lease:ReturnType<typeof acquirePedestrianSource>|undefined;
  let clock=0,nextChoice=0,disposed=false;
  const color=new Color();
  function update(dt:number,viewerX=Infinity,viewerZ=Infinity) {
    clock += Math.max(0,Math.min(.15,dt));
    for (const actor of actors) {
      const { route,root,trunk,skull,hips,knees,shoulders,elbows,pace,offset,seed } = actor;
      const legTime = route.length / pace, cycle = 2 * (legTime + 1.7);
      const time = (clock + offset / pace) % cycle;
      const returning = time > legTime + 1.7;
      const leg = returning ? time - legTime - 1.7 : time;
      const moving = !route.social && leg < legTime;
      actor.moving=moving;
      const distance = route.social ? 0 : returning ? route.length - Math.min(route.length,leg*pace) : Math.min(route.length,leg*pace);
      const at = route.walk ? walkPosition(route.walk, distance) : {
        x:route.x+route.dx*distance, z:route.z+route.dz*distance, yaw:route.yaw,
      };
      const {x,z} = at;
      const yaw = at.yaw + (returning ? Math.PI : 0);
      const turning = moving || route.social ? 0 : Math.min(1,(leg-legTime)/1.7);
      root.rotation.y = route.social ? route.yaw : yaw + turning*Math.PI;
      root.position.set(x,surface.groundHeight(x,z),z);
      const gait = moving ? Math.sin((clock+seed)*pace*5.2) : 0;
      trunk.position.y = .93 + (moving ? Math.abs(gait)*.024 : Math.sin(clock*1.7+seed)*.005);
      trunk.rotation.y = gait*.06;
      skull.rotation.y = moving ? -.05*gait : .18*Math.sin(clock*.74+seed);
      for (let i=0;i<2;i++) {
        const phase = i === 0 ? gait : -gait;
        hips[i].rotation.x = -.37*phase;
        knees[i].rotation.x = moving ? .07 + Math.max(0,.46*phase) : .035;
        shoulders[i].rotation.x = phase*.29 - (route.social && i === 0 ? .24 : .035);
        elbows[i].rotation.x = -.13 - (moving ? Math.max(0,.12*phase) : route.social && i===0 ? .65+.22*Math.sin(clock*1.46+seed) : .04);
      }
    }
    let refreshColors=false;
    if(Number.isFinite(viewerX) && clock>=nextChoice){
      nextChoice=clock+.4;
      const near=actors.map(actor=>({actor,d:(actor.root.position.x-viewerX)**2+(actor.root.position.z-viewerZ)**2}))
        .filter(p=>p.d<45*45).sort((a,b)=>a.d-b.d).slice(0,5).map(p=>p.actor);
      const selected=new Set(near.map(a=>a.root));
      for(const [root,model] of detailed)if(!selected.has(root)){
        model.dispose();detailed.delete(root);refreshColors=true;
      }
      if(near.length && !lease){
        lease=acquirePedestrianSource();
        void lease.ready.then(asset=>{if(!disposed){source=asset;nextChoice=0;}})
          .catch(()=>{lease?.release();lease=undefined;nextChoice=clock+8;});
      }
      if(source)for(const actor of near)if(!detailed.has(actor.root)){
        const model=createPedestrian(source,{shirt:actor.top,scale:actor.root.scale.x,phase:actor.seed/8},
          actor.moving?"Walk_Relaxed":"Idle_Standing");
        detailed.set(actor.root,model);group.add(model.model);refreshColors=true;
      }
    }
    for(const actor of actors){
      const detail=detailed.get(actor.root);
      if(!detail)continue;
      detail.model.position.copy(actor.root.position);detail.model.rotation.y=actor.root.rotation.y;
      detail.play(actor.moving?"Walk_Relaxed":"Idle_Standing",actor.moving?actor.pace/1.25:1);
      detail.mixer.update(dt);
    }
    rigs.updateMatrixWorld(true);
    for (const {mesh,parts} of batches) {
      let visible=0;
      for(const part of parts){
        if(detailed.has(part.owner))continue;
        mesh.setMatrixAt(visible,part.node.matrixWorld);
        if(refreshColors)mesh.setColorAt(visible,color.setHex(part.color));
        visible++;
      }
      mesh.count=visible;mesh.instanceMatrix.needsUpdate=true;
      if(refreshColors && mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  update(0);
  return {group,update,streetUsers,dispose() {
    disposed=true;
    for(const model of detailed.values())model.dispose();
    detailed.clear();lease?.release();group.removeFromParent();
    batches.forEach(({mesh}) => mesh.dispose());
    Object.values(geometries).forEach(geometry => geometry.dispose());
    fabric.dispose();
  }};
}
