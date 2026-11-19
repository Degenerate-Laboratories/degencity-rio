/** Static street tiles. Every vertex uses the same metre grid on both sides of a tile edge. */
export interface StreetTile {
  ix: number;
  iz: number;
  xy: Uint16Array;
  asphalt: Uint16Array;
  walks: Uint16Array;
  curbs: Uint16Array;
  white: Uint16Array;
  yellow: Uint16Array;
}
export const roadLevel = .082;
export const walkLevel = .225;

export function isSurfaceStreet(road: {kind:string; bridge?:boolean; tunnel?:boolean; layer?:number}) {
  return !road.bridge && !road.tunnel && !road.layer &&
    /^(living_street|service|unclassified|residential|tertiary|secondary|primary|trunk|motorway)(_link)?$/.test(road.kind);
}

export function readStreetPlan(buffer:ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x52535431) throw new Error("Unrecognized Rio street deck");
  const cell = view.getUint16(4,true), scale = view.getUint16(6,true), count = view.getUint32(8,true);
  if (!cell || !scale || !count) throw new Error("Empty Rio street deck");
  let cursor = 12;
  function shorts(length:number) {
    const slice = new Uint16Array(buffer,cursor,length);
    cursor += length*2;
    return slice;
  }
  const tiles = new Map<string,StreetTile>();
  for (let i=0;i<count;i++) {
    const ix = view.getInt16(cursor,true), iz = view.getInt16(cursor+2,true);
    const sizes = Array.from({length:6},(_,j)=>view.getUint32(cursor+4+j*4,true));
    cursor += 28;
    const tile = {ix,iz,xy:shorts(sizes[0]*2),asphalt:shorts(sizes[1]),walks:shorts(sizes[2]),
      curbs:shorts(sizes[3]),white:shorts(sizes[4]),yellow:shorts(sizes[5])};
    tiles.set(ix+"_"+iz,tile);
  }
  if (cursor!==buffer.byteLength || tiles.size!==count) throw new Error("Invalid Rio street deck directory");
  return {cell,scale,tiles};
}

/** The controller and paint sample the very triangles the renderer draws, including their slope. */
export class StreetHeights {
  private cells = new Map<number,number[]>();
  private stride:number;
  private x0:number;
  private z0:number;
  constructor(private tile:StreetTile,private scale:number,cell:number,private elevations:Float32Array) {
    this.x0=tile.ix*cell; this.z0=tile.iz*cell;
    this.stride=Math.ceil(cell/16)+1;
    const {xy,asphalt,walks}=tile;
    for (const indices of [asphalt,walks]) {
      for (let i=0;i<indices.length;i+=3) {
        const a=2*indices[i],b=2*indices[i+1],c=2*indices[i+2];
        const u=Math.floor(Math.min(xy[a],xy[b],xy[c])/(16*scale)),v=Math.floor(Math.min(xy[a+1],xy[b+1],xy[c+1])/(16*scale));
        const r=Math.floor(Math.max(xy[a],xy[b],xy[c])/(16*scale)),s=Math.floor(Math.max(xy[a+1],xy[b+1],xy[c+1])/(16*scale));
        for(let z=v;z<=s;z++) for(let x=u;x<=r;x++) {
          const key=z*this.stride+x;
          let list=this.cells.get(key);
          if (!list) this.cells.set(key,list=[]);
          list.push(indices===asphalt?i:~i);
        }
      }
    }
  }
  at(x:number,z:number,layer?:"road"|"walk") {
    const px=x-this.x0,pz=z-this.z0;
    const list=this.cells.get(Math.floor(px/16)+Math.floor(pz/16)*this.stride);
    if(!list)return undefined;
    const xx=px*this.scale, zz=pz*this.scale, {xy,asphalt,walks}=this.tile;
    for(const encoded of list) {
      if((layer==="road" && encoded<0) || (layer==="walk" && encoded>=0))continue;
      const ids=encoded<0?walks:asphalt,i=encoded<0?~encoded:encoded;
      const a=ids[i],b=ids[i+1],c=ids[i+2], ax=xy[2*a],az=xy[2*a+1];
      const bx=xy[2*b]-ax,bz=xy[2*b+1]-az,cx=xy[2*c]-ax,cz=xy[2*c+1]-az;
      const det=bx*cz-bz*cx;
      const u=((xx-ax)*cz-(zz-az)*cx)/det, v=(bx*(zz-az)-bz*(xx-ax))/det;
      if(u>=-.00001 && v>=-.00001 && u+v<=1.00001) {
        const h=this.elevations;
        return h[a]+u*(h[b]-h[a])+v*(h[c]-h[a])+(encoded<0?walkLevel:roadLevel);
      }
    }
    return undefined;
  }
}
