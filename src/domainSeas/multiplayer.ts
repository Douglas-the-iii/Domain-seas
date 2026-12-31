import type { Alignment, RemotePlayerSnapshot } from "./types";

export interface DomainSeasNetCallbacks {
  onStatus: (status: "disconnected" | "connecting" | "connected", roomCode: string) => void;
  onWelcome: (playerId: string, roomCode: string) => void;
  onPlayersSync: (players: RemotePlayerSnapshot[]) => void;
  onPlayerLeft: (id: string) => void;
  onBossDamage: (islandId: number, damage: number, fromName: string) => void;
  onPvpHit: (targetId: string, damage: number, fromName: string) => void;
  onChat: (fromName: string, text: string, alignment: Alignment) => void;
}

export interface LocalSyncPayload {
  name: string;
  alignment: Alignment;
  level: number;
  islandId: number;
  charId: string;
  weaponId: string | null;
  accessoryId: string | null;
  pvpEnabled: boolean;
  freeRoam: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  inBoat: boolean;
  hp: number;
  maxHp: number;
  attackFlash: number;
}

export class DomainSeasMultiplayerClient {
  private ws: WebSocket | null = null;
  private roomCode = "SEAS1";
  private myId: string | null = null;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private lastPayload: LocalSyncPayload | null = null;
  private callbacks: DomainSeasNetCallbacks;

  constructor(callbacks: DomainSeasNetCallbacks) {
    this.callbacks = callbacks;
  }

  getPlayerId() {
    return this.myId;
  }

  getRoomCode() {
    return this.roomCode;
  }

  connect(roomCode: string, initialPayload: LocalSyncPayload) {
    this.roomCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "SEAS1";
    this.lastPayload = initialPayload;
    this.disposed = false;
    this.openSocket();
  }

  disconnect() {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.myId = null;
    this.callbacks.onStatus("disconnected", this.roomCode);
    this.callbacks.onPlayersSync([]);
  }

  private openSocket() {
    if (this.disposed) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/domain-seas`;
    this.callbacks.onStatus("connecting", this.roomCode);

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onStatus("connected", this.roomCode);
      if (this.lastPayload) {
        this.send({ type: "ds:join", roomCode: this.roomCode, player: this.lastPayload });
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === "ds:welcome") {
          this.myId = String(msg.id || "");
          this.callbacks.onWelcome(this.myId, String(msg.roomCode || this.roomCode));
        } else if (msg.type === "ds:players" && Array.isArray(msg.players)) {
          this.callbacks.onPlayersSync(msg.players as RemotePlayerSnapshot[]);
        } else if (msg.type === "ds:left") {
          this.callbacks.onPlayerLeft(String(msg.id || ""));
        } else if (msg.type === "ds:boss-hit") {
          this.callbacks.onBossDamage(
            Number(msg.islandId) || 1,
            Number(msg.damage) || 0,
            String(msg.fromName || "Ally")
          );
        } else if (msg.type === "ds:pvp-hit") {
          this.callbacks.onPvpHit(
            String(msg.targetId || ""),
            Number(msg.damage) || 0,
            String(msg.fromName || "Rival")
          );
        } else if (msg.type === "ds:chat") {
          this.callbacks.onChat(
            String(msg.fromName || "Player"),
            String(msg.text || ""),
            msg.alignment === "evil" ? "evil" : "good"
          );
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.ws = null;
      if (!this.disposed) {
        this.callbacks.onStatus("connecting", this.roomCode);
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2200);
      }
    };
  }

  sendState(payload: LocalSyncPayload) {
    this.lastPayload = payload;
    this.send({ type: "ds:state", player: payload });
  }

  sendBossHit(islandId: number, damage: number, fromName: string) {
    this.send({ type: "ds:boss-hit", islandId, damage, fromName });
  }

  sendPvpHit(targetId: string, damage: number, fromName: string) {
    this.send({ type: "ds:pvp-hit", targetId, damage, fromName });
  }

  sendChat(text: string, fromName: string, alignment: Alignment) {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    this.send({ type: "ds:chat", text: clean, fromName, alignment });
  }

  private send(obj: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }
}
