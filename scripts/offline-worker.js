/* Vite supplies the two inventories for this edition of the static game. */
const scope = self.registration.scope;
const prefix = "degencity-rio/" + scope + "/";
const cacheName = prefix + revision;
const entryKey = new URL("index.html",scope).href;
const completeKey = new URL(".offline-complete",scope).href;
const address = file => new URL(file,scope).href;
const deferred = deferredFiles.map(address);
const inventory = new Set([...coreFiles.map(address),...deferred]);
const copies = new Map();

function copy(cache,url) {
  let job = copies.get(url);
  if (job) return job;
  job = (async () => {
    if (await cache.match(url)) return;
    if (url === entryKey) {
      // Directory-index hosts may redirect index.html.
      const page = await fetch(scope,{cache:"reload",redirect:"error"});
      if (!page.ok) throw new Error("Could not cache the game entry: "+page.status);
      await cache.put(entryKey,page);
    } else {
      await cache.add(new Request(url,{cache:"no-cache"}));
    }
  })().finally(() => copies.delete(url));
  copies.set(url,job);
  return job;
}

self.addEventListener("install",event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const queue = coreFiles.map(address);
    const worker = async () => {
      while (queue.length) await copy(cache,queue.shift());
    };
    const results = await Promise.allSettled([worker(),worker()]);
    if (results.some(result => result.status === "rejected")) {
      await caches.delete(cacheName);
      throw new Error("Could not cache the game core");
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

self.addEventListener("message",event => {
  const port = event.ports[0], message = event.data;
  if (!port || message?.type !== "rio-offline") return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    if (await cache.match(completeKey)) {
      port.postMessage({revision,complete:true});
      return;
    }
    const cursor = message.revision === revision && Number.isInteger(message.cursor) && message.cursor >= 0
      ? Math.min(message.cursor,deferred.length) : 0;
    if (!message.download) {
      port.postMessage({revision,cursor});
      return;
    }
    const next = Math.min(cursor+6,deferred.length);
    try {
      // Two transfers at a time, with the page granting the next batch when idle.
      for (let i=cursor;i<next;i+=2) await Promise.all(deferred.slice(i,Math.min(i+2,next)).map(url=>copy(cache,url)));
      if (next===deferred.length) await cache.put(completeKey,new Response("ready"));
      port.postMessage({revision,cursor:next,complete:next===deferred.length});
    } catch {
      port.postMessage({revision,cursor,retry:true});
    }
  })());
});

async function byteRange(response,range) {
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
}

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
    const cache = await caches.open(cacheName);
    const range = request.headers.get("range");
    const response = await cache.match(key);
    if (response) return range ? byteRange(response,range) : response;
    const live = await fetch(request);
    if (!range && live.status === 200) event.waitUntil(cache.put(key,live.clone()).catch(()=>{}));
    return live;
  })());
});
