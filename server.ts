import dotenv from "dotenv";
dotenv.config();

import http from "http";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const GOJO_MAX_HP = 1000;
const SUKUNA_MAX_HP = 1200;
const APPROACH_DURATION = 120;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface SkillRequest {
  prompt: string;
  botName?: string;
  engine?: "hyperon" | "classic";
  mcVersion?: string;
}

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

  // Synthesize an OpenCog (MeTTa + Classic Atomese Scheme) rule & Mineflayer JS action module
  app.post("/api/synthesize-skill", async (req, res) => {
    const body = req.body as SkillRequest;
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

    if (!prompt || prompt.length < 4) {
      res.status(400).json({ error: "Please describe the Minecraft bot behavior you want to create." });
      return;
    }

    if (prompt.length > 600) {
      res.status(400).json({ error: "Behavior description must be 600 characters or fewer." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "Server AI key is not configured. Check the Settings > Secrets panel to enable skill generation.",
      });
      return;
    }

    const botName = typeof body.botName === "string" ? body.botName.slice(0, 32) : "CogBot";
    const engine = body.engine === "classic" ? "classic" : "hyperon";
    const mcVersion = typeof body.mcVersion === "string" ? body.mcVersion.slice(0, 16) : "1.21.4";

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are a senior robotics and OpenCog cognitive architecture engineer who builds safe, ethical, anti-griefing Minecraft server bots using Mineflayer and OpenCog (Hyperon MeTTa and Classic AtomSpace/Atomese Scheme). " +
          "Given a user's desired Minecraft behavior, generate a clean, modular, publishable skill package containing: " +
          "1) A short kebab-case id and readable name, " +
          "2) A concise one-sentence summary, " +
          "3) The OpenPsi motivator drive it connects to (one of: safety, hunger, gather, curiosity, build), " +
          "4) Valid OpenCog Hyperon MeTTa symbolic rules (concise, well-commented), " +
          "5) Valid OpenCog Classic Atomese Scheme rules with EvaluationLink/ImplicationLink/stv/av (concise, well-commented), " +
          "6) A safe, rate-limited Mineflayer async JavaScript action function exported as `executeSkill(bot, context, helpers)`. " +
          "Never generate griefing, duplication exploits, spam, or anti-cheat bypass code. Keep code realistic and ready for a GitHub repository.",
        input: `Target bot: ${botName}\nMinecraft version: ${mcVersion}\nPreferred OpenCog engine: ${engine}\nRequested behavior: ${prompt}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              id: { type: "string", description: "Short kebab-case identifier, e.g. plant-wheat-farm" },
              name: { type: "string", description: "Readable title case skill name, e.g. Wheat Farm Tend" },
              description: { type: "string", description: "One clear sentence explaining what this skill does." },
              drive: { type: "string", enum: ["safety", "hunger", "gather", "curiosity", "build"] },
              priority: { type: "number" },
              mettaCode: { type: "string" },
              schemeCode: { type: "string" },
              mineflayerJs: { type: "string" },
            },
            required: ["id", "name", "description", "drive", "priority", "mettaCode", "schemeCode", "mineflayerJs"],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: "No skill output was returned. Please try refining your prompt." });
        return;
      }

      const parsed = JSON.parse(raw);
      const safeId =
        String(parsed.id || "custom-skill")
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40) || "custom-skill";

      res.json({
        skill: {
          id: safeId,
          name: String(parsed.name || "Custom Skill").slice(0, 60),
          description: String(parsed.description || "Synthesized OpenCog skill.").slice(0, 220),
          drive: ["safety", "hunger", "gather", "curiosity", "build"].includes(parsed.drive)
            ? parsed.drive
            : "gather",
          priority: Math.max(0.1, Math.min(1, Number(parsed.priority) || 0.7)),
          mettaCode: String(parsed.mettaCode || ""),
          schemeCode: String(parsed.schemeCode || ""),
          mineflayerJs: String(parsed.mineflayerJs || ""),
          createdAt: new Date().toISOString(),
        },
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
      const message = errorObj?.message || "Failed to generate skill from AI service.";

      if (status === 403 || status === 400) {
        res.status(status).json({
          error: `AI request failed (${status}): ${message}. Verify your API key in Settings > Secrets.`,
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({ error: "Rate limit reached. Please wait a moment and try again." });
        return;
      }
      res.status(500).json({ error: message });
    }
  });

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
    console.log(`Server listening on http://localhost:${PORT} (WS at /ws/battle)`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
