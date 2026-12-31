export type FighterRole = "gojo" | "sukuna" | "spectator";
export type NetMatchPhase = "approach" | "boss" | "victory" | "defeat";

export interface NetFighterState {
  id: string;
  name: string;
  x: number;
  z: number;
  emote: string;
}

export interface RoomSnapshot {
  roomCode: string;
  phase: NetMatchPhase;
  timeRemaining: number;
  gojoHp: number;
  sukunaHp: number;
  gojo: NetFighterState | null;
  sukuna: NetFighterState | null;
  connectedCount: number;
}

export interface MultiplayerCallbacks {
  onStatus: (status: "disconnected" | "connecting" | "connected") => void;
  onWelcome: (id: string, role: FighterRole, roomCode: string) => void;
  onRoomState: (state: RoomSnapshot) => void;
  onRemoteMove: (role: FighterRole, x: number, z: number, emote: string) => void;
  onRemoteCast: (role: FighterRole, tech: string) => void;
  onHpUpdated: (gojoHp: number, sukunaHp: number, phase: NetMatchPhase) => void;
  onPhase: (phase: NetMatchPhase, timeRemaining: number) => void;
}

export class BattleMultiplayerClient {
  private ws: WebSocket | null = null;
  private roomCode = "SHIB";
  private desiredRole: FighterRole = "gojo";
  private playerName = "Player";
  private callbacks: MultiplayerCallbacks;
  private closedByUser = false;
  private reconnectTimer: number | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  connect(roomCode: string, role: FighterRole, name: string) {
    this.closedByUser = false;
    this.roomCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "SHIB";
    this.desiredRole = role;
    this.playerName = name.slice(0, 20) || "Player";
    this.openSocket();
  }

  private openSocket() {
    this.clearReconnect();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws/battle`;
    this.callbacks.onStatus("connecting");

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onStatus("connected");
      ws.send(
        JSON.stringify({
          type: "room:join",
          roomCode: this.roomCode,
          role: this.desiredRole,
          name: this.playerName,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        switch (msg.type) {
          case "client:welcome":
            this.desiredRole = msg.role;
            this.callbacks.onWelcome(msg.id, msg.role, msg.roomCode);
            break;
          case "room:state":
            this.callbacks.onRoomState({
              roomCode: msg.roomCode,
              phase: msg.phase,
              timeRemaining: msg.timeRemaining,
              gojoHp: msg.gojoHp,
              sukunaHp: msg.sukunaHp,
              gojo: msg.gojo,
              sukuna: msg.sukuna,
              connectedCount: msg.connectedCount,
            });
            break;
          case "player:updated":
            this.callbacks.onRemoteMove(msg.role, msg.x, msg.z, msg.emote);
            break;
          case "action:cast":
            this.callbacks.onRemoteCast(msg.role, msg.tech);
            break;
          case "hp:updated":
            this.callbacks.onHpUpdated(msg.gojoHp, msg.sukunaHp, msg.phase);
            break;
          case "match:phase":
            this.callbacks.onPhase(msg.phase, msg.timeRemaining);
            break;
          default:
            break;
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.callbacks.onStatus("disconnected");
      if (!this.closedByUser) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private send(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  claimRole(role: FighterRole) {
    this.desiredRole = role;
    this.send({ type: "role:claim", role });
  }

  sendMove(x: number, z: number, emote: string) {
    this.send({ type: "player:move", x, z, emote });
  }

  sendCast(tech: string) {
    this.send({ type: "action:cast", tech });
  }

  sendHit(target: "gojo" | "sukuna", damage: number) {
    this.send({ type: "match:hit", target, damage });
  }

  sendSkip() {
    this.send({ type: "match:skip" });
  }

  sendReset(toBoss = false) {
    this.send({ type: "match:reset", toBoss });
  }

  private clearReconnect() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  disconnect() {
    this.closedByUser = true;
    this.clearReconnect();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.callbacks.onStatus("disconnected");
  }
}
