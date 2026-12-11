type Connection=EventTarget&{saveData?:boolean;effectiveType?:string};
type Reply={revision:string;cursor?:number;complete?:boolean;retry?:boolean};

export function registerOfflineCache(status:(message:string)=>void){
  if(!import.meta.env.PROD||!("serviceWorker" in navigator))return;
  const service=navigator.serviceWorker,connection=(navigator as Navigator&{connection?:Connection}).connection;
  let worker:ServiceWorker|undefined,played=false,complete=false,scheduled=false,busy=false,cursor=0,revision:string|undefined;
  const canDownload=()=>navigator.onLine&&!connection?.saveData&&!["slow-2g","2g","3g"].includes(connection?.effectiveType??"");
  function schedule(delay=0){
    if(!worker||!played||complete||scheduled||busy||!canDownload())return;
    scheduled=true;
    const idle=()=>{
      if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:2000});
      else setTimeout(run,500);
    };
    if(delay)setTimeout(idle,delay);
    else idle();
  }
  function run(){
    scheduled=false;
    if(canDownload())request(true);
  }
  function request(download:boolean){
    if(!worker||busy||complete)return;
    const target=worker;
    busy=true;
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>finish(undefined),20_000);
    function finish(reply:Reply|undefined){
      clearTimeout(timeout);channel.port1.close();busy=false;
      if(reply&&worker===target){
        revision=reply.revision;cursor=reply.cursor??0;complete=!!reply.complete;
        if(complete){status("This world is available offline on this device.");return;}
      }
      schedule(!reply||reply.retry?2500:0);
    }
    channel.port1.onmessage=event=>finish(event.data as Reply);
    try{target.postMessage({type:"rio-offline",revision,cursor,download},[channel.port2]);}
    catch{finish(undefined);}
  }
  function activate(next:ServiceWorker){
    if(worker===next)return;
    worker=next;complete=false;revision=undefined;cursor=0;
    request(false);schedule();
  }
  service.addEventListener("controllerchange",()=>{
    if(service.controller)activate(service.controller);
  });
  window.addEventListener("online",()=>schedule());
  connection?.addEventListener("change",()=>schedule());
  void service.register(new URL("./sw.js",document.baseURI).href,{updateViaCache:"none"})
    .then(()=>service.ready)
    .then(registration=>{if(registration.active)activate(registration.active);})
    .catch(()=>status("Local browser caching is unavailable."));
  return ()=>{played=true;schedule();};
}
