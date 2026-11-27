// The public play rooms of edge/room-relay.mjs, served by the Vite dev and review servers, so two local windows
// play together just as two on degencity.ai do.
import { WebSocketServer } from "ws";
import { newId, relayed, roomCap, roomName } from "../edge/room-relay.mjs";

export function devRooms() {
  const rooms = new Map(), wss = new WebSocketServer({ noServer: true });
  const attach = server => server?.on("upgrade", (req, socket, head) => {
    const path = (req.url ?? "").split("?")[0];
    if (!path.startsWith("/api/room/")) return;
    const name = roomName(path.slice("/api/room/".length)), room = rooms.get(name) ?? new Set();
    if (room.size >= roomCap) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const id = newId();
      rooms.set(name, room.add(ws));
      ws.send(JSON.stringify({ t: "hi", id, peers: room.size - 1 }));
      ws.on("message", data => { const out = relayed(id, String(data)); if (out) for (const o of room) if (o !== ws) o.send(out); });
      ws.on("close", () => {
        room.delete(ws);
        if (!room.size) rooms.delete(name);
        for (const o of room) o.send(JSON.stringify({ t: "bye", id }));
      });
    });
  });
  return { name: "rio-dev-rooms", configureServer(s) { attach(s.httpServer); }, configurePreviewServer(s) { attach(s.httpServer); } };
}
