import dotenv from "dotenv";
dotenv.config();

import http from "http";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const GOJO_MAX_HP = 1000;
const SUKUNA_MAX_HP = 1200;
const APPROACH_DURATION = 120;

type Role = "gojo" | "sukuna" | "spectator";
type MatchPhase = "approach" | "boss" | "victory" | "defeat";

interface ClientMeta {
  id: string;
  name: string;
  roomCode: string;
  role: Role;
  ws: WebSocket;
}

interface FighterState {
  id: string;
  name: string;
  x: number;
  z: number;
  emote: string;
}

interface RoomState {
  code: string;
  phase: MatchPhase;
  timeRemaining: number;
  gojoHp: number;
  sukunaHp: number;
  gojo: FighterState | null;
  sukuna: FighterState | null;
  clients: Set<ClientMeta>;
  lastTickAt: number;
}

const rooms = new Map<string, RoomState>();

function sanitizeRoomCode(raw: unknown): string {
  const cleaned = String(raw || "SHIB")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return cleaned || "SHIB";
}

function getOrCreateRoom(code: string): RoomState {
  const safe = sanitizeRoomCode(code);
  let room = rooms.get(safe);
  if (!room) {
    room = {
      code: safe,
      phase: "boss", // Online rooms drop straight into boss duel readiness or sync reset
      timeRemaining: 0,
      gojoHp: GOJO_MAX_HP,
      sukunaHp: SUKUNA_MAX_HP,
      gojo: null,
      sukuna: null,
      clients: new Set(),
      lastTickAt: Date.now(),
    };
    rooms.set(safe, room);
  }
  return room;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: RoomState, payload: unknown, exclude?: ClientMeta) {
  const encoded = JSON.stringify(payload);
  for (const client of room.clients) {
    if (exclude && client === exclude) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}

function roomSnapshot(room: RoomState) {
  return {
    type: "room:state",
    roomCode: room.code,
    phase: room.phase,
    timeRemaining: Math.round(room.timeRemaining),
    gojoHp: Math.round(room.gojoHp),
    sukunaHp: Math.round(room.sukunaHp),
    gojo: room.gojo,
    sukuna: room.sukuna,
    connectedCount: room.clients.size,
  };
}

function releaseRole(room: RoomState, client: ClientMeta) {
  if (room.gojo?.id === client.id) room.gojo = null;
  if (room.sukuna?.id === client.id) room.sukuna = null;
}

function claimRole(room: RoomState, client: ClientMeta, requested: Role): Role {
  releaseRole(room, client);
  if (requested === "gojo" && !room.gojo) {
    room.gojo = { id: client.id, name: client.name, x: 0, z: 5.2, emote: "none" };
    client.role = "gojo";
    return "gojo";
  }
  if (requested === "sukuna" && !room.sukuna) {
    room.sukuna = { id: client.id, name: client.name, x: 0, z: -22, emote: "none" };
    client.role = "sukuna";
    return "sukuna";
  }
  // Auto-assign open slot if user clicked occupied role
  if (requested !== "spectator") {
    if (!room.gojo) {
      room.gojo = { id: client.id, name: client.name, x: 0, z: 5.2, emote: "none" };
      client.role = "gojo";
      return "gojo";
    }
    if (!room.sukuna) {
      room.sukuna = { id: client.id, name: client.name, x: 0, z: -22, emote: "none" };
      client.role = "sukuna";
      return "sukuna";
    }
  }
  client.role = "spectator";
  return "spectator";
}

function attachMultiplayerServer(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });
  const dsWss = new WebSocketServer({ noServer: true });
  let nextId = 1;

  server.on("upgrade", (req, socket, head) => {
    const pathname = (req.url || "").split("?")[0];
    if (pathname === "/ws/battle") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } else if (pathname === "/ws/domain-seas") {
      dsWss.handleUpgrade(req, socket, head, (ws) => {
        dsWss.emit("connection", ws, req);
      });
    }
  });

  // ---- Domain Seas Co-op Multiplayer Rooms ----
  interface DsClient {
    id: string;
    roomCode: string;
    ws: WebSocket;
    snapshot: Record<string, unknown>;
  }
  const dsRooms = new Map<string, Set<DsClient>>();
  let nextDsId = 1;

  const sanitizeDsRoom = (raw: unknown) => {
    const clean = String(raw || "SEAS1")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10);
    return clean || "SEAS1";
  };

  const broadcastDs = (roomCode: string, payload: unknown, exclude?: DsClient) => {
    const set = dsRooms.get(roomCode);
    if (!set) return;
    const encoded = JSON.stringify(payload);
    for (const c of set) {
      if (exclude && c === exclude) continue;
      if (c.ws.readyState === WebSocket.OPEN) c.ws.send(encoded);
    }
  };

  const sendDsPlayers = (roomCode: string) => {
    const set = dsRooms.get(roomCode);
    if (!set) return;
    const players = Array.from(set).map((c) => c.snapshot);
    broadcastDs(roomCode, { type: "ds:players", players });
  };

  dsWss.on("connection", (ws) => {
    const client: DsClient = {
      id: `ds${nextDsId++}`,
      roomCode: "SEAS1",
      ws,
      snapshot: {},
    };

    const sanitizePlayer = (raw: Record<string, unknown>) => ({
      id: client.id,
      name: String(raw?.name || "Sorcerer").slice(0, 20),
      alignment: raw?.alignment === "evil" ? "evil" : "good",
      level: Math.max(1, Math.min(100, Number(raw?.level) || 1)),
      islandId: Math.max(1, Math.min(10, Number(raw?.islandId) || 1)),
      charId: String(raw?.charId || "yuji").slice(0, 24),
      weaponId: raw?.weaponId ? String(raw.weaponId).slice(0, 28) : null,
      accessoryId: raw?.accessoryId ? String(raw.accessoryId).slice(0, 28) : null,
      pvpEnabled: Boolean(raw?.pvpEnabled),
      freeRoam: Boolean(raw?.freeRoam),
      x: Math.max(-750, Math.min(750, Number(raw?.x) || 0)),
      y: Math.max(-20, Math.min(120, Number(raw?.y) || 0)),
      z: Math.max(-750, Math.min(750, Number(raw?.z) || 0)),
      rotY: Number(raw?.rotY) || 0,
      inBoat: Boolean(raw?.inBoat),
      hp: Math.max(0, Number(raw?.hp) || 100),
      maxHp: Math.max(1, Number(raw?.maxHp) || 100),
      attackFlash: Math.max(0, Math.min(1, Number(raw?.attackFlash) || 0)),
    });

    ws.on("message", (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || "");
      if (type === "ds:join") {
        const prev = dsRooms.get(client.roomCode);
        if (prev && prev.has(client)) {
          prev.delete(client);
          broadcastDs(client.roomCode, { type: "ds:left", id: client.id });
          if (prev.size === 0) dsRooms.delete(client.roomCode);
        }
        client.roomCode = sanitizeDsRoom(msg.roomCode);
        let set = dsRooms.get(client.roomCode);
        if (!set) {
          set = new Set();
          dsRooms.set(client.roomCode, set);
        }
        client.snapshot = sanitizePlayer((msg.player as Record<string, unknown>) || {});
        set.add(client);
        sendJson(ws, { type: "ds:welcome", id: client.id, roomCode: client.roomCode });
        sendDsPlayers(client.roomCode);
      } else if (type === "ds:state") {
        client.snapshot = sanitizePlayer((msg.player as Record<string, unknown>) || {});
        sendDsPlayers(client.roomCode);
      } else if (type === "ds:boss-hit") {
        const islandId = Math.max(1, Math.min(10, Number(msg.islandId) || 1));
        const damage = Math.max(0, Math.min(25000, Number(msg.damage) || 0));
        const fromName = String(msg.fromName || "Ally").slice(0, 20);
        broadcastDs(client.roomCode, { type: "ds:boss-hit", islandId, damage, fromName }, client);
      } else if (type === "ds:pvp-hit") {
        const targetId = String(msg.targetId || "");
        const damage = Math.max(0, Math.min(4000, Number(msg.damage) || 0));
        const fromName = String(msg.fromName || "Rival").slice(0, 20);
        if (!client.snapshot.pvpEnabled) return;
        const set = dsRooms.get(client.roomCode);
        if (!set) return;
        for (const other of set) {
          if (other.id === targetId && other.snapshot.pvpEnabled) {
            sendJson(other.ws, { type: "ds:pvp-hit", targetId, damage, fromName });
            break;
          }
        }
      } else if (type === "ds:chat") {
        const text = String(msg.text || "").trim().slice(0, 120);
        if (!text) return;
        broadcastDs(client.roomCode, {
          type: "ds:chat",
          fromName: String(msg.fromName || "Player").slice(0, 20),
          text,
          alignment: msg.alignment === "evil" ? "evil" : "good",
        });
      }
    });

    ws.on("close", () => {
      const set = dsRooms.get(client.roomCode);
      if (!set) return;
      set.delete(client);
      broadcastDs(client.roomCode, { type: "ds:left", id: client.id });
      if (set.size === 0) dsRooms.delete(client.roomCode);
    });
  });

  // ---- Legacy /ws/battle PvP Duel Rooms ----

  wss.on("connection", (ws) => {
    const client: ClientMeta = {
      id: `p${nextId++}`,
      name: `Player ${nextId - 1}`,
      roomCode: "SHIB",
      role: "spectator",
      ws,
    };

    ws.on("message", (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || "");
      if (type === "room:join") {
        // Leave prior room cleanly
        const prev = rooms.get(client.roomCode);
        if (prev && prev.clients.has(client)) {
          releaseRole(prev, client);
          prev.clients.delete(client);
          broadcast(prev, roomSnapshot(prev));
        }

        const code = sanitizeRoomCode(msg.roomCode);
        const room = getOrCreateRoom(code);
        client.roomCode = code;
        client.name = String(msg.name || client.name).slice(0, 20);
        room.clients.add(client);

        const reqRole: Role =
          msg.role === "gojo" || msg.role === "sukuna" ? msg.role : "gojo";
        const assigned = claimRole(room, client, reqRole);

        sendJson(ws, { type: "client:welcome", id: client.id, role: assigned, roomCode: code });
        broadcast(room, roomSnapshot(room));
        return;
      }

      const room = rooms.get(client.roomCode);
      if (!room || !room.clients.has(client)) return;

      if (type === "role:claim") {
        const reqRole: Role =
          msg.role === "gojo" || msg.role === "sukuna" ? msg.role : "spectator";
        const assigned = claimRole(room, client, reqRole);
        sendJson(ws, { type: "client:welcome", id: client.id, role: assigned, roomCode: room.code });
        broadcast(room, roomSnapshot(room));
      } else if (type === "player:move") {
        const x = Math.max(-6, Math.min(6, Number(msg.x) || 0));
        const z = Math.max(-28, Math.min(10, Number(msg.z) || 0));
        const emote = String(msg.emote || "none").slice(0, 16);
        if (client.role === "gojo" && room.gojo) {
          room.gojo.x = x;
          room.gojo.z = z;
          room.gojo.emote = emote;
        } else if (client.role === "sukuna" && room.sukuna) {
          room.sukuna.x = x;
          room.sukuna.z = z;
          room.sukuna.emote = emote;
        }
        broadcast(
          room,
          { type: "player:updated", role: client.role, x, z, emote },
          client
        );
      } else if (type === "action:cast") {
        if (client.role === "spectator") return;
        const tech = String(msg.tech || "infinity").slice(0, 20);
        broadcast(room, { type: "action:cast", role: client.role, tech }, client);
      } else if (type === "match:hit") {
        if (client.role === "spectator") return;
        const target = msg.target === "gojo" ? "gojo" : "sukuna";
        if (client.role === target) return;
        const rawDmg = Number(msg.damage) || 0;
        const dmg = Math.max(0, Math.min(350, rawDmg));
        if (room.phase !== "boss") return;
        if (target === "gojo") {
          room.gojoHp = Math.max(0, room.gojoHp - dmg);
          if (room.gojoHp <= 0) room.phase = "defeat";
        } else {
          room.sukunaHp = Math.max(0, room.sukunaHp - dmg);
          if (room.sukunaHp <= 0) room.phase = "victory";
        }
        broadcast(room, {
          type: "hp:updated",
          gojoHp: Math.round(room.gojoHp),
          sukunaHp: Math.round(room.sukunaHp),
          phase: room.phase,
        });
      } else if (type === "match:skip") {
        room.phase = "boss";
        room.timeRemaining = 0;
        broadcast(room, { type: "match:phase", phase: "boss", timeRemaining: 0 });
      } else if (type === "match:reset") {
        const toBoss = Boolean(msg.toBoss);
        room.phase = toBoss ? "boss" : "approach";
        room.timeRemaining = toBoss ? 0 : APPROACH_DURATION;
        room.gojoHp = GOJO_MAX_HP;
        room.sukunaHp = SUKUNA_MAX_HP;
        broadcast(room, roomSnapshot(room));
      }
    });

    ws.on("close", () => {
      const room = rooms.get(client.roomCode);
      if (!room) return;
      releaseRole(room, client);
      room.clients.delete(client);
      if (room.clients.size === 0) {
        rooms.delete(room.code);
      } else {
        broadcast(room, roomSnapshot(room));
      }
    });
  });

  // Authoritative approach timer tick (1 Hz)
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.phase === "approach" && room.clients.size > 0) {
        room.timeRemaining = Math.max(0, room.timeRemaining - 1);
        if (room.timeRemaining === 0) {
          room.phase = "boss";
          broadcast(room, { type: "match:phase", phase: "boss", timeRemaining: 0 });
        }
      }
    }
  }, 1000);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  attachMultiplayerServer(server);

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((_req, res) => {
      const indexHtml = path.join(distPath, "index.html");
      if (fs.existsSync(indexHtml)) res.sendFile(indexHtml);
      else res.status(404).send("Build not found");
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT} (WS at /ws/domain-seas & /ws/battle)`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
