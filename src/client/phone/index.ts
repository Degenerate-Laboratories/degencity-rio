import type {startCampaign} from "../../campaign/play";
import {freshCampaign} from "../../campaign/save";
import type {Ending,Place,PhoneText} from "../../campaign/types";
import {region} from "../../world/regional";
import {raceStarts} from "../../world/circuits";
import type {ControllerState} from "../../world/controller";
import type {Weather} from "../light";
import {drawRegionMap} from "../map";
import {racePrize} from "../street-races";
import {reais} from "../money";
import {people,answer,noteContact,afterCreditsCall,archivedThread,type Person} from "./contacts";
import {addPhoneText,collectStory,metres,phoneSave,phoneTime} from "./inbox";
import {button,element,icon} from "./dom";
import {buildRota,refreshRota} from "./rota";
import {onLocaleChange} from "../locale";
import {localizeMarkup,setUiText,uiText} from "../ui-text";
import "./phone.css";
import {buildMaps,mapsCue,type MapsCue,type MapExtras} from "./maps";

export type Service={name:string;role:string;at?:Place;freeRoamOnly?:boolean;call():[pt:string,en:string]};
type Hooks={
  extras?():MapExtras|undefined;
  missions():ReturnType<typeof startCampaign>|undefined; isFreeRoam():boolean; player():ControllerState; services:Service[];
  cash():number; endings():Ending[]; save():void; notice(text:string):void;
  active(on:boolean):void; toggle():void; openMap():void; openCheats?():void;
  sound():boolean; toggleSound():void; weather():{hour:number;weather:Weather;auto:boolean};
  setWeather(value:Weather|"auto"):void; setHour(hour:number):void; caption(text:string,en?:string):number;
  isCaptionCurrent(text:string):boolean;
};
type Page="home"|"messages"|"thread"|"contacts"|"contact"|"rota"|"maps"|"races"|"weather"|"call";
type Contact={name:string;role:string;color:string;at?:Place;person?:Person;service?:Service};
const notes="Field notes",routeColor="#ff7290";
const weatherNames={clear:"Clear",cloudy:"Cloudy",rain:"Rain"};

export function createPhone(root:HTMLElement,h:Hooks){
  const glass=element("div","ph-glass"),status=element("div","ph-status"),time=element("time");
  status.append(time,element("span","ph-island"),element("span","ph-signal"),element("span","ph-battery"));
  const header=element("header","ph-header"),view=element("div","ph-view");
  const home=button("Home",()=>show("home"),"ph-home"),closeButton=button("Close phone",close,"ph-round ph-close","close",true);
  home.textContent="";home.setAttribute("aria-label","Home");status.append(closeButton);
  glass.append(status,header,view,home);root.append(glass);
  const hud=root.parentElement!,waypointHud=element("div","phone-waypoint");
  waypointHud.hidden=true;hud.querySelector(".nav")!.append(waypointHud);
  // The phone in Léo's pocket: it sits in the corner of the HUD whenever the real one is down. P or a click opens it.
  const dock=element("button","phone-dock"),dockScreen=element("span","pd-screen"),dockTime=element("time"),dockBadge=element("b"),dockKey=element("span","pd-key");
  dock.type="button";dockScreen.append(element("i"),dockTime,element("u"),dockBadge);dock.append(dockScreen,dockKey);
  dock.onclick=()=>h.toggle();dockBadge.hidden=dock.hidden=true;hud.append(dock);

  const free=freshCampaign(),state=()=>h.missions()?.ctx.state??free,book=()=>phoneSave(state());
  let open=false,page:Page="messages",who="Nando",threadBack:Page="messages",callTimer=0,captionTimer=0;
  let session:ReturnType<typeof state>|undefined,seen=new Set<string>(),lastOrder=0,lastClock="",lastDraw="";
  const drafts=new Map<string,string>();
  let route:ReturnType<typeof region.route>=[],routeAt:Place|undefined,routeOrigin:Place|undefined,routeTime=0;
  const at=()=>book().waypoint;
  const peopleNow=():Contact[]=>{
    const s=state();
    return [
      ...(!h.isFreeRoam()?people.filter(p=>p.known(s)).map(p=>({name:p.name,role:p.role,color:p.color,at:p.place(s),person:p})):[]),
      ...h.services.filter(service=>!service.freeRoamOnly||h.isFreeRoam()).map(service=>({name:service.name,role:service.role,color:"#9bb0bd",at:service.at,service})),
    ];
  };
  const contact=(name:string)=>peopleNow().find(p=>p.name===name);
  const history=(name:string)=>book().threads[name]??[];
  const unread=(name:string)=>history(name).filter(m=>m.kind!=="sent"&&!m.read).length;
  const incoming=()=>Object.keys(book().threads).reduce((count,name)=>count+unread(name),0);
  const store=()=>{if(state()!==free)h.save();};

  function drawWaypoint(){
    const waypoint=at(),from=h.player();
    waypointHud.hidden=!waypoint;
    if(!waypoint)return;
    const label=waypoint.name+" · "+metres(from,waypoint)+" m";
    setUiText(waypointHud,label);
  }
  function clear(arrived=false){
    const waypoint=at();
    if(!waypoint)return;
    delete book().waypoint;routeAt=undefined;route=[];
    drawWaypoint();store();
    if(arrived)h.notice("Arrived · "+waypoint.name);
    if(open&&(page==="rota"||page==="races"))refreshView();
  }
  function navigate(place:Place,name=place.name){
    if(h.missions()?.routeLocked()){h.notice("Stay with the current route.");return;}
    if(metres(h.player(),place)<=12){clear();h.notice("You’re already at "+name+".");return;}
    book().waypoint={x:place.x,z:place.z,name};
    drawWaypoint();store();h.notice("Waypoint · "+name);
    if(open&&page==="rota")refreshView();
    return true;
  }
  function pin(place:Place){
    const p=at();
    if(p&&p.x===place.x&&p.z===place.z)clear();else navigate(place);
  }
  function roadRoute(){
    const waypoint=at(),from=h.player(),now=performance.now();
    if(!waypoint)return [];
    if(waypoint!==routeAt||!routeOrigin||now-routeTime>2500&&metres(from,routeOrigin)>=25){
      route=region.route(from,waypoint);
      routeAt=waypoint;routeOrigin={x:from.x,z:from.z,name:""};routeTime=now;
    }
    return route;
  }

  function avatar(name:string,p?:Contact,big=false){
    const a=element("span","ph-avatar"+(big?" large":""));
    a.style.setProperty("--person",p?.color??"#bbb09f");
    if(name===notes)a.innerHTML=icon("notes");
    else a.textContent=name.split(/\s+/).slice(0,2).map(word=>word[0]).join("");
    a.setAttribute("aria-hidden","true");return a;
  }
  function badge(count:number){return element("span","ph-badge",String(count));}
  function readThread(){
    let changed=false;
    for(const message of history(who))if(message.kind!=="sent"&&!message.read){message.read=true;changed=true;}
    return changed;
  }
  function thread(name:string,back:Page="messages"){who=name;threadBack=back;show("thread");}
  function show(next:Page){
    page=next;root.dataset.page=page;
    if(page==="thread"&&readThread())store();
    draw(false);
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      view.animate([{transform:"translateX(9px)"},{transform:"translateX(0)"}],{duration:160,easing:"ease-out"});
  }
  function back(){
    if(page==="home")close();
    else if(page==="thread")show(threadBack);
    else if(page==="contact"||page==="call"){clearTimeout(callTimer);callTimer=0;show("contacts");}
    else show("home");
  }
  let tutorial:{line:string;clock:()=>number|undefined;start:number}|undefined;
  let cue:MapsCue|undefined,demoRoute:ReturnType<typeof region.route>|undefined;
  function explainMaps(line:string,clock:()=>number|undefined){
    tutorial={line,clock,start:performance.now()};
  }
  function endTutorial(){
    tutorial=cue=demoRoute=undefined;
    delete root.dataset.guide;
  }
  function updateTutorial(){
    if(!tutorial)return;
    if(!state().flags.copaTableOnly){endTutorial();return;}
    const {line,clock,start}=tutorial;
    const next=mapsCue(line,clock()??(performance.now()-start)/1000);
    if(!next||next===cue)return;
    cue=next;root.dataset.guide=next;
    page="maps";root.dataset.page=page;
    draw(false);
  }
  function close(){
    if(tutorial)endTutorial();
    if(!open)return;
    clearTimeout(callTimer);callTimer=0;
    open=false;root.classList.remove("up");root.inert=true;h.active(false);
  }
  function enter(start?:"maps"){
    if(tutorial)endTutorial();
    if(open){if(start)show(start);else close();return;}
    open=true;root.inert=false;root.classList.add("up");h.active(true);
    sync(false);show(start??"messages");
  }
  function launch(openNext:()=>void){close();openNext();}
  function callService(c:Pick<Service,"call"|"name">){
    who=c.name;show("call");
    callTimer=window.setTimeout(()=>{
      callTimer=0;
      const [pt,en]=c.call(),line=c.name+": "+pt;
      clearTimeout(captionTimer);
      const spoken=h.caption(line,en);
      captionTimer=window.setTimeout(()=>{
        if(h.isCaptionCurrent(line))h.caption("");
        if(open&&page==="call")show("contacts");
      },Math.max(3800,spoken+400));
      if(open&&page==="call")draw();
    },650);
  }
  function call(name:string,p?:Contact){
    if(p?.service){callService(p.service);return;}
    if(state().ending){callService({name,call:()=>afterCreditsCall(name)});return;}
    h.missions()?.callContact(name);
  }
  function canCall(name:string,p?:Contact){
    const mission=h.missions();
    return !!p?.service||!!mission&&!mission.inCall&&(name==="Nando"||name==="Dani");
  }
  function app(label:string,glyph:string,run:()=>void,count=0){
    const b=button(label,run,"ph-app"),iconTile=element("span","ph-app-icon "+glyph);
    iconTile.innerHTML=icon(glyph);if(count)iconTile.append(badge(count));
    b.prepend(iconTile);return b;
  }
  function homeScreen(){
    const layout=element("div","ph-wallpaper"),stamp=element("div","ph-wall-time",lastClock);
    layout.append(stamp,element("div","ph-wall-city","RIO DE JANEIRO"));
    const apps=element("div","ph-apps");
    apps.append(app("Messages","messages",()=>show("messages"),incoming()),app("Contacts","contacts",()=>show("contacts")));
    if(h.missions())apps.append(app("Rota","rota",()=>show("rota")));
    apps.append(app("Maps","map",()=>h.missions()?show("maps"):launch(h.openMap)));
    if(h.missions())apps.append(app("Races","races",()=>show("races")));
    if(h.isFreeRoam())apps.append(app("Weather","weather",()=>show("weather")));
    if(h.openCheats)apps.append(app("Enter cheat code","cheats",()=>launch(()=>h.openCheats?.())));
    apps.append(app(h.sound()?"Sound on":"Sound off",h.sound()?"sound":"mute",()=>{h.toggleSound();draw();}));
    layout.append(apps);
    if(h.isFreeRoam()&&at()){
      const route=element("div","ph-route-line");
      route.append(element("span","",at()!.name),button("Cancel waypoint",()=>{clear();draw();},"ph-soft"));
      layout.append(route);
    }
    view.append(layout);
  }
  function row(name:string,subtitle:string,run:()=>void,count=0,p?:Contact,localizeSubtitle=true){
    const b=button(name,run,"ph-row"),copy=element("span","ph-row-copy");
    copy.append(element("strong","",name),element("small","",subtitle,localizeSubtitle));
    b.replaceChildren(avatar(name,p),copy);
    if(count)b.append(badge(count));
    const chevron=element("span","ph-chevron");chevron.innerHTML=icon("forward");b.append(chevron);return b;
  }
  function messages(scroll:HTMLElement){
    const names=new Set(Object.keys(book().threads));
    if(h.missions())names.add("Nando");
    const sorted=[...names].sort((a,b)=>(history(b).at(-1)?.order??0)-(history(a).at(-1)?.order??0));
    for(const name of sorted){
      const last=history(name).at(-1);
      const sent=last?.kind==="sent";
      const detail=sent?uiText("You: ") + last.text:last?.title??last?.text??"Send Nando a message";
      scroll.append(row(name,detail,()=>thread(name),unread(name),contact(name),!sent));
    }
    if(!sorted.length){
      scroll.append(element("p","ph-empty","Start a conversation from Contacts."),button("Open Contacts",()=>show("contacts"),"ph-soft","contacts"));
    }
  }
  function bubble(m:PhoneText){
    const wrap=element("div","ph-bubble "+m.kind);
    const title=m.title||(m.kind==="voice"?"Voice message":undefined);
    if(title)wrap.append(element("small","",title));
    wrap.append(element("span","",m.text,m.kind!=="sent"));
    if(!state().ending&&m.kind==="missed"&&m.source&&state().notes?.[m.source]){
      const source=m.source;
      const recall=button("Return call",()=>{
        if(!h.missions()?.returnCall(source))h.notice("This call is no longer available.");
      },"ph-recall","call");
      recall.dataset.source=source;wrap.append(recall);
    }
    return wrap;
  }
  function updateTranscript(){
    const live=view.querySelector<HTMLElement>(".ph-transcript");
    if(!live)return;
    const lines=history(who),newest=lines.at(-1)?.order??0,pending=lines.some(m=>!!m.reply);
    const keys=lines.filter(m=>m.kind==="missed"&&m.source&&state().notes?.[m.source]).map(m=>m.order);
    const key=newest+":"+pending+":"+keys.join("|");
    if(live.dataset.draw===key)return;
    const follow=live.scrollHeight-live.clientHeight-live.scrollTop<65||!live.dataset.draw;
    live.dataset.draw=key;
    const focused=document.activeElement;
    const list=lines.map(bubble);
    if(pending)list.push(element("div","ph-typing",who+" is typing…"));
    const returnSource=focused instanceof HTMLElement&&live.contains(focused)?focused.dataset.source:undefined;
    live.replaceChildren(...list);
    if(returnSource)[...live.querySelectorAll<HTMLElement>("button")].find(b=>b.dataset.source===returnSource)?.focus();
    if(follow)live.scrollTop=live.scrollHeight;
  }
  function threadScreen(){
    const transcript=element("div","ph-transcript ph-scroll");
    transcript.setAttribute("role","log");transcript.setAttribute("aria-label","Conversation with "+who);view.append(transcript);
    const chips=element("div","ph-chips"),mission=h.missions(),objective=mission?.objective(),p=contact(who);
    if(who==="Nando"&&mission)chips.append(button("Open Maps",()=>show("maps"),"ph-chip","map"));
    if(who==="Tomé"||who==="Nando"){
      const action=mission?.phoneActions().find(a=>a.label==="Choose how to reach Tomé"||who==="Tomé"&&a.label.startsWith("Call Tomé ·"));
      if(action)chips.append(button(action.label,action.pick,"ph-chip","call"));
    }
    if(canCall(who,p))chips.append(button("Call",()=>call(who,p),"ph-chip","call"));
    if(objective&&who!==notes)chips.append(button("Where do I go?",()=>{
      const current=mission?.objective();if(!current)return;
      const line=current.label+(metres(h.player(),current.at)>12?" · "+current.at.name+".":".");
      send("Where do I go?",line);navigate(current.at);
    },"ph-chip","pin"));
    if(chips.childElementCount)view.append(chips);
    if(archivedThread(state(),who))view.append(element("p","ph-empty","This number is no longer in service."));
    else if(who!==notes){
      const form=element("form","ph-compose"),field=element("input");
      field.placeholder=uiText("Text message");field.setAttribute("aria-label",uiText("Text message"));field.dataset.focus="Text message";
      field.maxLength=500;field.autocomplete="off";field.value=drafts.get(who)??"";
      field.oninput=()=>drafts.set(who,field.value);
      const submit=button("Send",()=>{},"ph-send","send",true);submit.type="submit";submit.onclick=null;
      form.onsubmit=e=>{e.preventDefault();const text=field.value.trim();if(text){drafts.delete(who);field.value="";send(text);}};
      form.append(field,submit);view.append(form);
    }
    updateTranscript();
  }
  function send(text:string,reply?:string){
    const s=state(),p=contact(who),objective=h.missions()?.objective()?.label??"";
    const responses:Record<string,string>={
      "Beto’s Garage":"Call me if you need the car brought over.",
      "Dona Célia":"If you need me, ring when you’re somewhere quiet, querido.",
      "Táxi Mar Azul":"Where to, chefe? Call and pick a stop on the map.",
      "Disque-Bagunça":"This line takes calls.",
    };
    const response=reply??(p?.person?answer(p.person,s,text,objective):responses[who]??"I got your message.");
    addPhoneText(s,who,{text,kind:"sent",read:true,reply:{text:response,at:Date.now()+700}});
    store();updateTranscript();
    const transcript=view.querySelector(".ph-transcript");
    if(transcript)transcript.scrollTop=transcript.scrollHeight;
  }
  function contactCard(scroll:HTMLElement){
    const p=contact(who);
    if(!p)return;
    const hero=element("div","ph-contact-hero");
    hero.append(avatar(who,p,true),element("h3","",who),element("p","",p.role));
    const actions=element("div","ph-contact-actions");
    actions.append(button(archivedThread(state(),who)?"Messages":"Message",()=>thread(who,"contact"),"ph-soft","messages"));
    if(canCall(who,p))actions.append(button("Call",()=>call(who,p),"ph-soft","call"));
    if(p.at){
      const place=p.at;
      actions.append(button("Navigate",()=>navigate(place,p.name),"ph-primary","pin"));
    }
    const where=element("div","ph-location"),label=element("span");
    const place=element("div");
    label.innerHTML=icon("pin");
    if(p.at)place.append(element("b","","LAST KNOWN LOCATION"));
    place.append(uiText(p.at?.name??"Available by phone"));where.append(label,place);
    if(p.at)where.append(element("small","",metres(h.player(),p.at)+" m"));
    scroll.append(hero,actions,where);
  }
  function rota(scroll:HTMLElement){
    const mission=h.missions();
    if(!mission)return;
    const objective=mission.objective(),waypoint=at();
    buildRota(scroll,{state:state(),cash:h.cash(),from:h.player(),objective,waypoint,deadlineActive:mission.deadlineActive,endingTitle:state().ending?mission.status(h.cash()):undefined,
      clues:mission.evidenceLeads(),endings:h.endings(),actions:mission.phoneActions(),
      navigate,clear:()=>clear(),openMap:()=>show("maps"),track(id){mission.trackEvidence(id);draw();},
    });
  }
  function races(scroll:HTMLElement){
    const from=h.player(),s=state(),waypoint=at();
    scroll.append(element("p","ph-race-intro","Choose a race for directions. Your first win at each race pays the prize."));
    const starts=raceStarts.map(race=>({race,distance:metres(from,race)})).sort((a,b)=>a.distance-b.distance);
    for(const {race,distance} of starts){
      const selected=waypoint?.x===race.x&&waypoint.z===race.z;
      const row=button(race.name,()=>{
        if(selected){clear();return;}
        if(navigate(race))launch(h.openMap);
      },"ph-race");
      row.dataset.race=race.id;
      row.setAttribute("aria-pressed",String(selected));
      const prize=racePrize(race,s),action=element("span","ph-race-action");
      action.innerHTML=icon(selected?"close":"pin");
      action.append(uiText(selected?"Clear route":"Navigate"));
      row.replaceChildren(element("strong","",race.name),element("b","",prize?reais(prize):"Prize already paid"),
        element("small","",uiText("{0} m to start",distance)),action);
      scroll.append(row);
    }
    scroll.append(element("p","ph-race-intro","Arrive at the gantry in a vehicle, stop and press F."));
  }
  function weather(scroll:HTMLElement){
    const w=h.weather(),grid=element("div","ph-weather");
    scroll.append(element("h3","ph-section",weatherNames[w.weather]+(w.auto?" · Auto":"")));
    for(const [label,value] of [["Clear","clear"],["Cloudy","cloudy"],["Rain","rain"],["Auto","auto"]] as const){
      const b=button(label,()=>{h.setWeather(value);draw();},"ph-soft");
      b.setAttribute("aria-pressed",String(value==="auto"?w.auto:!w.auto&&w.weather===value));grid.append(b);
    }
    scroll.append(grid,element("h3","ph-section","Time of day"));
    const hours=element("div","ph-weather");
    for(const [label,hour] of [["Morning",8],["Afternoon",15],["Sunset",18],["Night",22]] as const)
      hours.append(button(label,()=>{h.setHour(hour);draw();},"ph-soft"));
    scroll.append(hours);
  }
  function draw(keep=true){
    const old=document.activeElement instanceof HTMLElement?document.activeElement.dataset.focus:undefined;
    const scrollTop=keep?view.querySelector(".ph-scroll")?.scrollTop??0:0;
    header.replaceChildren();view.replaceChildren();
    header.hidden=page==="home";
    if(page!=="home"){
      header.append(button("Back",back,"ph-round","back",true));
      const titles:Record<Exclude<Page,"home">,string>={messages:"Messages",contacts:"Contacts",rota:"Rota",maps:"Maps",races:"Races",thread:who,contact:"Contact",weather:"Weather",call:"Call"};
      const title=element("h2","",titles[page]);header.append(title);
      if(page==="messages"&&h.missions())header.append(button("Maps",()=>show("maps"),"ph-open-maps","map"));
      if(page==="maps"&&h.missions())header.append(button("Rota",()=>show("rota"),"ph-round","rota",true));
      if((page==="messages"||page==="rota")&&h.missions())header.append(button("Races",()=>show("races"),"ph-round ph-races","races",true));
      if(page==="races")header.append(button("Open full map",()=>launch(h.openMap),"ph-round","map",true));
      if(page==="messages"||page==="contacts"){
        header.append(button(page==="messages"?"Contacts":"Messages",()=>show(page==="messages"?"contacts":"messages"),"ph-round",page==="messages"?"contacts":"messages",true));
      }
      if(page==="thread"&&contact(who)){
        const b=button("Contact details",()=>show("contact"),"ph-round",undefined,true);
        b.append(avatar(who,contact(who)));header.append(b);
      }
    }
    if(page==="home")homeScreen();
    else if(page==="thread")threadScreen();
    else{
      const scroll=element("div","ph-scroll ph-content");
      view.append(scroll);
      if(page==="messages")messages(scroll);
      if(page==="contacts")for(const p of peopleNow())scroll.append(row(p.name,p.role,()=>{who=p.name;show("contact");},0,p));
      if(page==="contact")contactCard(scroll);
      if(page==="rota")rota(scroll);
      if(page==="races")races(scroll);
      if(page==="maps"){
        const mission=h.missions();
        if(mission)demoRoute=buildMaps(scroll,mission,h.player(),()=>{lastDraw="";sync(false);},{expand:()=>launch(h.openMap),close,cue},cue?undefined:h.extras?.(),pin);
      }
      if(page==="weather")weather(scroll);
      if(page==="call"){
        const hero=element("div","ph-contact-hero");
        hero.append(avatar(who,contact(who),true),element("h3","",who),element("p","",callTimer?"Calling…":"Connected"));scroll.append(hero);
      }
      scroll.scrollTop=scrollTop;
    }
    localizeMarkup(root);
    if(cue)return; // Nando is demonstrating. Keep control of the scene and the skip key.
    const target=keep&&old?[...root.querySelectorAll<HTMLElement>("[data-focus]")].find(b=>b.dataset.focus===old):undefined;
    (target??view.querySelector<HTMLElement>("[data-path][aria-pressed=true]:enabled")??view.querySelector<HTMLElement>("[data-path]:enabled")??view.querySelector<HTMLElement>("button:enabled,input")??header.querySelector<HTMLElement>("button")??home).focus({preventScroll:true});
  }
  function sync(notify=true){
    const s=state(),newSession=session!==s,save=book(),names=new Set(peopleNow().filter(p=>p.person).map(p=>p.name));
    if(newSession){session=s;seen=names;drafts.clear();lastOrder=0;}
    let changed=collectStory(s,noteContact);
    const wall=Date.now();
    for(const [name,lines] of Object.entries(save.threads))for(const m of [...lines]){
      if(m.reply&&m.reply.at<=wall){
        addPhoneText(s,name,{text:m.reply.text,kind:"text"});
        delete m.reply;changed=true;
      }
    }
    const visible=!hud.hidden&&!hud.hasAttribute("data-cinematic");
    if(notify&&!newSession&&visible){
      for(const name of names)if(!seen.has(name))h.notice("New contact · "+name);
      const texts=Object.entries(save.threads).flatMap(([name,lines])=>lines.filter(m=>m.order>lastOrder&&["text","voice"].includes(m.kind)).map(m=>({name,m})));
      const newest=texts.sort((a,b)=>b.m.order-a.m.order)[0];
      if(newest)h.notice((newest.m.kind==="voice"?"Voice message · ":"New text · ")+newest.name);
    }
    if(newSession||notify&&visible){seen=names;lastOrder=save.order;}
    if(open&&page==="thread")changed=readThread()||changed;
    if(changed)store();
    const w=h.weather(),clock=phoneTime(w.hour);
    if(clock!==lastClock){
      lastClock=clock;time.textContent=dockTime.textContent=clock;
      const wallTime=view.querySelector(".ph-wall-time");if(wallTime)wallTime.textContent=clock;
    }
    dock.hidden=!h.missions()&&!h.isFreeRoam();   // not in the prologue's scenes
    const ringing=!!h.missions()?.menuLabel().startsWith("Answer "),waiting=incoming(),label=ringing?"answer":"phone";
    if(dock.dataset.label!==label){dock.dataset.label=label;dock.classList.toggle("ring",ringing);dockKey.innerHTML="Press <kbd>P</kbd> · "+(ringing?"Answer":"Open phone");dock.setAttribute("aria-label",ringing?"Answer the phone (P)":"Open the phone (P)");}
    if(dockBadge.textContent!==String(waiting||"")){dockBadge.textContent=String(waiting||"");dockBadge.hidden=!waiting;}
    const waypoint=at();
    if(waypoint&&metres(h.player(),waypoint)<=12)clear(true);
    else drawWaypoint();
    if(tutorial)updateTutorial();
    if(open)refreshView();
  }
  function refreshView(){
    if(page==="thread"){updateTranscript();return;}
    const mission=h.missions(),s=state(),objective=page==="rota"||page==="maps"?mission?.objective():undefined;
    const key=JSON.stringify([page,who,[...seen],book().order,incoming(),
      page==="maps"?[s.track,s.opening,s.flags.copaBreakfast,s.flags.corujasPinned,s.steps.trackedClue,
        mission?.leadChoices().map(c=>c.track),objective?.label,Math.round(objective?.at.x??0),Math.round(objective?.at.z??0)]:null,
      page==="rota"?[h.cash(),mission?.deadlineActive,objective?.at.x,objective?.at.z,objective?.label,s.track,s.clues,s.steps.trackedClue,s.decisions]:
      page==="races"?raceStarts.map(race=>racePrize(race,s)):null,at()]);
    if(lastDraw!==key){lastDraw=key;draw();}
    if(page==="rota")refreshRota(view,s.minutes,h.player(),objective?.at);
  }

  function key(event:KeyboardEvent){
    const editing=document.activeElement instanceof HTMLInputElement;
    if(event.isComposing)return;
    if(event.code==="Escape"){event.preventDefault();close();return;}
    if(event.altKey||event.metaKey||event.ctrlKey)return;
    if(event.code==="KeyM"&&!editing){
      event.preventDefault();if(!event.repeat)launch(h.openMap);return;
    }
    if(event.code==="KeyP"&&!editing){
      event.preventDefault();if(event.repeat)return;
      const mission=h.missions();if(mission?.menuLabel().startsWith("Answer "))mission.phone();else close();
      return;
    }
    if(event.code==="Backspace"&&!editing){event.preventDefault();if(!event.repeat)back();return;}
    if(event.code==="Enter"){
      event.preventDefault();if(event.repeat)return;
      const focused=document.activeElement;
      if(editing)(focused as HTMLInputElement).form?.requestSubmit();
      else if(focused instanceof HTMLElement)focused.click();
      return;
    }
    const arrows=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"];
    if(event.code!=="Tab"&&(!arrows.includes(event.code)||editing))return;
    event.preventDefault();
    const targets=[...root.querySelectorAll<HTMLElement>("button:enabled,input,summary")].filter(el=>el.getClientRects().length);
    const focus=targets.indexOf(document.activeElement as HTMLElement);
    const sign=event.shiftKey||["ArrowUp","ArrowLeft"].includes(event.code)?-1:1;
    const stride=page==="home"&&["ArrowUp","ArrowDown"].includes(event.code)?3:1;
    targets[(focus+sign*stride+targets.length)%targets.length]?.focus();
  }
  onLocaleChange(()=>{home.setAttribute("aria-label",uiText("Home"));if(open)draw();});
  return {pin,clear,explainMaps,get demoRoute(){return demoRoute;},get open(){return open;},get inCall(){return open&&page==="call";},get waypoint(){return at();},routeColor,roadRoute,enter,close,sync,key};
}
