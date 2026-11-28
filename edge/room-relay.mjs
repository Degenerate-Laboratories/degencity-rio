// Public play rooms: a relay with no accounts, names or storage. Each player gets a random id for the session;
// whatever one sends (its position and car, a shot, its sky) goes to the others in the room as is, stamped with that id. A room
// exists only while someone is in it.
export const roomCap = 16;
const kinds = new Set(["s", "shot", "w"]);

/** A room name from a URL path tail: lowercase letters, digits and dashes, or the public room. */
export function roomName(tail) {
  const name = decodeURIComponent(tail || "").toLowerCase();
  return /^[a-z0-9-]{1,24}$/.test(name) ? name : "rio";
}

/** The message to pass on for raw client text, or nothing for anything malformed or too large. */
export function relayed(id, text) {
  if (typeof text !== "string" || text.length > 400) return;
  let message;
  try { message = JSON.parse(text); } catch { return; }
  if (!message || typeof message !== "object" || !kinds.has(message.t)) return;
  return JSON.stringify({ ...message, id });
}

export const newId = () => crypto.randomUUID().slice(0, 8);

/** Cloudflare Durable Object: one per room name, hibernating between messages. */
export class Room {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket only", { status: 426 });
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= roomCap) return new Response("Room full", { status: 503 });
    const [client, server] = Object.values(new WebSocketPair()), id = newId();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id });
    server.send(JSON.stringify({ t: "hi", id, peers: sockets.length }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, text) {
    const out = relayed(ws.deserializeAttachment()?.id, text);
    if (out) for (const other of this.ctx.getWebSockets()) if (other !== ws) try { other.send(out); } catch {}
  }
  webSocketClose(ws) { this.bye(ws); }
  webSocketError(ws) { this.bye(ws); }
  bye(ws) {
    const id = ws.deserializeAttachment()?.id, out = JSON.stringify({ t: "bye", id });
    for (const other of this.ctx.getWebSockets()) if (other !== ws) try { other.send(out); } catch {}
  }
}
