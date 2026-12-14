/** Static street tiles. Every vertex uses the same metre grid on both sides of a tile edge. */
export interface StreetTile {
  ix: number;
  iz: number;
  /** Vertex positions in units of 1/scale metre from the tile origin. Whole numbers on disk; split edges add halves. */
  xy: Uint16Array | Float32Array;
  asphalt: Indices;
  walks: Indices;
  curbs: Indices;
  white: Indices;
  yellow: Indices;
}
export type Indices = Uint16Array | Uint32Array;

/** Split every edge longer than the limit, so the deck follows graded ground between the vertices of its outline.
 * Both sides of a shared edge, and of a tile border, split at the same point. */
function refine(tile:StreetTile,limit:number):StreetTile {
  const xy=Array.from(tile.xy);
  let lists=[tile.asphalt,tile.walks,tile.white,tile.yellow].map(l=>Array.from(l)),curbs=Array.from(tile.curbs);
  for(let pass=0;pass<6;pass++) {
    const mids=new Map<number,number>();
    const mid=(a:number,b:number)=>{
      if((xy[2*a]-xy[2*b])**2+(xy[2*a+1]-xy[2*b+1])**2<=limit*limit)return -1;
      const key=a<b?a*2097152+b:b*2097152+a;
      let m=mids.get(key);
      if(m===undefined){m=xy.length/2;xy.push((xy[2*a]+xy[2*b])/2,(xy[2*a+1]+xy[2*b+1])/2);mids.set(key,m);}
      return m;
    };
    lists=lists.map(list=>{
      const out:number[]=[];
      for(let i=0;i<list.length;i+=3) {
        let [a,b,c]=[list[i],list[i+1],list[i+2]],ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
        const split=+(ab>=0)+ +(bc>=0)+ +(ca>=0);
        // Turn the triangle so its cut edges come first.
        if(split===1 && ab<0)[a,b,c,ab,bc,ca]=bc>=0?[b,c,a,bc,ca,ab]:[c,a,b,ca,ab,bc];
        if(split===2 && ca>=0)[a,b,c,ab,bc,ca]=ab>=0?[c,a,b,ca,ab,bc]:[b,c,a,bc,ca,ab];
        if(!split)out.push(a,b,c);
        else if(split===1)out.push(a,ab,c,ab,b,c);
        else if(split===2)out.push(ab,b,bc,a,ab,bc,a,bc,c);
        else out.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
      }
      return out;
    });
    const edges:number[]=[];
    for(let i=0;i<curbs.length;i+=2){const m=mids.get(curbs[i]<curbs[i+1]?curbs[i]*2097152+curbs[i+1]:curbs[i+1]*2097152+curbs[i]);
      if(m===undefined)edges.push(curbs[i],curbs[i+1]);else edges.push(curbs[i],m,m,curbs[i+1]);}
    curbs=edges;
    if(!mids.size)break;
  }
  const [asphalt,walks,white,yellow]=lists.map(l=>Uint32Array.from(l));
  return {ix:tile.ix,iz:tile.iz,xy:Float32Array.from(xy),asphalt,walks,white,yellow,curbs:Uint32Array.from(curbs)};
}
export const roadLevel = .082;
export const walkLevel = .225;

export function isSurfaceStreet(road: {kind:string; bridge?:boolean; tunnel?:boolean; layer?:number}) {
  return !road.bridge && !road.tunnel && !road.layer &&
    /^(living_street|service|unclassified|residential|tertiary|secondary|primary|trunk|motorway)(_link)?$/.test(road.kind);
}

/** RST2 (compile-streets.py pack_tile): per tile a 32-byte header (ix, iz, vertex count, five index counts, body
 * bytes), then varints: zigzag x deltas, zigzag z deltas, and each index list as rows (triangles, curb edges in
 * pairs) whose first index is a delta from the previous row's and the rest offsets from it. */
export function readStreetPlan(buffer:ArrayBuffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  if (view.getUint32(0) !== 0x52535432) throw new Error("Unrecognized Rio street deck");
  const cell = view.getUint16(4,true), scale = view.getUint16(6,true), count = view.getUint32(8,true);
  if (!cell || !scale || !count) throw new Error("Empty Rio street deck");
  let cursor = 12;
  const varint = () => {let v=0,shift=0,b;do{b=bytes[cursor++];v|=(b&127)<<shift;shift+=7;}while(b&128);return v;};
  const tiles = new Map<string,StreetTile>();
  for (let i=0;i<count;i++) {
    const ix = view.getInt16(cursor,true), iz = view.getInt16(cursor+2,true);
    const sizes = Array.from({length:6},(_,j)=>view.getUint32(cursor+4+j*4,true)), end = cursor+32+view.getUint32(cursor+28,true);
    cursor += 32;
    const xy = new Uint16Array(sizes[0]*2);
    for (let axis=0;axis<2;axis++) for (let k=0,v=0;k<sizes[0];k++) {const z=varint();v+=(z>>>1)^-(z&1);xy[2*k+axis]=v;}
    const [asphalt,walks,curbs,white,yellow] = sizes.slice(1).map((length,layer) => {
      const ids = new Uint16Array(length), w = layer===2?2:3;
      for (let k=0,first=0;k<length;k+=w) {first+=varint();ids[k]=first;for(let j=1;j<w;j++)ids[k+j]=first+varint();}
      return ids;
    });
    if (cursor!==end) throw new Error("Invalid Rio street deck tile "+ix+"_"+iz);
    tiles.set(ix+"_"+iz,refine({ix,iz,xy,asphalt,walks,curbs,white,yellow},5*scale));
  }
  if (cursor!==buffer.byteLength || tiles.size!==count) throw new Error("Invalid Rio street deck directory");
  return {cell,scale,tiles};
}

/** Mouth side 1 is covered by the hill. Side 2 has its own tunnel sidewalks. */
export function hiddenStreetFace(sides:Uint8Array,ids:ArrayLike<number>,i:number,walk:boolean) {
  const a=sides[ids[i]],b=sides[ids[i+1]],c=sides[ids[i+2]];
  return walk ? Boolean(a||b||c) : a===1||b===1||c===1;
}

export function streetTileSurface(tile:StreetTile,scale:number,cell:number,ground:(x:number,z:number)=>number,mouth:(x:number,z:number)=>number) {
  const h=new Float32Array(tile.xy.length/2),side=new Uint8Array(h.length);
  for(let i=0;i<h.length;i++) {
    const x=tile.ix*cell+tile.xy[i*2]/scale,z=tile.iz*cell+tile.xy[i*2+1]/scale;
    h[i]=ground(x,z);side[i]=mouth(x,z);
  }
  return {h,side,surface:new StreetHeights(tile,scale,cell,h,side)};
}

/** The controller and paint sample the very triangles the renderer draws, including their slope. */
export class StreetHeights {
  private cells = new Map<number,number[]>();
  private stride:number;
  private x0:number;
  private z0:number;
  constructor(private tile:StreetTile,private scale:number,cell:number,private elevations:Float32Array,sides?:Uint8Array) {
    this.x0=tile.ix*cell; this.z0=tile.iz*cell;
    this.stride=Math.ceil(cell/16)+1;
    const {xy,asphalt,walks}=tile;
    for (const indices of [asphalt,walks]) {
      for (let i=0;i<indices.length;i+=3) {
        if(sides && hiddenStreetFace(sides,indices,i,indices===walks))continue;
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
