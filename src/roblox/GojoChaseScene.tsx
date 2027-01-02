import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { ChaseAudioEngine } from "./audio";
import {
  createDomainDome,
  createFirstPersonHands,
  createGojoRig,
  createRunnerRig,
  createShrineDomainDome,
  createSukunaRig,
  RUNNER_SPECS,
} from "./characters";
import { buildScrollingCity, createShrineLandmark } from "./city";
import {
  BattleMultiplayerClient,
  type FighterRole,
  type NetMatchPhase,
  type RoomSnapshot,
} from "./multiplayer";

export type ViewMode = "third" | "first" | "orbit";
export type GojoTech = "infinity" | "blue" | "red" | "purple" | "teleport" | "domain";
export type SukunaTech = "dismantle" | "cleave" | "worldslash" | "fuga" | "dash" | "shrine";
export type AnyTech = GojoTech | SukunaTech;
export type EmoteMode = "none" | "win" | "griddy" | "dance" | "float";
export type MatchPhase = "approach" | "boss" | "victory" | "defeat";

interface GojoChaseSceneProps {
  onBackToDomainSeas?: () => void;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  owner: "gojo" | "sukuna";
  kind: "blue" | "red" | "purple" | "slash" | "worldslash" | "fuga";
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  damage: number;
  hitTarget: boolean;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const APPROACH_DURATION = 120;
const GOJO_MAX_HP = 1000;
const SUKUNA_MAX_HP = 1200;

const APPROACH_CAPTIONS = [
  "THIS WAY! SUKUNA'S AHEAD!",
  "HURRY, GOJO! HE'S AT THE SHRINE!",
  "DON'T MISS — 2 MIN TO SHRINE!",
  "KEEP MOVING! HE'S WAITING!",
];

const GOJO_SKILLS: Array<{ id: GojoTech; label: string; key: string; cls: string }> = [
  { id: "infinity", label: "Infinity", key: "1", cls: "bg-sky-500/20 border-sky-400/60 text-sky-200 hover:bg-sky-500/35" },
  { id: "blue", label: "Blue", key: "2", cls: "bg-blue-600/25 border-blue-400/60 text-blue-200 hover:bg-blue-600/40" },
  { id: "red", label: "Red", key: "3", cls: "bg-rose-600/25 border-rose-400/60 text-rose-200 hover:bg-rose-600/40" },
  { id: "purple", label: "Purple", key: "4", cls: "bg-purple-600 border-purple-400 text-white hover:bg-purple-500" },
  { id: "teleport", label: "Teleport", key: "5", cls: "bg-cyan-500/20 border-cyan-400/60 text-cyan-200 hover:bg-cyan-500/35" },
  { id: "domain", label: "Void", key: "6", cls: "bg-indigo-600 border-indigo-400 text-white hover:bg-indigo-500" },
];

const SUKUNA_SKILLS: Array<{ id: SukunaTech; label: string; key: string; cls: string }> = [
  { id: "dismantle", label: "Dismantle", key: "1", cls: "bg-red-600/25 border-red-400/60 text-red-200 hover:bg-red-600/40" },
  { id: "cleave", label: "Cleave", key: "2", cls: "bg-rose-600/25 border-rose-400/60 text-rose-200 hover:bg-rose-600/40" },
  { id: "worldslash", label: "World Slash", key: "3", cls: "bg-red-700 border-red-400 text-white hover:bg-red-600" },
  { id: "fuga", label: "Fuga", key: "4", cls: "bg-orange-600 border-amber-400 text-white hover:bg-orange-500" },
  { id: "dash", label: "Dash", key: "5", cls: "bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/35" },
  { id: "shrine", label: "Shrine", key: "6", cls: "bg-rose-800 border-red-400 text-white hover:bg-rose-700" },
];

const EMOTES: Array<{ id: EmoteMode; label: string; sukunaLabel: string; key: string }> = [
  { id: "win", label: "Nah I'd Win", sukunaLabel: "Stand Proud", key: "7" },
  { id: "griddy", label: "Griddy", sukunaLabel: "Griddy", key: "8" },
  { id: "dance", label: "Dance", sukunaLabel: "Dance", key: "9" },
  { id: "float", label: "Float", sukunaLabel: "Throne", key: "0" },
];

const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

function getInitialRoomCode(): string {
  try {
    const param = new URLSearchParams(window.location.search).get("room");
    if (param) return param.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "SHIB";
  } catch {
    // ignore
  }
  return "SHIB";
}

export const GojoChaseScene: React.FC<GojoChaseSceneProps> = ({ onBackToDomainSeas }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<ChaseAudioEngine | null>(null);
  const mpClientRef = useRef<BattleMultiplayerClient | null>(null);

  const [playing, setPlaying] = useState(true);
  const [role, setRole] = useState<FighterRole>("gojo");
  const [viewMode, setViewMode] = useState<ViewMode>("third");
  const [phase, setPhase] = useState<MatchPhase>("approach");
  const [timeRemaining, setTimeRemaining] = useState(APPROACH_DURATION);
  const [gojoHp, setGojoHp] = useState(GOJO_MAX_HP);
  const [sukunaHp, setSukunaHp] = useState(SUKUNA_MAX_HP);
  const [activeTech, setActiveTech] = useState<string>("idle");
  const [emote, setEmote] = useState<EmoteMode>("none");
  const [bannerText, setBannerText] = useState<string>(APPROACH_CAPTIONS[0]);
  const [soundOn, setSoundOn] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [oofCount, setOofCount] = useState(0);

  // Online Multiplayer State
  const [mpOpen, setMpOpen] = useState(false);
  const [roomCode, setRoomCode] = useState(getInitialRoomCode);
  const [playerName, setPlayerName] = useState(() => `Player${Math.floor(10 + Math.random() * 89)}`);
  const [netStatus, setNetStatus] = useState<"disconnected" | "connecting" | "connected">("disconnected");
  const [connectedCount, setConnectedCount] = useState(0);
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Refs synced to 60fps loop
  const playingRef = useRef(playing);
  const roleRef = useRef<FighterRole>(role);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const phaseRef = useRef<MatchPhase>(phase);
  const timeRemRef = useRef(timeRemaining);
  const gojoHpRef = useRef(gojoHp);
  const sukunaHpRef = useRef(sukunaHp);
  const emoteRef = useRef<EmoteMode>(emote);
  const netStatusRef = useRef(netStatus);
  const opponentConnectedRef = useRef(opponentConnected);
  const remoteGojoRef = useRef({ x: 0, z: 5.2, emote: "none" as EmoteMode });
  const remoteSukunaRef = useRef({ x: 0, z: -22, emote: "none" as EmoteMode });
  const keysRef = useRef<Record<string, boolean>>({});
  const commandQueueRef = useRef<
    Array<
      | { type: "tech"; actor: "gojo" | "sukuna"; tech: AnyTech; fromNet?: boolean }
      | { type: "skip"; fromNet?: boolean }
      | { type: "reset"; toBoss?: boolean; fromNet?: boolean }
    >
  >([]);
  const lastUiSyncRef = useRef(0);
  const lastNetMoveRef = useRef(0);

  playingRef.current = playing;
  roleRef.current = role;
  viewModeRef.current = viewMode;
  phaseRef.current = phase;
  emoteRef.current = emote;
  netStatusRef.current = netStatus;
  opponentConnectedRef.current = opponentConnected;

  // Periodic approach captions
  useEffect(() => {
    if (!playing || phase !== "approach" || emote !== "none") return;
    let idx = 0;
    const id = window.setInterval(() => {
      idx = (idx + 1) % APPROACH_CAPTIONS.length;
      setBannerText(APPROACH_CAPTIONS[idx]);
    }, 4500);
    return () => window.clearInterval(id);
  }, [playing, phase, emote]);

  // Connect WebSocket Multiplayer Client
  const connectOnline = (overrideRole?: FighterRole) => {
    const chosenRole = overrideRole || (role === "spectator" ? "gojo" : role);
    if (!mpClientRef.current) {
      mpClientRef.current = new BattleMultiplayerClient({
        onStatus: (s) => setNetStatus(s),
        onWelcome: (_id, assignedRole, code) => {
          setRole(assignedRole);
          setRoomCode(code);
          setBannerText(`Connected to room ${code} as ${assignedRole.toUpperCase()}`);
          if (assignedRole === "sukuna") {
            commandQueueRef.current.push({ type: "skip", fromNet: true });
          }
        },
        onRoomState: (snap: RoomSnapshot) => {
          setConnectedCount(snap.connectedCount);
          const myRole = roleRef.current;
          const hasOpponent =
            (myRole === "gojo" && Boolean(snap.sukuna)) ||
            (myRole === "sukuna" && Boolean(snap.gojo)) ||
            (myRole === "spectator" && Boolean(snap.gojo) && Boolean(snap.sukuna));
          setOpponentConnected(hasOpponent);
          gojoHpRef.current = snap.gojoHp;
          sukunaHpRef.current = snap.sukunaHp;
          setGojoHp(snap.gojoHp);
          setSukunaHp(snap.sukunaHp);
          if (snap.phase !== phaseRef.current) {
            phaseRef.current = snap.phase;
            setPhase(snap.phase);
            if (snap.phase === "boss") commandQueueRef.current.push({ type: "skip", fromNet: true });
          }
          timeRemRef.current = snap.timeRemaining;
          setTimeRemaining(snap.timeRemaining);
          if (snap.gojo) remoteGojoRef.current = { x: snap.gojo.x, z: snap.gojo.z, emote: snap.gojo.emote as EmoteMode };
          if (snap.sukuna) remoteSukunaRef.current = { x: snap.sukuna.x, z: snap.sukuna.z, emote: snap.sukuna.emote as EmoteMode };
        },
        onRemoteMove: (r, x, z, em) => {
          if (r === "gojo") remoteGojoRef.current = { x, z, emote: em as EmoteMode };
          if (r === "sukuna") remoteSukunaRef.current = { x, z, emote: em as EmoteMode };
        },
        onRemoteCast: (r, tech) => {
          if (r === "gojo" || r === "sukuna") {
            commandQueueRef.current.push({ type: "tech", actor: r, tech: tech as AnyTech, fromNet: true });
          }
        },
        onHpUpdated: (gHp, sHp, p: NetMatchPhase) => {
          gojoHpRef.current = gHp;
          sukunaHpRef.current = sHp;
          phaseRef.current = p;
          setGojoHp(gHp);
          setSukunaHp(sHp);
          setPhase(p);
        },
        onPhase: (p, t) => {
          if (p === "boss") commandQueueRef.current.push({ type: "skip", fromNet: true });
          phaseRef.current = p;
          timeRemRef.current = t;
          setPhase(p);
          setTimeRemaining(t);
        },
      });
    }
    mpClientRef.current.connect(roomCode, chosenRole, playerName);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("room", roomCode.toUpperCase());
      window.history.replaceState({}, "", nextUrl.toString());
    } catch {
      // ignore
    }
  };

  const disconnectOnline = () => {
    mpClientRef.current?.disconnect();
    setConnectedCount(0);
    setOpponentConnected(false);
    setBannerText("Returned to Solo vs AI mode");
  };

  const copyInviteLink = async () => {
    const invite = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode.toUpperCase())}`;
    await navigator.clipboard.writeText(invite);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const switchRole = (target: FighterRole) => {
    setEmote("none");
    if (netStatusRef.current === "connected") {
      mpClientRef.current?.claimRole(target);
      return;
    }
    setRole(target);
    if (target === "sukuna" && phaseRef.current === "approach") {
      commandQueueRef.current.push({ type: "skip" });
    }
    setBannerText(
      target === "sukuna"
        ? "You are now Ryomen Sukuna! [1–6] Cursed Techniques · [7–0] Emotes"
        : "You are now Gojo Satoru! [1–6] Limitless · [7–0] Emotes"
    );
  };

  const queueLocalTechnique = (tech: AnyTech) => {
    if (roleRef.current === "spectator") return;
    setEmote("none");
    commandQueueRef.current.push({ type: "tech", actor: roleRef.current, tech });
    if (netStatusRef.current === "connected") {
      mpClientRef.current?.sendCast(tech);
    }
  };

  const triggerEmote = (next: EmoteMode) => {
    const toggled = emote === next ? "none" : next;
    setEmote(toggled);
    if (toggled !== "none") {
      const def = EMOTES.find((e) => e.id === toggled);
      setBannerText(roleRef.current === "sukuna" ? def?.sukunaLabel || toggled : def?.label || toggled);
      audioRef.current?.playEmotePop();
    } else if (phase === "boss") {
      setBannerText("BOSS FIGHT — GOJO vs. SUKUNA");
    }
  };

  const skipToBoss = () => {
    commandQueueRef.current.push({ type: "skip" });
    if (netStatusRef.current === "connected") mpClientRef.current?.sendSkip();
  };

  const resetBattle = (toBoss = false) => {
    commandQueueRef.current.push({ type: "reset", toBoss });
    if (netStatusRef.current === "connected") mpClientRef.current?.sendReset(toBoss);
    setEmote("none");
    setPlaying(true);
  };

  const toggleSound = () => {
    if (!audioRef.current) audioRef.current = new ChaseAudioEngine();
    if (!soundOn) {
      audioRef.current.enable();
      setSoundOn(true);
    } else {
      audioRef.current.disable();
      setSoundOn(false);
    }
  };

  const toggleFirstThird = () => {
    setViewMode((prev) => (prev === "first" ? "third" : "first"));
  };

  // Exact 1 / 2 / 3 / 4 / 5 / 6 / 7 / 8 / 9 / 0 / - / = keyboard bindings
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      // Ignore hotkeys while typing inside room code / player name inputs
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      const isSukuna = roleRef.current === "sukuna";

      if (k === "1") queueLocalTechnique(isSukuna ? "dismantle" : "infinity");
      else if (k === "2") queueLocalTechnique(isSukuna ? "cleave" : "blue");
      else if (k === "3") queueLocalTechnique(isSukuna ? "worldslash" : "red");
      else if (k === "4") queueLocalTechnique(isSukuna ? "fuga" : "purple");
      else if (k === "5") queueLocalTechnique(isSukuna ? "dash" : "teleport");
      else if (k === "6") queueLocalTechnique(isSukuna ? "shrine" : "domain");
      else if (k === "7") triggerEmote("win");
      else if (k === "8") triggerEmote("griddy");
      else if (k === "9") triggerEmote("dance");
      else if (k === "0") triggerEmote("float");
      else if (k === "-" || k === "_") toggleFirstThird();
      else if (k === "=" || k === "+") {
        if (phaseRef.current === "approach") skipToBoss();
        else resetBattle(true);
      } else if (k === "h") {
        setDockCollapsed((c) => !c);
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  });

  // Auto-disconnect WS on unmount
  useEffect(() => {
    return () => {
      mpClientRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl) return true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError("WebGL could not initialize in this browser context.");
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError("Graphics context lost. Restoring...");
    };
    const onContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#162038");
    scene.fog = new THREE.FogExp2("#162038", 0.0135);

    const camera = new THREE.PerspectiveCamera(
      58,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.15,
      240
    );
    camera.position.set(0, 6.2, 13.5);
    scene.add(camera);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 4;
    controls.maxDistance = 48;
    controls.target.set(0, 2.8, -6);
    controls.addEventListener("start", () => {
      if (viewModeRef.current !== "orbit") setViewMode("orbit");
    });

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight("#93c5fd", "#334155", 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight("#ffd9a8", 2.0);
    keyLight.position.set(18, 28, 12);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -26;
      keyLight.shadow.camera.right = 26;
      keyLight.shadow.camera.top = 26;
      keyLight.shadow.camera.bottom = -26;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#818cf8", 0.95);
    rimLight.position.set(-14, 12, -24);
    scene.add(rimLight);

    const gojoLight = new THREE.PointLight("#38bdf8", 18, 26, 1.4);
    scene.add(gojoLight);
    const sukunaLight = new THREE.PointLight("#ef4444", 0, 32, 1.4);
    scene.add(sukunaLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const city = buildScrollingCity(maxAniso);
    scene.add(city.group);

    const shrine = createShrineLandmark();
    shrine.position.set(0, 0, -95);
    scene.add(shrine);

    const voidDome = createDomainDome(maxAniso);
    scene.add(voidDome);

    const shrineDome = createShrineDomainDome();
    scene.add(shrineDome);

    const gojo = createGojoRig(maxAniso);
    gojo.root.position.set(0, 0.75, 5.2);
    scene.add(gojo.root);

    const fpHands = createFirstPersonHands();
    camera.add(fpHands.root);

    const sukuna = createSukunaRig(maxAniso);
    sukuna.root.position.set(0, 0, -22);
    sukuna.root.visible = false;
    scene.add(sukuna.root);

    const runners = RUNNER_SPECS.map((spec, idx) => {
      const rig = createRunnerRig(spec, maxAniso, idx);
      scene.add(rig.root);
      return rig;
    });

    const projectiles: ActiveProjectile[] = [];
    const debrisPieces: DebrisChunk[] = [];
    const sharedBoxGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);

    const spawnCartoonOof = (runner: (typeof runners)[number]) => {
      runner.alive = false;
      runner.root.visible = false;
      runner.respawnTimer = 3.6;
      setOofCount((c) => c + 1);
      audioRef.current?.playCartoonOof();

      const colors = ["#facc15", "#2563eb", "#65a30d", "#ef4444", "#f8fafc"];
      for (let i = 0; i < 6; i++) {
        const piece = new THREE.Mesh(
          sharedBoxGeo,
          new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 })
        );
        piece.position.set(runner.root.position.x, runner.root.position.y + 1.8, runner.root.position.z);
        scene.add(piece);
        debrisPieces.push({
          mesh: piece,
          vx: (Math.random() - 0.5) * 9,
          vy: 5 + Math.random() * 6,
          vz: (Math.random() - 0.5) * 9,
          life: 1.8,
        });
      }
    };

    const spawnProjectile = (owner: "gojo" | "sukuna", kind: ActiveProjectile["kind"]) => {
      let mesh: THREE.Mesh;
      if (owner === "gojo") {
        if (kind === "purple") {
          mesh = new THREE.Mesh(
            new THREE.SphereGeometry(1.55, 24, 24),
            new THREE.MeshBasicMaterial({ color: "#a855f7", transparent: true, opacity: 0.95, depthWrite: false })
          );
          mesh.position.set(gojo.root.position.x, gojo.root.position.y + 2.8, gojo.root.position.z - 2.6);
          projectiles.push({ mesh, owner, kind, vx: 0, vy: 0, vz: -36, age: 0, maxAge: 2.2, damage: 220, hitTarget: false });
        } else if (kind === "blue") {
          mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.92, 20, 20),
            new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.92, depthWrite: false })
          );
          mesh.position.set(gojo.root.position.x - 0.6, gojo.root.position.y + 2.9, gojo.root.position.z - 2.2);
          projectiles.push({ mesh, owner, kind, vx: 0.1, vy: 0, vz: -28, age: 0, maxAge: 2.0, damage: 75, hitTarget: false });
        } else {
          mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.84, 20, 20),
            new THREE.MeshBasicMaterial({ color: "#f43f5e", transparent: true, opacity: 0.95, depthWrite: false })
          );
          mesh.position.set(gojo.root.position.x + 0.6, gojo.root.position.y + 2.9, gojo.root.position.z - 2.2);
          projectiles.push({ mesh, owner, kind, vx: -0.1, vy: 0, vz: -34, age: 0, maxAge: 1.9, damage: 115, hitTarget: false });
        }
      } else {
        const aimX = (gojo.root.position.x - sukuna.root.position.x) * 0.6;
        if (kind === "fuga") {
          mesh = new THREE.Mesh(
            new THREE.SphereGeometry(1.45, 22, 22),
            new THREE.MeshBasicMaterial({ color: "#f97316", transparent: true, opacity: 0.96, depthWrite: false })
          );
          mesh.position.set(sukuna.root.position.x, 3.1, sukuna.root.position.z + 2.5);
          projectiles.push({ mesh, owner, kind, vx: aimX * 0.4, vy: 0, vz: 32, age: 0, maxAge: 2.3, damage: 210, hitTarget: false });
        } else if (kind === "worldslash") {
          mesh = new THREE.Mesh(
            new THREE.BoxGeometry(6.8, 0.32, 0.45),
            new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.95, depthWrite: false })
          );
          mesh.position.set(sukuna.root.position.x, 2.9, sukuna.root.position.z + 2.5);
          projectiles.push({ mesh, owner, kind, vx: 0, vy: 0, vz: 38, age: 0, maxAge: 1.8, damage: 150, hitTarget: false });
        } else {
          mesh = new THREE.Mesh(
            new THREE.TorusGeometry(1.75, 0.14, 8, 28, Math.PI * 0.78),
            new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.92, depthWrite: false })
          );
          mesh.rotation.z = (Math.random() - 0.5) * 1.3;
          mesh.position.set(sukuna.root.position.x, 3.0, sukuna.root.position.z + 2.3);
          projectiles.push({ mesh, owner, kind: "slash", vx: aimX * 0.7, vy: 0, vz: 26, age: 0, maxAge: 2.4, damage: 85, hitTarget: false });
        }
      }
      scene.add(mesh);
    };

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    // Loop runtime state
    let frameId = 0;
    let lastMs = performance.now();
    let simTime = 0;
    let scrollOffset = 0;
    let disposed = false;

    let infinityTimer = 0;
    let voidTimer = 0;
    let shrineDomainTimer = 0;
    let purpleChargeTimer = 0;
    let teleportFlash = 0;
    let gojoPoseTimer = 0;
    let gojoPoseTech = "idle";
    let sukunaPoseTimer = 0;
    let sukunaPoseTech = "idle";
    let aiCooldown = 2.0;
    let sukunaStunTimer = 0;
    let screenShake = 0;
    let gojoTargetX = 0;
    let gojoTargetZ = 5.2;
    let sukunaTargetX = 0;
    let sukunaTargetZ = -22;

    const resetInternal = (toBoss = false) => {
      timeRemRef.current = toBoss ? 0 : APPROACH_DURATION;
      gojoHpRef.current = GOJO_MAX_HP;
      sukunaHpRef.current = SUKUNA_MAX_HP;
      phaseRef.current = toBoss ? "boss" : "approach";
      setPhase(toBoss ? "boss" : "approach");
      setTimeRemaining(timeRemRef.current);
      setGojoHp(GOJO_MAX_HP);
      setSukunaHp(SUKUNA_MAX_HP);
      setBannerText(toBoss ? "BOSS FIGHT — GOJO vs. SUKUNA!" : APPROACH_CAPTIONS[0]);
      setOofCount(0);
      infinityTimer = 0;
      voidTimer = 0;
      shrineDomainTimer = 0;
      purpleChargeTimer = 0;
      sukunaStunTimer = 0;
      gojoTargetX = 0;
      gojoTargetZ = 5.2;
      sukunaTargetX = 0;
      sukunaTargetZ = -22;
      gojo.root.position.set(0, 0.75, 5.2);
      sukuna.root.position.set(0, 0, -22);
      sukuna.root.visible = toBoss;
      shrine.position.set(0, 0, toBoss ? -34 : -95);
      voidDome.visible = false;
      shrineDome.visible = false;
      runners.forEach((r) => {
        r.alive = true;
        r.root.visible = true;
        r.respawnTimer = 0;
        r.spawnShieldTimer = 0;
        r.root.position.set(r.laneX, 0, r.baseZ);
      });
      while (projectiles.length > 0) {
        const p = projectiles.pop()!;
        scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
    };

    const enterBossPhase = () => {
      phaseRef.current = "boss";
      timeRemRef.current = 0;
      setPhase("boss");
      setTimeRemaining(0);
      setBannerText("BOSS FIGHT — GOJO vs. SUKUNA!");
      sukuna.root.visible = true;
      sukuna.root.position.set(0, 0, -22);
      shrine.position.set(0, 0, -34);
      aiCooldown = 1.6;
      audioRef.current?.playSlash();
    };

    const executeCast = (actor: "gojo" | "sukuna", tech: AnyTech) => {
      if (actor === "gojo") {
        gojoPoseTech = tech;
        gojoPoseTimer = tech === "domain" ? 6.0 : tech === "purple" ? 2.2 : 1.0;
        if (roleRef.current === "gojo") setActiveTech(tech);
        if (tech === "infinity") {
          infinityTimer = 4.5;
          audioRef.current?.setTechniqueHum("infinity");
          setBannerText("Gojo: Infinity Barrier!");
        } else if (tech === "blue") {
          spawnProjectile("gojo", "blue");
          audioRef.current?.playBluePull();
          setBannerText("Gojo: Lapse — Blue!");
        } else if (tech === "red") {
          spawnProjectile("gojo", "red");
          audioRef.current?.playRedBlast();
          screenShake = 0.25;
          setBannerText("Gojo: Reversal — Red!");
        } else if (tech === "purple") {
          purpleChargeTimer = 0.6;
          audioRef.current?.playHollowPurpleBoom();
          setBannerText("Gojo: Hollow Purple!");
        } else if (tech === "teleport") {
          gojoTargetX = gojoTargetX > 0 ? -4.0 : 4.0;
          gojo.root.position.x = gojoTargetX;
          teleportFlash = 0.55;
          screenShake = 0.16;
          audioRef.current?.playTeleport();
          setBannerText("Gojo: Limitless Teleport!");
        } else if (tech === "domain") {
          voidTimer = 6.2;
          sukunaStunTimer = 5.0;
          voidDome.visible = true;
          audioRef.current?.playDomainExpansion();
          screenShake = 0.34;
          setBannerText("Domain Expansion: Unlimited Void!");
        }
      } else {
        sukunaPoseTech = tech;
        sukunaPoseTimer = tech === "shrine" ? 6.0 : 1.1;
        if (roleRef.current === "sukuna") setActiveTech(tech);
        if (tech === "dismantle") {
          spawnProjectile("sukuna", "slash");
          audioRef.current?.playSlash();
          setBannerText("Sukuna: Dismantle!");
        } else if (tech === "cleave") {
          spawnProjectile("sukuna", "slash");
          spawnProjectile("sukuna", "slash");
          audioRef.current?.playSlash();
          setBannerText("Sukuna: Cleave Barrage!");
        } else if (tech === "worldslash") {
          spawnProjectile("sukuna", "worldslash");
          audioRef.current?.playSlash();
          screenShake = 0.35;
          setBannerText("Sukuna: World Cutting Slash!");
        } else if (tech === "fuga") {
          spawnProjectile("sukuna", "fuga");
          audioRef.current?.playHollowPurpleBoom();
          screenShake = 0.42;
          setBannerText("Sukuna: Fuga — Divine Flame!");
        } else if (tech === "dash") {
          sukunaTargetX = sukunaTargetX > 0 ? -4.2 : 4.2;
          sukuna.root.position.x = sukunaTargetX;
          audioRef.current?.playTeleport();
          setBannerText("Sukuna: Shadow Dash!");
        } else if (tech === "shrine") {
          shrineDomainTimer = 6.0;
          shrineDome.visible = true;
          audioRef.current?.playDomainExpansion();
          screenShake = 0.36;
          setBannerText("Domain Expansion: Malevolent Shrine!");
        }
      }
    };

    const applyDamage = (
      target: "gojo" | "sukuna",
      dmg: number,
      attackerRole?: "gojo" | "sukuna"
    ) => {
      if (phaseRef.current !== "boss") return;
      if (netStatusRef.current === "connected") {
        // Only the attacker's client reports the hit so damage isn't doubled across browsers
        if (roleRef.current !== "spectator" && (!attackerRole || attackerRole === roleRef.current)) {
          mpClientRef.current?.sendHit(target, dmg);
        }
      }
      if (target === "gojo") {
        gojoHpRef.current = Math.max(0, gojoHpRef.current - dmg);
      } else {
        sukunaHpRef.current = Math.max(0, sukunaHpRef.current - dmg);
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      while (commandQueueRef.current.length > 0) {
        const cmd = commandQueueRef.current.shift()!;
        if (cmd.type === "reset") resetInternal(cmd.toBoss);
        else if (cmd.type === "skip") enterBossPhase();
        else if (cmd.type === "tech") executeCast(cmd.actor, cmd.tech);
      }

      const dt = playingRef.current ? rawDt : 0;
      simTime += dt;

      const myRole = roleRef.current;
      const isOnlinePvp = netStatusRef.current === "connected" && opponentConnectedRef.current;

      // Local player movement steering
      if (dt > 0) {
        const left = keysRef.current["a"] || keysRef.current["arrowleft"];
        const right = keysRef.current["d"] || keysRef.current["arrowright"];
        const fwd = keysRef.current["w"] || keysRef.current["arrowup"];
        const back = keysRef.current["s"] || keysRef.current["arrowdown"];
        if (myRole === "gojo") {
          if (left) gojoTargetX -= dt * 8.5;
          if (right) gojoTargetX += dt * 8.5;
          if (fwd) gojoTargetZ -= dt * 7.0;
          if (back) gojoTargetZ += dt * 7.0;
          gojoTargetX = THREE.MathUtils.clamp(gojoTargetX, -4.8, 4.8);
          gojoTargetZ = THREE.MathUtils.clamp(gojoTargetZ, phaseRef.current === "boss" ? -6.0 : 1.0, 9.0);
        } else if (myRole === "sukuna") {
          // Sukuna faces +Z so left/right are inverted relative to +Z camera behind him
          if (left) sukunaTargetX += dt * 8.5;
          if (right) sukunaTargetX -= dt * 8.5;
          if (fwd) sukunaTargetZ += dt * 7.0;
          if (back) sukunaTargetZ -= dt * 7.0;
          sukunaTargetX = THREE.MathUtils.clamp(sukunaTargetX, -4.8, 4.8);
          sukunaTargetZ = THREE.MathUtils.clamp(sukunaTargetZ, -28.0, -14.0);
        }
      }

      // Sync remote player or run AI opponent
      if (isOnlinePvp) {
        if (myRole !== "gojo") {
          gojoTargetX = remoteGojoRef.current.x;
          gojoTargetZ = remoteGojoRef.current.z;
        }
        if (myRole !== "sukuna") {
          sukunaTargetX = remoteSukunaRef.current.x;
          sukunaTargetZ = remoteSukunaRef.current.z;
        }
      } else if (phaseRef.current === "boss" && dt > 0) {
        aiCooldown -= dt;
        if (myRole === "gojo" && sukunaStunTimer <= 0) {
          sukunaTargetX = Math.sin(simTime * 0.85) * 4.4;
          if (aiCooldown <= 0) {
            const pick: SukunaTech[] = ["dismantle", "dismantle", "cleave", "worldslash", "fuga"];
            executeCast("sukuna", pick[Math.floor(Math.random() * pick.length)]);
            aiCooldown = 2.0 + Math.random() * 1.1;
          }
        } else if (myRole === "sukuna") {
          gojoTargetX = Math.sin(simTime * 0.78) * 4.0;
          if (aiCooldown <= 0) {
            const pick: GojoTech[] = ["blue", "red", "purple", "infinity", "teleport"];
            executeCast("gojo", pick[Math.floor(Math.random() * pick.length)]);
            aiCooldown = 2.2 + Math.random() * 1.2;
          }
        }
      }

      // Throttled position broadcast (~12 Hz) when online
      if (netStatusRef.current === "connected" && myRole !== "spectator" && now - lastNetMoveRef.current > 85) {
        lastNetMoveRef.current = now;
        const pos = myRole === "gojo" ? { x: gojoTargetX, z: gojoTargetZ } : { x: sukunaTargetX, z: sukunaTargetZ };
        mpClientRef.current?.sendMove(pos.x, pos.z, emoteRef.current);
      }

      gojo.root.position.x = THREE.MathUtils.damp(gojo.root.position.x, gojoTargetX, 10, rawDt);
      gojo.root.position.z = THREE.MathUtils.damp(gojo.root.position.z, gojoTargetZ, 8, rawDt);
      sukuna.root.position.x = THREE.MathUtils.damp(sukuna.root.position.x, sukunaTargetX, 10, rawDt);
      sukuna.root.position.z = THREE.MathUtils.damp(sukuna.root.position.z, sukunaTargetZ, 8, rawDt);

      // Update phase timer & scrolling street
      if (phaseRef.current === "approach" && dt > 0) {
        timeRemRef.current = Math.max(0, timeRemRef.current - dt);
        const progress = 1 - timeRemRef.current / APPROACH_DURATION;
        shrine.position.z = THREE.MathUtils.lerp(-95, -34, progress * progress);
        if (timeRemRef.current <= 0) enterBossPhase();
      }

      const roadSpeed = phaseRef.current === "approach" ? 14.5 : 0;
      scrollOffset += dt * roadSpeed;
      for (let i = 0; i < city.segments.length; i++) {
        const seg = city.segments[i];
        let z =
          ((i - 2) * city.segmentLength + scrollOffset) %
          (city.segmentLength * city.segments.length);
        if (z < -city.segmentLength * 2.5) z += city.segmentLength * city.segments.length;
        if (z > city.segmentLength * 2.5) z -= city.segmentLength * city.segments.length;
        seg.position.z = z;
      }

      // Timers
      if (infinityTimer > 0) infinityTimer = Math.max(0, infinityTimer - dt);
      if (teleportFlash > 0) teleportFlash = Math.max(0, teleportFlash - dt);
      if (sukunaStunTimer > 0) sukunaStunTimer = Math.max(0, sukunaStunTimer - dt);
      if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 1.4);
      if (gojoPoseTimer > 0) {
        gojoPoseTimer -= dt;
        if (gojoPoseTimer <= 0) {
          gojoPoseTech = "idle";
          if (myRole === "gojo") setActiveTech("idle");
        }
      }
      if (sukunaPoseTimer > 0) {
        sukunaPoseTimer -= dt;
        if (sukunaPoseTimer <= 0) {
          sukunaPoseTech = "idle";
          if (myRole === "sukuna") setActiveTech("idle");
        }
      }

      // Hollow Purple charge -> shoot
      const blueMat = gojo.blueOrb.material as THREE.MeshBasicMaterial;
      const redMat = gojo.redOrb.material as THREE.MeshBasicMaterial;
      if (purpleChargeTimer > 0) {
        purpleChargeTimer -= dt;
        const p = 1 - Math.max(0, purpleChargeTimer / 0.6);
        blueMat.opacity = 0.95;
        redMat.opacity = 0.95;
        gojo.blueOrb.position.set(THREE.MathUtils.lerp(-2.2, 0, p), 2.95, 2.2);
        gojo.redOrb.position.set(THREE.MathUtils.lerp(2.2, 0, p), 2.95, 2.2);
        if (purpleChargeTimer <= 0) {
          blueMat.opacity = 0;
          redMat.opacity = 0;
          spawnProjectile("gojo", "purple");
          screenShake = 0.45;
        }
      } else {
        blueMat.opacity = 0;
        redMat.opacity = 0;
      }

      // Unlimited Void Domain Dome
      const vMat = voidDome.material as THREE.MeshBasicMaterial;
      if (voidTimer > 0) {
        voidTimer = Math.max(0, voidTimer - dt);
        voidDome.visible = true;
        voidDome.rotation.y += dt * 0.25;
        vMat.opacity = Math.min(0.88, voidTimer * 0.55);
        if (phaseRef.current === "boss" && dt > 0 && myRole !== "spectator") {
          sukunaHpRef.current = Math.max(0, sukunaHpRef.current - dt * 32);
        }
      } else {
        vMat.opacity = Math.max(0, vMat.opacity - dt * 1.6);
        if (vMat.opacity <= 0.02) voidDome.visible = false;
      }

      // Malevolent Shrine Domain Dome
      const sMat = shrineDome.material as THREE.MeshBasicMaterial;
      if (shrineDomainTimer > 0) {
        shrineDomainTimer = Math.max(0, shrineDomainTimer - dt);
        shrineDome.visible = true;
        sMat.opacity = Math.min(0.45, shrineDomainTimer * 0.3);
        if (phaseRef.current === "boss" && dt > 0) {
          if (Math.random() < dt * 2.2) spawnProjectile("sukuna", "slash");
          if (infinityTimer <= 0) gojoHpRef.current = Math.max(0, gojoHpRef.current - dt * 26);
        }
      } else {
        sMat.opacity = Math.max(0, sMat.opacity - dt * 1.6);
        if (sMat.opacity <= 0.02) shrineDome.visible = false;
      }

      // Gojo face / shield / emotes
      const showSixEyes = voidTimer > 0 || purpleChargeTimer > 0 || gojoPoseTech === "purple" || gojoPoseTech === "red";
      gojo.blindfold.visible = !showSixEyes;
      const gFaceMat = gojo.faceMesh.material as THREE.MeshStandardMaterial;
      const desiredTex = showSixEyes ? gojo.faceSixEyesTex : gojo.faceBlindfoldTex;
      if (gFaceMat.map !== desiredTex) {
        gFaceMat.map = desiredTex;
        gFaceMat.needsUpdate = true;
      }
      (gojo.infinityShield.material as THREE.MeshBasicMaterial).opacity =
        infinityTimer > 0 ? 0.36 + Math.sin(simTime * 10) * 0.08 : teleportFlash > 0 ? 0.65 : 0;

      const animateEmotePose = (rig: typeof gojo | typeof sukuna, em: EmoteMode, baseFloat: number) => {
        if (em === "griddy") {
          rig.root.position.y = 0.2 + Math.abs(Math.sin(simTime * 10)) * 0.38;
          rig.body.rotation.x = 0.34;
          rig.body.rotation.z = Math.sin(simTime * 5) * 0.14;
          rig.leftLeg.rotation.x = Math.sin(simTime * 10) * 0.7;
          rig.rightLeg.rotation.x = -Math.sin(simTime * 10) * 0.7;
          rig.leftArm.rotation.x = -0.8 + Math.sin(simTime * 10) * 0.65;
          rig.rightArm.rotation.x = -0.8 - Math.sin(simTime * 10) * 0.65;
        } else if (em === "dance") {
          rig.root.position.y = 0.22 + Math.abs(Math.sin(simTime * 7.5)) * 0.3;
          rig.body.rotation.x = 0.05;
          rig.body.rotation.z = Math.sin(simTime * 3.8) * 0.2;
          rig.leftArm.rotation.x = -1.7 + Math.sin(simTime * 7.5) * 0.8;
          rig.rightArm.rotation.x = -1.7 - Math.sin(simTime * 7.5) * 0.8;
          rig.leftLeg.rotation.x = Math.sin(simTime * 7.5) * 0.55;
          rig.rightLeg.rotation.x = -Math.sin(simTime * 7.5) * 0.55;
        } else if (em === "float") {
          rig.root.position.y = 2.6 + Math.sin(simTime * 2.2) * 0.35;
          rig.body.rotation.x = -0.12;
          rig.leftArm.rotation.z = -0.8;
          rig.rightArm.rotation.z = 0.8;
          rig.leftLeg.rotation.x = -1.0;
          rig.rightLeg.rotation.x = -1.0;
        } else if (em === "win") {
          rig.root.position.y = baseFloat;
          rig.body.rotation.x = -0.04;
          rig.rightArm.rotation.x = -1.85;
          rig.leftArm.rotation.x = 0.22;
        } else {
          rig.root.position.y = baseFloat;
          rig.body.rotation.x = 0.14;
          rig.body.rotation.z = 0;
          rig.leftLeg.rotation.x = -0.18 + Math.sin(simTime * 1.8) * 0.1;
          rig.rightLeg.rotation.x = 0.22 + Math.cos(simTime * 1.8) * 0.08;
          rig.leftArm.rotation.z = -0.22;
          rig.rightArm.rotation.z = 0.22;
        }
      };

      const gojoEmote = myRole === "gojo" ? emoteRef.current : isOnlinePvp ? remoteGojoRef.current.emote : "none";
      const sukunaEmote = myRole === "sukuna" ? emoteRef.current : isOnlinePvp ? remoteSukunaRef.current.emote : "none";

      animateEmotePose(gojo, gojoEmote, 0.8 + Math.sin(simTime * 2.5) * 0.24);
      animateEmotePose(sukuna, sukunaEmote, 0.15 + Math.sin(simTime * 2.2) * 0.12);
      if (gojoPoseTech === "purple" || gojoPoseTech === "domain") {
        gojo.leftArm.rotation.x = -1.55;
        gojo.rightArm.rotation.x = -1.55;
      }
      if (sukunaPoseTech === "fuga" || sukunaPoseTech === "shrine" || sukunaPoseTech === "worldslash") {
        sukuna.leftArm.rotation.x = -1.5;
        sukuna.rightArm.rotation.x = -1.5;
      }

      gojoLight.position.set(gojo.root.position.x, gojo.root.position.y + 2.8, gojo.root.position.z);
      sukunaLight.intensity = phaseRef.current === "boss" ? 28 : 0;
      sukunaLight.position.set(sukuna.root.position.x, 4.5, sukuna.root.position.z + 2);
      sukuna.slashArcs.forEach((arc, i) => {
        arc.rotation.z = simTime * (2.1 + i * 0.6);
      });
      gojo.auraRings.forEach((ring, idx) => {
        ring.rotation.x = simTime * (0.9 + idx * 0.45);
        ring.rotation.y = simTime * (0.65 - idx * 0.3);
      });
      gojo.orbitDebris.forEach((chunk, idx) => {
        const ang = simTime * (gojoPoseTech === "blue" ? 3.2 : 1.4) + (idx * Math.PI * 2) / gojo.orbitDebris.length;
        chunk.position.set(Math.cos(ang) * 2.6, 1.3 + (idx % 3) * 0.9, Math.sin(ang) * 2.6);
      });

      // First-Person hands match active character
      fpHands.root.visible = viewModeRef.current === "first" && myRole !== "spectator";
      if (fpHands.root.visible) {
        fpHands.setCharacter(myRole === "sukuna" ? "sukuna" : "gojo");
        const em = emoteRef.current;
        fpHands.leftHand.position.y = -0.56 + Math.sin(simTime * (em === "griddy" ? 10 : 3)) * 0.08;
        fpHands.rightHand.position.y = -0.56 + Math.cos(simTime * (em === "griddy" ? 10 : 3)) * 0.08;
      }

      // Runners animate (never harmed by Gojo!) + cartoon OOF & respawn
      for (let i = 0; i < runners.length; i++) {
        const r = runners[i];
        if (!r.alive) {
          r.respawnTimer -= dt;
          if (r.respawnTimer <= 0) {
            r.alive = true;
            r.root.visible = true;
            r.spawnShieldTimer = 2.0;
          }
          continue;
        }
        (r.spawnRing.material as THREE.MeshBasicMaterial).opacity =
          r.spawnShieldTimer > 0 ? Math.max(0, r.spawnShieldTimer * 0.45) : 0;
        if (r.spawnShieldTimer > 0) r.spawnShieldTimer -= dt;

        const t = simTime * r.freq + r.phase;
        if (phaseRef.current === "boss") {
          const sideX = i % 2 === 0 ? -8.4 : 8.4;
          const crowdZ = -14 + (i % 5) * 4.5;
          r.root.position.x = THREE.MathUtils.damp(r.root.position.x, sideX, 3.0, rawDt);
          r.root.position.z = THREE.MathUtils.damp(r.root.position.z, crowdZ, 3.0, rawDt);
          r.root.rotation.y = sideX < 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
          r.root.position.y = Math.abs(Math.sin(t * 0.55)) * 0.32;
          r.leftArm.rotation.x = -2.4 + Math.sin(t * 0.7) * 0.35;
          r.rightArm.rotation.x = -2.4 + Math.cos(t * 0.7) * 0.35;
        } else {
          r.root.rotation.y = Math.PI;
          r.root.position.y = Math.abs(Math.sin(t)) * 0.4;
          r.root.position.x = THREE.MathUtils.clamp(r.laneX + Math.sin(simTime * 2 + r.phase) * 0.55, -4.6, 4.6);
          r.root.position.z = r.baseZ + Math.sin(simTime * 1.4 + r.phase) * 1.0;
          r.leftLeg.rotation.x = Math.sin(t) * 1.05;
          r.rightLeg.rotation.x = -Math.sin(t) * 1.05;
          r.leftArm.rotation.x = -2.6 + Math.sin(t * 1.2) * 0.5;
          r.rightArm.rotation.x = -2.6 + Math.cos(t * 1.25) * 0.5;
          r.head.rotation.y = Math.sin(simTime * 1.9 + r.phase) * 1.15;
        }
      }

      // Projectiles & collisions
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.age += dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.kind === "slash") p.mesh.rotation.z += dt * 4.5;
        else if (p.kind !== "worldslash") p.mesh.scale.setScalar(1 + p.age * 0.2);

        if (!p.hitTarget && phaseRef.current === "boss") {
          if (p.owner === "gojo" && p.mesh.position.distanceTo(sukuna.root.position) < 4.5) {
            p.hitTarget = true;
            applyDamage("sukuna", p.damage, "gojo");
            screenShake = p.kind === "purple" ? 0.55 : 0.22;
          } else if (p.owner === "sukuna") {
            if (Math.hypot(p.mesh.position.x - gojo.root.position.x, p.mesh.position.z - gojo.root.position.z) < 2.5) {
              p.hitTarget = true;
              const blocked = infinityTimer > 0 && p.kind !== "worldslash";
              applyDamage("gojo", blocked ? 8 : p.damage, "sukuna");
              p.age = p.maxAge;
              if (!blocked) screenShake = 0.28;
            } else {
              for (const r of runners) {
                if (!r.alive || r.spawnShieldTimer > 0) continue;
                if (Math.hypot(p.mesh.position.x - r.root.position.x, p.mesh.position.z - r.root.position.z) < 1.35) {
                  spawnCartoonOof(r);
                  break;
                }
              }
            }
          }
        }

        if (p.age >= p.maxAge) {
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          projectiles.splice(i, 1);
        }
      }

      // Check victory/defeat in solo mode
      if (phaseRef.current === "boss") {
        if (sukunaHpRef.current <= 0) {
          phaseRef.current = "victory";
          setPhase("victory");
          setBannerText("GOJO WINS — SUKUNA DEFEATED!");
        } else if (gojoHpRef.current <= 0) {
          phaseRef.current = "defeat";
          setPhase("defeat");
          setBannerText("SUKUNA WINS — KING OF CURSES!");
        }
      }

      // Bouncing cartoon OOF blocks
      for (let i = debrisPieces.length - 1; i >= 0; i--) {
        const d = debrisPieces[i];
        d.life -= dt;
        d.vy -= 18 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        if (d.mesh.position.y < 0.32) {
          d.mesh.position.y = 0.32;
          d.vy *= -0.45;
        }
        d.mesh.rotation.x += dt * 6;
        if (d.life <= 0) {
          scene.remove(d.mesh);
          (d.mesh.material as THREE.Material).dispose();
          debrisPieces.splice(i, 1);
        }
      }

      // Dust & speed lines
      for (let i = 0; i < city.dustMesh.count; i++) {
        const owner = runners[i % runners.length];
        if (!owner.alive || phaseRef.current === "boss") _dummy.scale.setScalar(0.001);
        else {
          const age = (simTime * 3.8 + i * 0.27) % 1.0;
          _dummy.position.set(owner.root.position.x + ((i % 3) - 1) * 0.35, 0.22 + age * 0.9, owner.root.position.z + 0.6 + age * 2.5);
          _dummy.scale.setScalar(Math.max(0.01, Math.sin(age * Math.PI) * 0.7));
        }
        _dummy.updateMatrix();
        city.dustMesh.setMatrixAt(i, _dummy.matrix);
      }
      city.dustMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < city.speedLines.count; i++) {
        if (phaseRef.current !== "approach") _dummy.scale.setScalar(0.001);
        else {
          const side = i % 2 === 0 ? -1 : 1;
          const lz = ((i * 3.7 + simTime * 22) % 44) - 24;
          _dummy.position.set(side * (5.2 + (i % 5) * 1.1), 0.8 + (i % 6) * 0.9, lz);
          _dummy.scale.set(1, 1, 1);
        }
        _dummy.updateMatrix();
        city.speedLines.setMatrixAt(i, _dummy.matrix);
      }
      city.speedLines.instanceMatrix.needsUpdate = true;

      // Camera for Gojo OR Sukuna, in 1st Person OR 3rd Person
      const vm = viewModeRef.current;
      const shakeX = screenShake > 0 ? Math.sin(simTime * 48) * screenShake : 0;
      const shakeY = screenShake > 0 ? Math.cos(simTime * 42) * screenShake : 0;

      if (vm === "first" && myRole !== "spectator") {
        if (myRole === "sukuna") {
          camera.position.set(sukuna.root.position.x + shakeX, sukuna.root.position.y + 4.8 + shakeY, sukuna.root.position.z + 0.7);
          _targetVec.set(gojo.root.position.x, gojo.root.position.y + 2.6, gojo.root.position.z);
        } else {
          camera.position.set(gojo.root.position.x + shakeX, gojo.root.position.y + 4.05 + shakeY, gojo.root.position.z - 0.55);
          _targetVec.set(
            phaseRef.current === "boss" ? sukuna.root.position.x : gojo.root.position.x * 0.6,
            phaseRef.current === "boss" ? 3.8 : 2.6,
            phaseRef.current === "boss" ? sukuna.root.position.z : gojo.root.position.z - 16
          );
        }
        camera.lookAt(_targetVec);
        controls.target.copy(_targetVec);
      } else if (vm === "third") {
        if (myRole === "sukuna") {
          _vec3.set(sukuna.root.position.x * 0.75 + shakeX, 6.8 + shakeY, sukuna.root.position.z - 11.5);
          _targetVec.set(gojo.root.position.x * 0.4, 3.0, gojo.root.position.z);
        } else {
          _vec3.set(gojo.root.position.x * 0.75 + shakeX, 6.2 + shakeY, gojo.root.position.z + (phaseRef.current === "boss" ? 11.5 : 9.8));
          _targetVec.set(phaseRef.current === "boss" ? sukuna.root.position.x * 0.45 : gojo.root.position.x * 0.5, 3.2, phaseRef.current === "boss" ? -12 : -7);
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3.x, 5.5, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3.y, 5.5, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3.z, 5.5, rawDt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetVec.x, 5.5, rawDt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetVec.y, 5.5, rawDt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetVec.z, 5.5, rawDt);
        controls.update();
      } else {
        controls.update();
      }

      if (now - lastUiSyncRef.current > 125) {
        lastUiSyncRef.current = now;
        setTimeRemaining(timeRemRef.current);
        setGojoHp(Math.round(gojoHpRef.current));
        setSukunaHp(Math.round(sukunaHpRef.current));
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      controls.dispose();
      envTex.dispose();
      sharedBoxGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      audioRef.current?.disable();
    };
  }, []);

  const gojoPct = Math.max(0, Math.min(100, (gojoHp / GOJO_MAX_HP) * 100));
  const sukunaPct = Math.max(0, Math.min(100, (sukunaHp / SUKUNA_MAX_HP) * 100));
  const progressPct = Math.max(0, Math.min(100, ((APPROACH_DURATION - timeRemaining) / APPROACH_DURATION) * 100));
  const activeSkills = role === "sukuna" ? SUKUNA_SKILLS : GOJO_SKILLS;

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#162038] select-none">
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0f172a] text-slate-100 p-6">
          <p className="text-sm text-slate-300">{webglError}</p>
        </div>
      )}

      {/* Dual Fighter Health Bars + Timer */}
      <div className="fixed top-3 left-3 right-3 z-20 flex items-start justify-between gap-3 pointer-events-none">
        <div className={`w-[33%] max-w-[290px] bg-[#0f172a]/92 rounded-lg p-2.5 border ${role === "gojo" ? "border-sky-400" : "border-sky-400/35"}`}>
          <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
            <span>Gojo {role === "gojo" ? "(You)" : ""}</span>
            <span className="font-mono tabular-nums text-sky-300">{gojoHp}/{GOJO_MAX_HP}</span>
          </div>
          <div className="h-2.5 bg-slate-800 rounded overflow-hidden">
            <div className="h-full bg-gradient-to-r from-sky-500 to-indigo-400 transition-all duration-150" style={{ width: `${gojoPct}%` }} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1 pointer-events-auto">
          <div className="px-3 py-1 rounded-lg bg-[#0f172a]/92 border border-white/15 text-center">
            <div className="text-[11px] font-semibold text-slate-100 whitespace-nowrap">
              {phase === "approach"
                ? `To Sukuna · ${formatTimer(timeRemaining)}`
                : phase === "boss"
                  ? opponentConnected ? "LIVE PvP" : "Boss Fight"
                  : phase === "victory" ? "Gojo Wins" : "Sukuna Wins"}
            </div>
            {phase === "approach" && (
              <div className="mt-1 h-1 w-28 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-red-500 transition-all duration-200" style={{ width: `${progressPct}%` }} />
              </div>
            )}
          </div>
          <div className="px-2.5 py-0.5 rounded bg-white text-slate-900 border border-slate-900 text-[10.5px] font-bold shadow max-w-[250px] truncate">
            {bannerText}
          </div>
        </div>

        <div className={`w-[33%] max-w-[290px] bg-[#0f172a]/92 rounded-lg p-2.5 border ${role === "sukuna" ? "border-red-400" : "border-red-400/35"}`}>
          <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
            <span className="font-mono tabular-nums text-red-300">{sukunaHp}/{SUKUNA_MAX_HP}</span>
            <span>{role === "sukuna" ? "(You) " : ""}Sukuna</span>
          </div>
          <div className="h-2.5 bg-slate-800 rounded overflow-hidden flex justify-end">
            <div className="h-full bg-gradient-to-l from-red-500 to-rose-700 transition-all duration-150" style={{ width: `${sukunaPct}%` }} />
          </div>
        </div>
      </div>

      {/* Top-right compact utility buttons (Role Swap + Online Lobby + Domain Seas) */}
      <div className="fixed top-[84px] right-3 z-20 flex flex-wrap justify-end items-center gap-1.5">
        <button
          type="button"
          onClick={() => switchRole(role === "gojo" ? "sukuna" : "gojo")}
          className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
            role === "sukuna"
              ? "bg-red-600 border-red-400 text-white hover:bg-red-500"
              : "bg-sky-600 border-sky-400 text-white hover:bg-sky-500"
          }`}
        >
          {role === "sukuna" ? "Switch to Gojo" : "Become Sukuna"}
        </button>

        <button
          type="button"
          onClick={() => setMpOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0f172a]/92 border border-white/20 text-[11px] font-medium text-white hover:bg-[#1e293b] cursor-pointer whitespace-nowrap"
        >
          {netStatus === "connected" ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Users className="w-3.5 h-3.5 text-slate-300" />
          )}
          {netStatus === "connected" ? `Online ${connectedCount}/2` : "Online PvP"}
        </button>

        {oofCount > 0 && (
          <div className="px-2 py-1 rounded bg-[#0f172a]/85 border border-white/15 text-[10.5px] font-mono tabular-nums text-emerald-300">
            Respawns {oofCount}
          </div>
        )}

        {onBackToDomainSeas && (
          <button
            type="button"
            onClick={onBackToDomainSeas}
            className="px-2.5 py-1 rounded bg-[#0f172a]/85 border border-sky-400/50 text-[11px] font-medium text-sky-200 hover:bg-[#1e293b] cursor-pointer"
          >
            Domain Seas
          </button>
        )}
      </div>

      {/* Collapsible Online Multiplayer Panel */}
      {mpOpen && (
        <div className="fixed top-[122px] right-3 z-30 w-72 bg-[#0f172a]/96 border border-white/20 rounded-xl p-4 text-slate-100 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-white">Online Multiplayer Room</h3>
            <span className="text-[10.5px] font-mono text-slate-300">
              {netStatus === "connected" ? "Connected" : netStatus === "connecting" ? "Joining..." : "Offline"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10.5px] text-slate-400">Room Code</span>
              <input
                type="text"
                value={roomCode}
                maxLength={8}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-900 border border-white/15 rounded text-white focus:outline-none focus:border-sky-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-slate-400">Your Name</span>
              <input
                type="text"
                value={playerName}
                maxLength={18}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-white/15 rounded text-white focus:outline-none focus:border-sky-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {netStatus !== "connected" ? (
              <button
                type="button"
                onClick={() => connectOnline()}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5" />
                Join / Host Room
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? "Copied" : "Invite Link"}
                </button>
                <button
                  type="button"
                  onClick={disconnectOnline}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-slate-800 border border-white/15 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  Leave
                </button>
              </>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Share your invite link with a friend—one plays <span className="text-sky-300 font-medium">Gojo</span> and the other plays <span className="text-red-300 font-medium">Sukuna</span> live!
          </p>
        </div>
      )}

      {/* Victory / Defeat Overlay */}
      {(phase === "victory" || phase === "defeat") && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/70 p-4">
          <div className="bg-[#0f172a] border border-white/20 rounded-xl p-6 max-w-sm w-full text-center space-y-4 text-white">
            <h2 className="text-2xl font-bold" style={{ fontFamily: "var(--font-display)" }}>
              {phase === "victory" ? "Gojo Wins!" : "Sukuna Wins!"}
            </h2>
            <p className="text-sm text-slate-300">
              {phase === "victory"
                ? "Unlimited Void and Hollow Purple overwhelmed the King of Curses."
                : "Malevolent Shrine and Fuga claimed the battlefield."}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => resetBattle(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-slate-900 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Full Chase
              </button>
              <button
                type="button"
                onClick={() => resetBattle(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Rematch [=]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Hotbar mapped to 1/2/3/4/5/6/7/8/9/0/-/= */}
      <div
        className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-20 transition-transform duration-200 max-w-[min(1080px,97vw)] ${
          dockCollapsed ? "translate-y-[calc(100%+18px)]" : "translate-y-0"
        }`}
      >
        {!dockCollapsed && (
          <div className="flex justify-center mb-1">
            <button
              type="button"
              onClick={() => setDockCollapsed(true)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0f172a]/92 border border-white/15 text-[10.5px] font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              <ChevronDown className="w-3 h-3" />
              Hide Hotbar
            </button>
          </div>
        )}

        <div className="flex flex-col gap-1.5 px-3 py-2 rounded-xl bg-[#0f172a]/94 border border-white/15 text-slate-100 shadow-2xl">
          {/* Row 1: Techniques 1–6 + Emotes 7–0 */}
          <div className="flex flex-wrap items-center justify-center gap-1">
            {activeSkills.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => queueLocalTechnique(t.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${t.cls} ${
                  activeTech === t.id ? "ring-2 ring-white" : ""
                }`}
              >
                <span className="font-mono text-[10px] opacity-80 mr-1">{t.key}</span>
                {t.label}
              </button>
            ))}

            <span className="h-4 w-px bg-white/15 mx-0.5 hidden sm:block" aria-hidden="true" />

            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => triggerEmote(em.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  emote === em.id
                    ? "bg-amber-400 border-amber-300 text-slate-950"
                    : "bg-white/10 border-white/15 text-slate-100 hover:bg-white/20"
                }`}
              >
                <span className="font-mono text-[10px] opacity-75 mr-1">{em.key}</span>
                {role === "sukuna" ? em.sukunaLabel : em.label}
              </button>
            ))}
          </div>

          {/* Row 2: Utility keys (-, =) + Pause + Audio */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={toggleFirstThird}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium cursor-pointer whitespace-nowrap ${
                viewMode === "first"
                  ? "bg-sky-500 border-sky-400 text-slate-950"
                  : "bg-white/10 border-white/15 text-slate-100 hover:bg-white/20"
              }`}
            >
              <span className="font-mono text-[10px] opacity-80">-</span>
              <Eye className="w-3 h-3" />
              {viewMode === "first" ? "1st Person" : "3rd Person"}
            </button>

            <button
              type="button"
              onClick={() => (phase === "approach" ? skipToBoss() : resetBattle(true))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/90 hover:bg-red-600 text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              <span className="font-mono text-[10px] opacity-85">=</span>
              <FastForward className="w-3 h-3" />
              {phase === "approach" ? "Skip to Boss" : "Rematch"}
            </button>

            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-slate-900 hover:bg-slate-100 font-semibold cursor-pointer whitespace-nowrap"
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {playing ? "Pause" : "Play"}
            </button>

            <button
              type="button"
              onClick={toggleSound}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                soundOn
                  ? "bg-emerald-600 border-emerald-500 text-white"
                  : "bg-transparent border-white/20 text-slate-200 hover:bg-white/10"
              }`}
            >
              {soundOn ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
              {soundOn ? "On" : "Audio"}
            </button>
          </div>
        </div>
      </div>

      {dockCollapsed && (
        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#0f172a]/92 border border-white/15 text-xs font-medium text-slate-100 hover:bg-[#1e293b] cursor-pointer"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          Show Hotbar
        </button>
      )}
    </div>
  );
};
