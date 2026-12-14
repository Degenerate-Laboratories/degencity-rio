// The squad and the residents share the compound's half-metre walking surface.
export type Spot={x:number;z:number};
type Point=Spot&{y:number};
type Blocked=(x:number,z:number,r:number,y?:number)=>boolean;
const cell=.5,step=.5,body=.3;
const gap=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z);

export function walkGrid(origin:Spot,w:number,h:number,ground:(x:number,z:number)=>number,blocked:Blocked){
  const n=w*h,open=new Uint8Array(n),cover=new Uint8Array(n),level=new Float64Array(n),part=new Int32Array(n);
  const spot=(i:number)=>({x:origin.x+i%w*cell,z:origin.z+Math.floor(i/w)*cell});
  const edge=(a:number,b:number)=>!!open[a]&&!!open[b]&&Math.abs(level[a]-level[b])<=step;
  function* neighbours(i:number){
    if(i%w>0&&edge(i,i-1))yield i-1;
    if(i%w<w-1&&edge(i,i+1))yield i+1;
    if(i>=w&&edge(i,i-w))yield i-w;
    if(i<n-w&&edge(i,i+w))yield i+w;
  }
  function* build(){
    for(let i=0;i<n;i++){
      const {x,z}=spot(i);
      if(!blocked(x,z,body)){open[i]=1;level[i]=ground(x,z);}
      yield;
    }
    const queue=new Int32Array(n);
    for(let i=0;i<n;i++){
      if(open[i]){
        cover[i]=+((i%w>0&&!open[i-1])||(i%w<w-1&&!open[i+1])||(i>=w&&!open[i-w])||(i<n-w&&!open[i+w]));
        if(!part[i]){
          part[i]=i+1;queue[0]=i;
          for(let head=0,tail=1;head<tail;head++){
            for(const j of neighbours(queue[head]))if(!part[j]){part[j]=part[i];queue[tail++]=j;}
            yield;
          }
        }
      }
      yield;
    }
  }
  function* around(at:Spot,radius:number){
    const cx=Math.round((at.x-origin.x)/cell),cz=Math.round((at.z-origin.z)/cell);
    for(let r=0;r<=Math.ceil(radius/cell);r++){
      for(let z=Math.max(0,cz-r);z<=Math.min(h-1,cz+r);z++){
        const lo=Math.max(0,cx-r),hi=Math.min(w-1,cx+r);
        const stride=z===cz-r||z===cz+r?1:Math.max(1,hi-lo);
        for(let x=lo;x<=hi;x+=stride){
          if(x!==cx-r&&x!==cx+r&&z!==cz-r&&z!==cz+r)continue;
          const i=x+z*w;if(open[i])yield {i,r:r*cell};
        }
      }
    }
  }
  function nearest(at:Spot,accept:(i:number)=>boolean=()=>true,radius=3){
    let best=-1,d=Infinity;
    for(const {i,r} of around(at,radius)){
      if(r>d+cell)break;
      const dist=gap(at,spot(i));
      if(dist<d&&accept(i)){best=i;d=dist;}
    }
    return best;
  }
  function clear(a:Spot,b:Spot){
    const d=gap(a,b),samples=Math.ceil(d/.25);
    let y=ground(a.x,a.z);
    for(let j=1;j<=samples;j++){
      const x=a.x+(b.x-a.x)*j/samples,z=a.z+(b.z-a.z)*j/samples,next=ground(x,z);
      if(blocked(x,z,body)||Math.abs(next-y)>step)return false;
      y=next;
    }
    return true;
  }
  const costs=new Float64Array(n),prev=new Int32Array(n),seen=new Uint32Array(n);
  let query=0;
  function path(from:Spot,a:number,b:number):Spot[]|undefined{
    if(a<0||b<0||part[a]!==part[b]||!part[a])return;
    const goal=spot(b),heap:{i:number;f:number;g:number}[]=[];
    query++;
    function push(i:number,g:number){
      const p=spot(i),node={i,g,f:g+(Math.abs(p.x-goal.x)+Math.abs(p.z-goal.z))/cell};
      let j=heap.length;heap.push(node);
      while(j>0){const p=(j-1)>>1;if(heap[p].f<=node.f)break;heap[j]=heap[p];j=p;}
      heap[j]=node;
    }
    push(a,0);seen[a]=query;costs[a]=0;
    while(heap.length){
      const {i,g}=heap[0],last=heap.pop()!;
      if(heap.length){
        let j=0,k=1;
        while(k<heap.length){
          if(k+1<heap.length&&heap[k+1].f<heap[k].f)k++;
          if(heap[k].f>=last.f)break;
          heap[j]=heap[k];j=k;k=j*2+1;
        }
        heap[j]=last;
      }
      if(i===b)break;
      if(costs[i]!==g)continue;
      for(const j of neighbours(i)){
        if(seen[j]===query&&costs[j]<=g+1)continue;
        seen[j]=query;costs[j]=g+1;prev[j]=i;push(j,g+1);
      }
    }
    if(seen[b]!==query)return;
    const raw=[goal];
    for(let i=b;i!==a;){i=prev[i];raw.push(spot(i));}
    raw.reverse();
    const route:Spot[]=[];
    for(let i=0,at=from;i<raw.length;){
      let j=i;
      while(j+1<raw.length&&gap(at,raw[j+1])<=8&&clear(at,raw[j+1]))j++;
      route.push(raw[j]);at=raw[j++];i=j;
    }
    return route;
  }
  return {build,spot,around,nearest,path,cover,part};
}

export function crewNav(origin:Spot,ground:(x:number,z:number)=>number,blocked:Blocked){
  let grid:ReturnType<typeof walkGrid>|undefined,pending:ReturnType<typeof walkGrid>,build:Generator|undefined;
  let gates=-1,budget=0,version=0,probes=0;
  const claims=new Map<object,Spot>();
  const sight=new Map<number,boolean>();
  let observed:Point|undefined;
  let sightRays=0,sightSamples=0,pathQueries=0;
  function tick(key:number){
    if(gates!==key){
      gates=key;pending=walkGrid({x:origin.x-48,z:origin.z-38},201,171,ground,blocked);build=pending.build();
    }
    if(build){
      const until=performance.now()+3;
      for(let i=0;i<2400;i++){
        if(build.next().done){grid=pending;build=undefined;version++;observed=undefined;break;}
        if(i%32===31&&performance.now()>until)break;
      }
    }
    // Movement and live visibility checks run independently of route planning.
    // Never run an entire squad's searches on the frame a gate changes.
    budget=2;probes=32;
  }
  function sees(a:Point,b:Point){
    sightRays++;
    const r=gap(a,b),n=Math.ceil(r/.35);
    for(let i=1;i<n;i++){
      sightSamples++;
      const f=i/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f,y=a.y+(b.y-a.y)*f,h=ground(x,z);
      if(y<h||y<h+3.3&&blocked(x,z,.04,y))return false;
    }
    return true;
  }
  function hidden(eye:Point,p:Spot & {y?:number}){
    const y=p.y??ground(p.x,p.z);
    return ![.25,.95,1.65].some(h=>sees(eye,{...p,y:y+h}));
  }
  function route(from:Spot,pick:(g:NonNullable<typeof grid>,a:number)=>number){
    if(!grid||budget<=0)return null;
    budget--;pathQueries++;
    const a=grid.nearest(from);
    return a<0?undefined:grid.path(from,a,pick(grid,a));
  }
  function free(who:object,p:Spot){
    for(const [other,q] of claims)if(other!==who&&gap(p,q)<1.5)return false;
    return true;
  }
  function hunt(who:object,at:Spot,to:Point,range:number,home:Spot|undefined,avoid?:Spot){
    if(!grid||!budget||!probes)return null;
    // Guards reuse their target vectors. Snapshot the sampled point, otherwise
    // moving the target also moves the cache key and reuses obsolete sight lines.
    if(!observed||gap(observed,to)>.5||Math.abs(observed.y-to.y)>.35){observed={...to};sight.clear();}
    const path=route(at,(g,a)=>{
      let best=-1,score=Infinity,visited=0;
      const allowed=(i:number)=>g.part[i]===g.part[a];
      for(const {i,r} of g.around(at,24)){
        // The old search could cast thousands of long rays from adjacent cells.
        // If the local search finds no view, walk toward the target on the grid.
        if(r>score+2||++visited>256||!probes)break;
        if(!allowed(i))continue;
        const p=g.spot(i),d=gap(p,at)-(g.cover[i]?1.5:0);
        if(d>=score||gap(p,to)>range||gap(p,to)<2||home&&gap(p,home)>14||avoid&&gap(p,avoid)<1.5||!free(who,p))continue;
        let clear=sight.get(i);
        if(clear===undefined){probes--;clear=sees({...p,y:ground(p.x,p.z)+1.37},to);sight.set(i,clear);}
        if(clear){best=i;score=d;}
      }
      if(best>=0)return best;
      return g.nearest(to,i=>allowed(i)&&(!home||gap(g.spot(i),home)<14)&&(!avoid||gap(g.spot(i),avoid)>1.5)&&free(who,g.spot(i)),105);
    });
    const end=path?.at(-1);
    if(end)claims.set(who,end);
    else if(path!==null)claims.delete(who);
    return path;
  }
  function advance(at:Point,path:Spot[],dt:number,speed:number){
    while(path.length&&gap(at,path[0])<.12)path.shift();
    if(!path.length)return false;
    const to=path[0],d=gap(at,to),travel=Math.min(d,dt*speed);
    const x=at.x+(to.x-at.x)*travel/d,z=at.z+(to.z-at.z)*travel/d,y=ground(x,z);
    if(blocked(x,z,body)||Math.abs(y-at.y)>step)return false;
    Object.assign(at,{x,y,z});
    return true;
  }
  return {tick,sees,hidden,hunt,route,advance,free,claim:(who:object,p:Spot)=>claims.set(who,{x:p.x,z:p.z}),forget:(who:object)=>claims.delete(who),
    get stats(){return {sightRays,sightSamples,pathQueries};},get version(){return version;},get grid(){return grid;}};
}
export type CrewNav=ReturnType<typeof crewNav>;
