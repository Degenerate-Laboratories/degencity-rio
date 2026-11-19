/* Built with an exact inventory of this static game, including chapter media. */
const scope = self.registration.scope;
const prefix = "degencity-rio/" + scope + "/";
const cacheName = prefix + revision;
const entryKey = new URL("index.html",scope).href;
const inventory = new Set(files.map(file => new URL(file,scope).href));
self.addEventListener("install",event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const queue = [...inventory];
    const copy = async () => {
      while (queue.length) {
        const url = queue.pop();
        if (url === entryKey) {
          // Directory-index hosts redirect index.html. Offline navigation needs a response fetched directly.
          const page = await fetch(scope,{cache:"reload",redirect:"error"});
          if (!page.ok) throw new Error("Could not cache the game entry: "+page.status);
          await cache.put(entryKey,page);
        } else {
          await cache.add(new Request(url,{cache:"reload"}));
        }
      }
    };
    try {
      await Promise.all([copy(),copy(),copy(),copy()]);
    } catch(error) {
      await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",event => event.waitUntil((async () => {
  // A running tab can still request a lazy asset from the preceding edition.
  const previous=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==cacheName);
  await Promise.all(previous.slice(0,-1).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch",event => {
  const {request} = event;
  if (request.method !== "GET") return;
  const target = new URL(request.url);
  target.search = "";
  let key = target.href;
  if (key === scope) key = entryKey;
  if (!inventory.has(key)) {
    if (key.startsWith(new URL("assets/",scope).href)) event.respondWith((async()=>{
      for(const name of (await caches.keys()).filter(n=>n.startsWith(prefix)&&n!==cacheName)){
        const cached=await (await caches.open(name)).match(key);
        if(cached)return cached;
      }
      return fetch(request);
    })());
    return;
  }
  event.respondWith((async () => {
    if (request.mode === "navigate") {
      try { const live = await fetch(request); if (live.ok) return live; } catch { /* Installed edition serves offline. */ }
    }
    const response = await (await caches.open(cacheName)).match(key);
    if (!response) return fetch(request);
    const range = request.headers.get("range");
    if (!range) return response;
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return response;
    const bytes = await response.blob();
    const start = match[1] ? Number(match[1]) : Math.max(0,bytes.size-Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]),bytes.size-1) : bytes.size-1;
    if (start>end || start>=bytes.size) return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+bytes.size}});
    return new Response(bytes.slice(start,end+1),{status:206,headers:{
      "Content-Type":bytes.type, "Accept-Ranges":"bytes",
      "Content-Length":String(end-start+1), "Content-Range":"bytes "+start+"-"+end+"/"+bytes.size,
    }});
  })());
});
