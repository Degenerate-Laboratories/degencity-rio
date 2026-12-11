import {raidEntryClear,raidEye,raidPacing,revealRaidCast} from "./raid-combat";
import {CastPerson,civilianId} from "../client/cast-person";
import {mark} from "./coruja-set";
import type {GuardPost} from "./coruja-crew";
import type {CrewNav,Spot} from "./crew-nav";
import type {CampaignContext,Point3} from "./types";

const marks=[
  [40,-1],[41,-3],[40,2],[38.5,3.5],[42,6],[37,-7],
  [-32,35],[-27,36],[-31,39],
  [-18.2,-11,"bikini-ipanema"],[-4,-17,"bikini-barra"],[-13,-23.1,"bikini-leme"],
  [-11,-26],[-3,-24],[11,-11],[12,11],
  [37.6,6.42,"crew-boteco",.95],[40.7,4.05,"crew-motoboy",-2.75],[39.55,5.72,"crew-flanelinha",2.8],
] as const;
const gap=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z);
type Resident={id:number;p:CastPerson;home:Spot;path?:Spot[];sheltered:boolean;retry:number;bolt:number};

export function compoundResidents(ctx:CampaignContext,nav:CrewNav,posts:GuardPost[]){
  const s=ctx.state,flags=s.flags;
  const gang=s.track==="gang",limit=gang?9:marks.length;
  const people:Resident[]=[];
  const starting=s.rivalPeople;
  let clock=0,snapshotAt=0,gridVersion=0,nextArrival=0;
  function build(){
    const g=nav.grid,id=people.length;
    if(!g||id>=limit)return false;
    const [x,z,skin,yaw]=marks[id],home=mark(x,z,"Resident"),before=starting?.[id],at=before??home;
    const free=(q:Spot)=>!posts.some(p=>gap(p,q)<4)&&!people.some(r=>gap(r.p.root.position,q)<.85);
    const i=g.nearest(at,j=>!!before||free(g.spot(j)),10);
    if(i<0)return false;
    const p=new CastPerson(gang?civilianId(79+id*17,"local"):skin??civilianId(79+id*17),"resident",ctx.scene,id*3.17+7),pos=before&&!ctx.streetBlocked?.(before.x,before.z,.3)?before:g.spot(i);
    p.root.position.set(pos.x,ctx.ground(pos.x,pos.z),pos.z);
    p.root.rotation.y=before?.yaw??yaw??id*.87;
    p.health=before?.health??100;p.raidDetail=true;p.preload=true;p.root.visible=false;
    const sheltered=before?.sheltered??gang;
    p.pose=p.health<=0?"ko":sheltered?"cower":"idle";
    people.push({id,p,home:pos,sheltered,retry:0,bolt:clock+3+id%5*.7});
    return true;
  }
  function snapshot(){
    s.rivalPeople=[
      ...people.map(({p,sheltered})=>({x:p.root.position.x,z:p.root.position.z,yaw:p.root.rotation.y,health:p.health,sheltered})),
      ...(starting?.slice(people.length,limit)??[]),
    ];
  }
  function update(dt:number,active:boolean,enemies:readonly Spot[],allowBuild:boolean){
    clock+=dt;
    if(allowBuild)build();
    const eye=raidEye(ctx);
    for(const r of people){
      const p=r.p,at=p.root.position;
      if(flags.poolScene){p.root.visible=false;continue;}
      if(!p.root.visible){
        if(!p.actor||clock<nextArrival||!raidEntryClear(ctx,eye,at,()=>nav.hidden(eye,{...at,y:at.y+.65})))continue;
        revealRaidCast(p,eye);nextArrival=clock+raidPacing.arrivalGap;
      }
      if(!p.health){p.pose="ko";continue;}
      if(!active)continue;
      const threat=enemies.reduce<Spot|undefined>((best,g)=>!best||gap(g,at)<gap(best,at)?g:best,undefined);
      if(!r.sheltered&&gridVersion!==nav.version)r.path=undefined;
      const bolt=r.sheltered&&threat&&gap(at,threat)<7&&clock>=r.bolt;
      if((!r.sheltered||bolt)&&!r.path?.length&&clock>=r.retry){
        const next=nav.route(at,(g,a)=>{
          const eye=threat&&{...threat,y:ctx.ground(threat.x,threat.z)+1.35};
          let best=-1,score=Infinity;
          for(const {i,r:dist} of g.around(at,10)){
            if(dist>score+.5)break;
            if(g.part[i]!==g.part[a]||!g.cover[i]||dist<(bolt?2:1))continue;
            const q=g.spot(i),cost=gap(at,q)+(eye&&!nav.hidden(eye,q)?5:0);
            if(cost>=score||people.some(other=>other!==r&&gap(other.path?.at(-1)??other.p.root.position,q)<1))continue;
            best=i;score=cost;
          }
          return best;
        });
        if(next!==null){
          r.path=next;r.retry=clock+.6+r.id%3*.15;
          if(next?.length){r.sheltered=false;r.bolt=clock+5+r.id%5;}
        }
      }
      if(r.path?.length){
        const x=at.x,z=at.z;
        if(nav.advance(at,r.path,dt,3.45)){
          if(p.pose!=="sprint")ctx.shout?.(at,"run");
          p.root.rotation.y=Math.atan2(at.x-x,at.z-z);p.pose="sprint";p.gesture=undefined;continue;
        }
        if(!r.path.length)r.sheltered=true;
        else r.path=undefined;
      }
      if(p.pose!=="cower")ctx.shout?.(at,"cower");
      p.pose="cower";p.gesture=undefined;
    }
    gridVersion=nav.version;
    if(clock>=snapshotAt){snapshot();snapshotAt=clock+2;}
  }
  function hit(p:CastPerson,at:Point3,killed:boolean){
    if(!people.some(r=>r.p===p))return false;
    flags.rivalAlarm=true;
    if(!killed)ctx.shout?.(at,"hit");
    snapshot();ctx.save();return true;
  }
  return {people,update,hit,snapshot,get ready(){return people.length===limit;},
    dispose(){for(const r of people)r.p.dispose();people.length=0;}};
}
