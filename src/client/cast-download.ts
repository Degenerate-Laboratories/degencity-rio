/** Abort after 12 visible seconds without response bytes. A steady download can take longer. */
export async function downloadCast(url:string|URL, parent?:AbortSignal) {
  const watchdog=new AbortController();
  const signal=parent?AbortSignal.any([parent,watchdog.signal]):watchdog.signal;
  let last=performance.now(), idle=0;
  const timer=setInterval(()=>{
    const now=performance.now();
    if(!document.hidden)idle+=now-last;
    last=now;
    if(idle>=12_000)watchdog.abort(new DOMException("Character download stalled: "+url,"TimeoutError"));
  },500);
  const visibility=()=>{last=performance.now();};
  document.addEventListener("visibilitychange",visibility);
  try{
    const response=await fetch(url,{signal});
    if(!response.ok||!response.body)throw Error(`Character download failed (${response.status}): ${url}`);
    const stream=response.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
      transform(chunk,controller){idle=0;last=performance.now();controller.enqueue(chunk);},
    }));
    return await new Response(stream).arrayBuffer();
  }finally{
    clearInterval(timer);
    document.removeEventListener("visibilitychange",visibility);
  }
}
