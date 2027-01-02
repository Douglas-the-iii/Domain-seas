import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DomainSeasAudio } from "./audio";
import {
  computeBaseDamage,
  computeMaxHp,
  computeMoveSpeed,
  getCharacterById,
  getIslandById,
  ISLANDS,
} from "./data";
import { DomainSeasMultiplayerClient } from "./multiplayer";
import type {
  EngineSnapshot,
  FloatingDamage,
  IslandDef,
  NearbyInteractable,
  PlayerSave,
  RemotePlayerSnapshot,
} from "./types";
import {
  buildIslandGroup,
  type CharacterRig,
  createCharacterRig,
  createCloudLayer,
  createNameSprite,
  createOceanMesh,
  createSailBoat,
  createSkyDome,
  getIslandLandmarks,
  isInsideCraterLocal,
  sampleIslandHeightLocal,
  SEA_LEVEL,
} from "./worldBuilder";

interface NpcEntity {
  id: number;
  islandId: number;
  rig: CharacterRig;
  hp: number;
  maxHp: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  alive: boolean;
  respawnTimer: number;
  attackCd: number;
  hitFlash: number;
  isBoss: boolean;
  patrolPhase: number;
  provoked: boolean;
  deaggroTimer: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  damage: number;
  color: string;
  radius: number;
  hitIds: Set<number>;
}

interface EffectEntity {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface FloaterInternal {
  id: number;
  text: string;
  color: string;
  wx: number;
  wy: number;
  wz: number;
  age: number;
  maxAge: number;
}

export interface EngineCallbacks {
  getSave: () => PlayerSave;
  onSnapshot: (snap: EngineSnapshot) => void;
  onNpcDefeated: (island: IslandDef, isBoss: boolean) => void;
  onIslandEntered: (islandId: number) => void;
  onInteract: (kind: NonNullable<NearbyInteractable>["kind"]) => void;
  onToast: (msg: string, tone?: "info" | "good" | "warn") => void;
  onRemotePlayersUpdate: (players: RemotePlayerSnapshot[]) => void;
  onChatReceived: (fromName: string, text: string, alignment: "good" | "evil") => void;
}

export class DomainSeasEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: DomainSeasAudio;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private oceanMat!: THREE.ShaderMaterial;
  private oceanMesh!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private cloudLayer!: THREE.Group;
  private dirLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.Fog;
  private pmrem!: THREE.PMREMGenerator;
  private envTex!: THREE.Texture;

  private islandGroups: Map<number, THREE.Group> = new Map();
  private playerRig!: CharacterRig;
  private boatMesh!: THREE.Group;
  private domainDome!: THREE.Mesh;
  private domainTimer = 0;

  private npcs: NpcEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private effects: EffectEntity[] = [];
  private floaters: FloaterInternal[] = [];
  private nextFloaterId = 1;
  private nextNpcId = 1;

  // Player state
  private px = 0;
  private py = 2.2;
  private pz = 28;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pRotY = 0;
  private grounded = true;
  private jumpsLeft = 2;
  private hp = 200;
  private maxHp = 200;
  private inBoat = false;
  private inCrater = false;
  private currentIslandId = 1;
  private attackFlash = 0;
  private screenShake = 0;
  private walkPhase = 0;

  // Camera
  private firstPerson = false;
  private camYaw = 0;
  private camPitch = 0.34;
  private camDist = 14;
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Cooldowns
  private techCds: [number, number, number, number] = [0, 0, 0, 0];
  private meleeCd = 0;
  private weaponCd = 0;
  private dashCd = 0;
  private regenDelay = 0;

  // Input
  private keys = new Set<string>();
  private paused = false;
  private disposed = false;
  private isSoftwareGl = false;
  private frameId: number | null = null;
  private lastFrameMs = 0;
  private simTime = 0;
  private snapAccum = 0;
  private netSyncAccum = 0;
  private currentNearby: NearbyInteractable = null;

  // Multiplayer
  public mp: DomainSeasMultiplayerClient;
  private remoteRigs = new Map<string, { rig: CharacterRig; boat: THREE.Group; data: RemotePlayerSnapshot }>();
  private myNetId: string | null = null;

  // Reusable scratch math (zero per-frame allocation)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _proj = new THREE.Vector3();
  private readonly _skyCol = new THREE.Color();
  private readonly _fogCol = new THREE.Color();

  constructor(container: HTMLElement, audio: DomainSeasAudio, callbacks: EngineCallbacks) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    this.mp = new DomainSeasMultiplayerClient({
      onStatus: () => {},
      onWelcome: (id) => {
        this.myNetId = id;
      },
      onPlayersSync: (players) => {
        this.syncRemotePlayers(players);
        this.callbacks.onRemotePlayersUpdate(players);
      },
      onPlayerLeft: (id) => this.removeRemotePlayer(id),
      onBossDamage: (islandId, dmg) => {
        const boss = this.npcs.find((n) => n.isBoss && n.islandId === islandId && n.alive);
        if (!boss) return;
        boss.hp = Math.max(0, boss.hp - dmg);
        boss.hitFlash = 0.2;
        if (boss.hp <= 0) this.handleNpcKilled(boss);
      },
      onPvpHit: (targetId, dmg, fromName) => {
        const save = this.callbacks.getSave();
        if (!save.pvpEnabled) return;
        if (targetId && this.myNetId && targetId !== this.myNetId) return;
        this.hp = Math.max(10, this.hp - dmg);
        this.screenShake = 0.25;
        this.pushFloater(`-${Math.round(dmg)} (${fromName})`, "#FB7185", this.px, this.py + 4.4, this.pz);
      },
      onChat: (fromName, text, alignment) => this.callbacks.onChatReceived(fromName, text, alignment),
    });

    this.initScene();
    this.spawnInitialPlayer();
    this.attachEvents();
    this.lastFrameMs = performance.now();
    this.loop();
  }

  private initScene() {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const gpuStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : "";
    this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(gpuStr);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#38BDF8");
    this.fog = new THREE.Fog("#BAE6FD", 90, 520);
    this.scene.fog = this.fog;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.3, 1400);

    // Rich sunlit anime-sea lighting
    this.hemiLight = new THREE.HemisphereLight("#E0F2FE", "#1E3A5F", 1.15);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight("#FFF7ED", 2.15);
    this.dirLight.position.set(140, 220, 120);
    if (!this.isSoftwareGl) {
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.shadow.camera.near = 20;
      this.dirLight.shadow.camera.far = 550;
      const d = 120;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
    }
    this.scene.add(this.dirLight);

    const rimLight = new THREE.DirectionalLight("#60A5FA", 0.7);
    rimLight.position.set(-160, 80, -140);
    this.scene.add(rimLight);

    // Atmospheric Gradient Sky Dome + Sun + Drifting Clouds
    const sky = createSkyDome();
    this.skyMat = sky.material;
    this.scene.add(sky.mesh);

    this.cloudLayer = createCloudLayer();
    this.scene.add(this.cloudLayer);

    // Upgraded Realistic GLSL Ocean
    const ocean = createOceanMesh();
    this.oceanMesh = ocean.mesh;
    this.oceanMat = ocean.material;
    this.scene.add(this.oceanMesh);

    // Build all 10 islands across the open sea
    for (const isl of ISLANDS) {
      const grp = buildIslandGroup(isl);
      this.islandGroups.set(isl.id, grp);
      this.scene.add(grp);
      this.spawnIslandNpcs(isl);
    }

    // Domain Expansion sphere dome centered on caster
    this.domainDome = new THREE.Mesh(
      new THREE.SphereGeometry(28, 28, 20),
      new THREE.MeshBasicMaterial({
        color: "#6366F1",
        transparent: true,
        opacity: 0.24,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.domainDome.visible = false;
    this.scene.add(this.domainDome);

    // Sailboat mesh
    this.boatMesh = createSailBoat();
    this.boatMesh.visible = false;
    this.scene.add(this.boatMesh);
  }

  private spawnInitialPlayer() {
    const save = this.callbacks.getSave();
    this.currentIslandId = save.currentIslandId || 1;
    const isl = getIslandById(this.currentIslandId);
    const lm = getIslandLandmarks(isl);

    this.playerRig = createCharacterRig(save.eatenCharId, save.equippedWeaponId, save.equippedAccessoryId);
    this.scene.add(this.playerRig.root);

    this.px = lm.spawn.x;
    this.py = lm.spawn.y + 0.5;
    this.pz = lm.spawn.z;
    this.maxHp = computeMaxHp(save);
    this.hp = this.maxHp;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
  }

  private spawnIslandNpcs(island: IslandDef) {
    // 6 patrolling regular NPCs
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + 0.4;
      const dist = 20 + (i % 2) * 9;
      let lx = Math.cos(angle) * dist;
      let lz = Math.sin(angle) * dist;
      // Push away from mountain center
      const mDist = Math.hypot(lx - island.mountainOffset.x, lz - island.mountainOffset.z);
      if (mDist < island.mountainRadius + 2) {
        lx = -island.mountainOffset.x * 0.65 + (i - 2) * 5;
        lz = 4 + (i % 2) * 8;
      }
      const wx = island.worldX + lx;
      const wz = island.worldZ + lz;
      const wy = sampleIslandHeightLocal(island, lx, lz);

      const rig = createCharacterRig("ino", null, null, `${island.npcName} Lv.${island.minLevel}`, 1.0);
      rig.body.material = new THREE.MeshStandardMaterial({ color: island.npcColor, roughness: 0.45 });
      rig.root.position.set(wx, wy, wz);
      this.scene.add(rig.root);

      this.npcs.push({
        id: this.nextNpcId++,
        islandId: island.id,
        rig,
        hp: island.npcMaxHp,
        maxHp: island.npcMaxHp,
        homeX: wx,
        homeZ: wz,
        vx: 0,
        vz: 0,
        alive: true,
        respawnTimer: 0,
        attackCd: 1.5,
        hitFlash: 0,
        isBoss: false,
        patrolPhase: i * 1.15,
        provoked: false,
        deaggroTimer: 0,
      });
    }

    // Island Boss (Sukuna Heian Form on Island 10!)
    const lm = getIslandLandmarks(island);
    const bossScale = island.isFinalBoss ? 1.85 : 1.5;
    const bossCharId = island.isFinalBoss ? "heian-sukuna-locked" : "mahito";
    const bossRig = createCharacterRig(
      bossCharId,
      island.isFinalBoss ? "kamutoke" : "split-soul",
      island.isFinalBoss ? "sovereign-halo" : null,
      `${island.isFinalBoss ? "👑 FINAL BOSS: " : "BOSS: "}${island.bossName} (Lv.${island.bossLevel})`,
      bossScale
    );
    bossRig.body.material = new THREE.MeshStandardMaterial({
      color: island.bossColor,
      emissive: island.bossAccent,
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    const by = sampleIslandHeightLocal(island, lm.boss.x - island.worldX, lm.boss.z - island.worldZ);
    bossRig.root.position.set(lm.boss.x, Math.max(2.0, by), lm.boss.z);
    this.scene.add(bossRig.root);

    this.npcs.push({
      id: this.nextNpcId++,
      islandId: island.id,
      rig: bossRig,
      hp: island.bossMaxHp,
      maxHp: island.bossMaxHp,
      homeX: lm.boss.x,
      homeZ: lm.boss.z,
      vx: 0,
      vz: 0,
      alive: true,
      respawnTimer: 0,
      attackCd: 2.0,
      hitFlash: 0,
      isBoss: true,
      patrolPhase: 0,
      provoked: false,
      deaggroTimer: 0,
    });
  }

  public refreshPlayerLook() {
    const save = this.callbacks.getSave();
    this.playerRig.updateLook(save.eatenCharId, save.equippedWeaponId, save.equippedAccessoryId);
    const newMax = computeMaxHp(save);
    if (newMax > this.maxHp) this.hp += newMax - this.maxHp;
    this.maxHp = newMax;
    this.hp = Math.min(this.hp, this.maxHp);
  }

  public teleportToIsland(islandId: number) {
    const isl = getIslandById(islandId);
    const lm = getIslandLandmarks(isl);
    this.inBoat = false;
    this.boatMesh.visible = false;
    this.currentIslandId = isl.id;
    this.px = lm.spawn.x;
    this.py = lm.spawn.y + 1.0;
    this.pz = lm.spawn.z;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.inCrater = false;
    this.callbacks.onIslandEntered(isl.id);
    this.callbacks.onToast(`Arrived at ${isl.name} (Lv. ${isl.minLevel}–${isl.bossLevel})`, "info");
  }

  public teleportToCraterTop() {
    const isl = getIslandById(this.currentIslandId);
    this.inBoat = false;
    this.boatMesh.visible = false;
    const rimX = isl.worldX + isl.mountainOffset.x + isl.craterRadius * 1.15;
    const rimZ = isl.worldZ + isl.mountainOffset.z;
    this.px = rimX;
    this.pz = rimZ;
    this.py = 2.0 + isl.mountainHeight + 2.2;
    this.pvy = 0;
    this.callbacks.onToast("Climbed to the crater rim! Jump down inside for the Secret Merchant.", "info");
  }

  public toggleBoat() {
    const isl = getIslandById(this.currentIslandId);
    const lm = getIslandLandmarks(isl);
    if (this.inBoat) {
      this.inBoat = false;
      this.boatMesh.visible = false;
      this.pvy = 7;
      this.callbacks.onToast("Disembarked sailboat.", "info");
      return;
    }
    this.inBoat = true;
    this.boatMesh.visible = true;
    // Place boat right in front of the nearest shoreline if inland
    const dist = Math.hypot(this.px - isl.worldX, this.pz - isl.worldZ);
    if (dist < isl.radius - 4) {
      this.px = lm.dock.x;
      this.pz = lm.dock.z + 10;
    }
    this.py = SEA_LEVEL + 0.5;
    this.callbacks.onToast("Sailing! Use WASD to sail across the sea to other islands.", "info");
  }

  public toggleFirstPerson() {
    this.firstPerson = !this.firstPerson;
    this.playerRig.root.visible = !this.firstPerson;
  }

  public setPaused(p: boolean) {
    this.paused = p;
  }

  public triggerTechnique(slotIdx: 0 | 1 | 2 | 3) {
    if (this.paused || this.inBoat) return;
    if (this.techCds[slotIdx] > 0) return;

    const save = this.callbacks.getSave();
    const ch = getCharacterById(save.eatenCharId);
    const tech = ch.techniques[slotIdx];
    if (!tech) return;

    this.techCds[slotIdx] = tech.cooldown;
    this.attackFlash = 1.0;
    this.audio.playTechnique(tech.kind);
    const dmg = Math.round(computeBaseDamage(save) * tech.damageMult);

    const fwdX = -Math.sin(this.pRotY);
    const fwdZ = -Math.cos(this.pRotY);

    if (tech.kind === "heal") {
      const healAmt = Math.round(this.maxHp * 0.28);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.spawnRing(this.px, this.py + 1.5, this.pz, tech.color, 1, 9, 0.6);
      this.pushFloater(`+${healAmt} HP`, "#4ADE80", this.px, this.py + 4.4, this.pz);
      return;
    }

    if (tech.kind === "dash") {
      this.pvx += fwdX * 36;
      this.pvz += fwdZ * 36;
      this.spawnRing(this.px, this.py + 1.5, this.pz, tech.color, 1, 8, 0.45);
      this.damageRadius(this.px + fwdX * 6, this.pz + fwdZ * 6, 10, dmg, tech.color);
      return;
    }

    if (tech.kind === "domain") {
      this.domainTimer = 4.5;
      (this.domainDome.material as THREE.MeshBasicMaterial).color.set(tech.color);
      this.domainDome.position.set(this.px, this.py + 1, this.pz);
      this.domainDome.visible = true;
      this.screenShake = 0.45;
      this.callbacks.onToast(`DOMAIN EXPANSION: ${tech.name}!`, "good");
      this.damageRadius(this.px, this.pz, tech.range, dmg, tech.color);
      this.spawnRing(this.px, this.py + 1.5, this.pz, tech.color, 2, tech.range, 0.9);
      return;
    }

    if (tech.kind === "aoe") {
      this.screenShake = 0.28;
      this.spawnRing(this.px, this.py + 1.3, this.pz, tech.color, 1.5, tech.range * 0.85, 0.55);
      this.damageRadius(this.px, this.pz, tech.range * 0.85, dmg, tech.color);
      return;
    }

    // Bolt or Slash projectile
    const isSlash = tech.kind === "slash";
    const geo = isSlash
      ? new THREE.BoxGeometry(4.2, 0.45, 1.1)
      : new THREE.SphereGeometry(1.15, 14, 12);
    const mat = new THREE.MeshBasicMaterial({ color: tech.color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(this.px + fwdX * 2, this.py + 2.3, this.pz + fwdZ * 2);
    mesh.rotation.y = this.pRotY;
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      vx: fwdX * (isSlash ? 34 : 42),
      vy: 0,
      vz: fwdZ * (isSlash ? 34 : 42),
      age: 0,
      maxAge: tech.range / 36,
      damage: dmg,
      color: tech.color,
      radius: isSlash ? 3.8 : 2.6,
      hitIds: new Set(),
    });
  }

  public triggerMelee() {
    if (this.paused || this.inBoat || this.meleeCd > 0) return;
    this.meleeCd = 0.36;
    this.attackFlash = 0.7;
    this.audio.playPunch();
    const save = this.callbacks.getSave();
    const dmg = computeBaseDamage(save);
    const fwdX = -Math.sin(this.pRotY);
    const fwdZ = -Math.cos(this.pRotY);
    this.damageRadius(this.px + fwdX * 3.5, this.pz + fwdZ * 3.5, 6.2, dmg, "#F8FAFC");
    this.spawnRing(this.px + fwdX * 3.2, this.py + 2.0, this.pz + fwdZ * 3.2, "#E2E8F0", 0.5, 3.8, 0.22);
  }

  public triggerWeaponStrike() {
    if (this.paused || this.inBoat || this.weaponCd > 0) return;
    this.weaponCd = 1.4;
    this.attackFlash = 1.0;
    this.audio.playSlash();
    const save = this.callbacks.getSave();
    const dmg = Math.round(computeBaseDamage(save) * 1.45);
    const fwdX = -Math.sin(this.pRotY);
    const fwdZ = -Math.cos(this.pRotY);
    this.damageRadius(this.px + fwdX * 4.5, this.pz + fwdZ * 4.5, 8.2, dmg, "#FDE047");
    this.spawnRing(this.px + fwdX * 4.2, this.py + 2.0, this.pz + fwdZ * 4.2, "#FDE047", 0.8, 6.5, 0.3);
  }

  public triggerDash() {
    if (this.paused || this.dashCd > 0) return;
    this.dashCd = 1.6;
    this.audio.playTechnique("dash");
    const fwdX = -Math.sin(this.pRotY);
    const fwdZ = -Math.cos(this.pRotY);
    this.pvx += fwdX * (this.inBoat ? 22 : 34);
    this.pvz += fwdZ * (this.inBoat ? 22 : 34);
    this.spawnRing(this.px, this.py + 1.2, this.pz, "#38BDF8", 0.7, 5.5, 0.32);
  }

  public interactNearest() {
    if (!this.currentNearby) return;
    if (this.currentNearby.kind === "dock") {
      this.toggleBoat();
      return;
    }
    this.callbacks.onInteract(this.currentNearby.kind);
  }

  private damageRadius(cx: number, cz: number, radius: number, dmg: number, color: string) {
    const save = this.callbacks.getSave();
    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      const dist = Math.hypot(npc.rig.root.position.x - cx, npc.rig.root.position.z - cz);
      if (dist <= radius + (npc.isBoss ? 2.5 : 0.8)) {
        this.applyNpcHit(npc, dmg, color);
      }
    }
    // Optional PvP ONLY if both players turned PvP ON!
    if (save.pvpEnabled) {
      for (const [id, remote] of this.remoteRigs) {
        if (!remote.data.pvpEnabled) continue;
        const dist = Math.hypot(remote.data.x - cx, remote.data.z - cz);
        if (dist <= radius + 1.4) {
          this.mp.sendPvpHit(id, Math.round(dmg * 0.45), save.name);
          this.pushFloater(`${Math.round(dmg * 0.45)} PvP`, "#FB7185", remote.data.x, remote.data.y + 4.4, remote.data.z);
        }
      }
    }
  }

  private applyNpcHit(npc: NpcEntity, dmg: number, color: string) {
    const save = this.callbacks.getSave();
    const isl = getIslandById(npc.islandId);

    // Boss level gate: warn players if below boss level (still deals chip dmg so they can feel it)
    const underLeveled = npc.isBoss && save.level < isl.bossLevel;
    const finalDmg = underLeveled ? Math.max(8, Math.round(dmg * 0.25)) : dmg;

    npc.hp = Math.max(0, npc.hp - finalDmg);
    npc.hitFlash = 0.16;
    npc.provoked = true;
    npc.deaggroTimer = 14;
    this.pushFloater(
      underLeveled ? `${finalDmg} (Lv.${isl.bossLevel}+!)` : `${finalDmg}`,
      underLeveled ? "#FBBF24" : color,
      npc.rig.root.position.x,
      npc.rig.root.position.y + (npc.isBoss ? 6.2 : 4.2),
      npc.rig.root.position.z
    );

    if (npc.isBoss) {
      this.mp.sendBossHit(npc.islandId, finalDmg, save.name);
    }

    if (npc.hp <= 0) {
      this.handleNpcKilled(npc);
    }
  }

  private handleNpcKilled(npc: NpcEntity) {
    if (!npc.alive) return;
    npc.alive = false;
    npc.provoked = false;
    npc.deaggroTimer = 0;
    npc.rig.root.visible = false;
    npc.respawnTimer = npc.isBoss ? 22 : 7;
    const isl = getIslandById(npc.islandId);
    this.spawnRing(
      npc.rig.root.position.x,
      npc.rig.root.position.y + 1.5,
      npc.rig.root.position.z,
      npc.isBoss ? "#FACC15" : "#A855F7",
      1.2,
      npc.isBoss ? 14 : 6,
      0.7
    );
    this.callbacks.onNpcDefeated(isl, npc.isBoss);
  }

  private spawnRing(x: number, y: number, z: number, color: string, startScale: number, endScale: number, maxAge: number) {
    const geo = new THREE.TorusGeometry(1, 0.12, 8, 24);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.effects.push({ mesh, age: 0, maxAge, startScale, endScale });
  }

  private pushFloater(text: string, color: string, wx: number, wy: number, wz: number) {
    if (this.floaters.length > 24) this.floaters.shift();
    this.floaters.push({
      id: this.nextFloaterId++,
      text,
      color,
      wx,
      wy,
      wz,
      age: 0,
      maxAge: 1.05,
    });
  }

  private syncRemotePlayers(players: RemotePlayerSnapshot[]) {
    const seen = new Set<string>();
    for (const p of players) {
      if (this.myNetId && p.id === this.myNetId) continue;
      seen.add(p.id);
      let entry = this.remoteRigs.get(p.id);
      if (!entry) {
        const tag = `${p.pvpEnabled ? "[PvP] " : ""}${p.name} (Lv.${p.level})`;
        const rig = createCharacterRig(p.charId, p.weaponId, p.accessoryId, tag, 1.0);
        const boat = createSailBoat();
        boat.visible = p.inBoat;
        this.scene.add(rig.root);
        this.scene.add(boat);
        entry = { rig, boat, data: p };
        this.remoteRigs.set(p.id, entry);
      } else {
        if (
          entry.data.charId !== p.charId ||
          entry.data.weaponId !== p.weaponId ||
          entry.data.accessoryId !== p.accessoryId
        ) {
          entry.rig.updateLook(p.charId, p.weaponId, p.accessoryId);
        }
        if (entry.data.name !== p.name || entry.data.level !== p.level || entry.data.pvpEnabled !== p.pvpEnabled) {
          if (entry.rig.nameSprite) {
            entry.rig.root.remove(entry.rig.nameSprite);
            entry.rig.nameSprite.material.map?.dispose();
            entry.rig.nameSprite.material.dispose();
          }
          const tag = `${p.pvpEnabled ? "[PvP] " : ""}${p.name} (Lv.${p.level})`;
          const sp = createNameSprite(tag, p.pvpEnabled ? "#FB7185" : p.alignment === "evil" ? "#C084FC" : "#38BDF8");
          sp.position.set(0, 5.1, 0);
          entry.rig.nameSprite = sp;
          entry.rig.root.add(sp);
        }
        entry.data = p;
      }
      entry.rig.root.position.set(p.x, p.y, p.z);
      entry.rig.root.rotation.y = p.rotY;
      entry.boat.visible = p.inBoat;
      entry.boat.position.set(p.x, SEA_LEVEL + 0.25, p.z);
      entry.boat.rotation.y = p.rotY;
    }

    for (const [id] of this.remoteRigs) {
      if (!seen.has(id)) this.removeRemotePlayer(id);
    }
  }

  private removeRemotePlayer(id: string) {
    const entry = this.remoteRigs.get(id);
    if (!entry) return;
    this.scene.remove(entry.rig.root);
    this.scene.remove(entry.boat);
    this.remoteRigs.delete(id);
  }

  private sampleWorldHeight(wx: number, wz: number): { height: number; island: IslandDef | null } {
    for (const isl of ISLANDS) {
      const lx = wx - isl.worldX;
      const lz = wz - isl.worldZ;
      if (Math.hypot(lx, lz) <= isl.radius + 9) {
        return { height: sampleIslandHeightLocal(isl, lx, lz), island: isl };
      }
    }
    return { height: -3.5, island: null };
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    if (!this.paused) {
      this.step(dt);
    }
    this.render();

    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.loop, 55);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.requestAnimationFrame(this.loop);
    }
  };

  private step(dt: number) {
    this.simTime += dt;
    this.oceanMat.uniforms.uTime.value = this.simTime;

    // Cooldowns
    for (let i = 0; i < 4; i++) this.techCds[i] = Math.max(0, this.techCds[i] - dt);
    this.meleeCd = Math.max(0, this.meleeCd - dt);
    this.weaponCd = Math.max(0, this.weaponCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.attackFlash = Math.max(0, this.attackFlash - dt * 3);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.1);

    // Passive HP regen out of combat
    this.regenDelay = Math.max(0, this.regenDelay - dt);
    if (this.regenDelay <= 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.04 * dt);
    }

    // Domain expansion dome pulse
    if (this.domainTimer > 0) {
      this.domainTimer -= dt;
      this.domainDome.rotation.y += dt * 0.5;
      if (this.domainTimer <= 0) this.domainDome.visible = false;
    }

    // Movement input relative to camera yaw
    const save = this.callbacks.getSave();
    const moveSpeed = this.inBoat ? 42 : computeMoveSpeed(save);
    let inX = 0;
    let inZ = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) inZ -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) inZ += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) inX -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) inX += 1;

    const hasInput = inX !== 0 || inZ !== 0;
    if (hasInput) {
      const len = Math.hypot(inX, inZ);
      inX /= len;
      inZ /= len;
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      const moveX = inX * cos + inZ * sin;
      const moveZ = -inX * sin + inZ * cos;
      this.pvx = THREE.MathUtils.lerp(this.pvx, moveX * moveSpeed, Math.min(1, dt * 10));
      this.pvz = THREE.MathUtils.lerp(this.pvz, moveZ * moveSpeed, Math.min(1, dt * 10));
      this.pRotY = Math.atan2(-moveX, -moveZ);
      this.walkPhase += dt * (this.inBoat ? 4 : 11);
    } else {
      this.pvx *= Math.pow(0.06, dt);
      this.pvz *= Math.pow(0.06, dt);
    }

    const nextX = THREE.MathUtils.clamp(this.px + this.pvx * dt, -620, 620);
    const nextZ = THREE.MathUtils.clamp(this.pz + this.pvz * dt, -620, 620);
    const sample = this.sampleWorldHeight(nextX, nextZ);

    if (this.inBoat) {
      this.px = nextX;
      this.pz = nextZ;
      this.py = SEA_LEVEL + 0.55 + Math.sin(this.simTime * 2.5) * 0.25;
      this.boatMesh.position.set(this.px, SEA_LEVEL + 0.15 + Math.sin(this.simTime * 2.5) * 0.22, this.pz);
      this.boatMesh.rotation.y = this.pRotY;
      // Auto-disembark message if beaching
      if (sample.island && sample.height > 1.2) {
        this.inBoat = false;
        this.boatMesh.visible = false;
        this.py = sample.height + 0.4;
        this.callbacks.onToast(`Landed on ${sample.island.name}!`, "info");
      }
    } else {
      // Climbing generous mountain slopes + double jump!
      this.pvy -= 36 * dt;
      this.px = nextX;
      this.pz = nextZ;
      this.py += this.pvy * dt;

      const floorY = Math.max(SEA_LEVEL - 0.15, sample.height);
      if (this.py <= floorY) {
        this.py = floorY;
        this.pvy = 0;
        this.grounded = true;
        this.jumpsLeft = 2;
      } else if (this.py - floorY < 1.1 && this.pvy <= 0) {
        this.py = floorY;
        this.pvy = 0;
        this.grounded = true;
        this.jumpsLeft = 2;
      } else {
        this.grounded = false;
      }

      // Swimming push-up in water
      if (this.py <= SEA_LEVEL + 0.05 && sample.height < SEA_LEVEL) {
        this.py = SEA_LEVEL + 0.1;
        this.pvy = 0;
        this.jumpsLeft = 2;
      }
    }

    // Track current island and blend sky/fog smoothly
    if (sample.island && sample.island.id !== this.currentIslandId) {
      this.currentIslandId = sample.island.id;
      this.callbacks.onIslandEntered(sample.island.id);
    }
    const activeIsl = getIslandById(this.currentIslandId);
    this._skyCol.set(activeIsl.skyTop);
    this._fogCol.set(activeIsl.skyFog);
    (this.scene.background as THREE.Color).lerp(this._skyCol, dt * 1.4);
    this.fog.color.lerp(this._fogCol, dt * 1.4);
    this.skyMat.uniforms.uTopColor.value.lerp(this._skyCol, dt * 1.4);
    this.skyMat.uniforms.uHorizonColor.value.lerp(this._fogCol, dt * 1.4);
    this.oceanMat.uniforms.uFogColor.value.copy(this.fog.color);
    this.oceanMat.uniforms.uSkyColor.value.copy(this.fog.color);
    this.cloudLayer.rotation.y += dt * 0.008;

    // Check if player jumped inside the Mountain Crater pit!
    const wasInCrater = this.inCrater;
    this.inCrater = Boolean(
      sample.island &&
        isInsideCraterLocal(sample.island, this.px - sample.island.worldX, this.pz - sample.island.worldZ, this.py)
    );
    if (this.inCrater && !wasInCrater) {
      this.callbacks.onToast("You found the Secret Crater Merchant! Press [G] to trade.", "good");
    }

    // Update player character animation
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pRotY;
    const moving = Math.hypot(this.pvx, this.pvz) > 1.2 && !this.inBoat;
    this.playerRig.leftLeg.rotation.x = moving ? Math.sin(this.walkPhase) * 0.7 : 0;
    this.playerRig.rightLeg.rotation.x = moving ? -Math.sin(this.walkPhase) * 0.7 : 0;
    this.playerRig.leftArm.rotation.x = moving ? -Math.sin(this.walkPhase) * 0.65 : 0;
    this.playerRig.rightArm.rotation.x = this.attackFlash > 0.1 ? -1.4 : moving ? Math.sin(this.walkPhase) * 0.65 : 0;
    this.playerRig.auraRing.rotation.z += dt * 1.6;

    // Detect nearby interactable NPC / Dock / Crater Merchant
    const lm = getIslandLandmarks(activeIsl);
    this.currentNearby = null;
    if (this.inCrater || Math.hypot(this.px - lm.crater.x, this.pz - lm.crater.z) < 7.5 && Math.abs(this.py - lm.crater.y) < 6) {
      this.currentNearby = { kind: "crater", label: "Crater Merchant — Rare Good Chars, Weapons & Accessories [G]" };
    } else if (Math.hypot(this.px - lm.quest.x, this.pz - lm.quest.z) < 6.8) {
      this.currentNearby = { kind: "quest", label: "Quest Giver — Take 5 or 10 NPC Quest [G]" };
    } else if (Math.hypot(this.px - lm.shop.x, this.pz - lm.shop.z) < 6.8) {
      this.currentNearby = { kind: "shop", label: "Shop & Spin Wheel — Buy/Spin Characters [G]" };
    } else if (Math.hypot(this.px - lm.exchange.x, this.pz - lm.exchange.z) < 6.5) {
      this.currentNearby = { kind: "exchange", label: "Character Exchange — Donate for Douglas [G]" };
    } else if (Math.hypot(this.px - lm.dock.x, this.pz - lm.dock.z) < 9.5) {
      this.currentNearby = { kind: "dock", label: this.inBoat ? "Dock Sailboat [B / G]" : "Sail Boat Across Islands [B / G]" };
    }

    // Update NPCs & Bosses
    for (const npc of this.npcs) {
      if (!npc.alive) {
        npc.respawnTimer -= dt;
        if (npc.respawnTimer <= 0) {
          npc.alive = true;
          npc.hp = npc.maxHp;
          npc.rig.root.visible = true;
        }
        continue;
      }
      if (npc.islandId !== this.currentIslandId) continue;

      npc.hitFlash = Math.max(0, npc.hitFlash - dt);
      const nx = npc.rig.root.position.x;
      const nz = npc.rig.root.position.z;
      const dPlayer = Math.hypot(this.px - nx, this.pz - nz);

      // NPCs stay neutral and will NOT chase or attack unless the player attacks them first!
      const leashRange = npc.isBoss ? 36 : 30;
      if (npc.provoked) {
        if (this.inBoat || dPlayer > leashRange) {
          npc.deaggroTimer -= dt;
        } else {
          npc.deaggroTimer = 14;
        }
        if (npc.deaggroTimer <= 0) {
          npc.provoked = false;
        }
      }

      if (npc.provoked && !this.inBoat && dPlayer < leashRange) {
        const dirX = (this.px - nx) / Math.max(0.01, dPlayer);
        const dirZ = (this.pz - nz) / Math.max(0.01, dPlayer);
        const sp = npc.isBoss ? 8.2 : 6.4;
        if (dPlayer > (npc.isBoss ? 4.5 : 3.2)) {
          npc.rig.root.position.x += dirX * sp * dt;
          npc.rig.root.position.z += dirZ * sp * dt;
        }
        npc.rig.root.rotation.y = Math.atan2(-dirX, -dirZ);
        const swing = Math.sin(this.simTime * 11 + npc.id) * 0.65;
        npc.rig.leftLeg.rotation.x = swing;
        npc.rig.rightLeg.rotation.x = -swing;
        npc.rig.leftArm.rotation.x = -swing;
        npc.rig.rightArm.rotation.x = swing;

        (npc.rig.auraRing.material as THREE.MeshBasicMaterial).color.set("#EF4444");
        (npc.rig.auraRing.material as THREE.MeshBasicMaterial).opacity = 0.72;

        npc.attackCd -= dt;
        if (npc.attackCd <= 0 && dPlayer < (npc.isBoss ? 6.2 : 4.2)) {
          npc.attackCd = npc.isBoss ? 1.35 : 1.55;
          const enemyDmg = npc.isBoss ? 18 + activeIsl.bossLevel * 0.95 : 8 + activeIsl.minLevel * 0.55;
          this.hp = Math.max(0, this.hp - enemyDmg);
          this.regenDelay = 4.0;
          this.screenShake = Math.max(this.screenShake, npc.isBoss ? 0.22 : 0.1);
          this.pushFloater(`-${Math.round(enemyDmg)}`, "#EF4444", this.px, this.py + 4.3, this.pz);
          if (this.hp <= 0) {
            // Safe respawn back at harbor and de-aggro all NPCs cleanly
            this.hp = this.maxHp;
            this.px = lm.spawn.x;
            this.py = lm.spawn.y + 1;
            this.pz = lm.spawn.z;
            for (const other of this.npcs) {
              other.provoked = false;
              other.deaggroTimer = 0;
            }
            this.callbacks.onToast("Knocked out! Respawned safely at the island harbor.", "warn");
          }
        }
      } else {
        // Calm idle patrol near home position — slowly regenerates HP when left alone
        npc.patrolPhase += dt * 0.55;
        const tx = npc.homeX + Math.cos(npc.patrolPhase) * 4.5;
        const tz = npc.homeZ + Math.sin(npc.patrolPhase) * 4.5;
        const dx = tx - nx;
        const dz = tz - nz;
        npc.rig.root.position.x = THREE.MathUtils.lerp(nx, tx, dt * 1.4);
        npc.rig.root.position.z = THREE.MathUtils.lerp(nz, tz, dt * 1.4);
        if (Math.hypot(dx, dz) > 0.25) {
          npc.rig.root.rotation.y = Math.atan2(-dx, -dz);
        }
        const gentleSwing = Math.sin(this.simTime * 4.2 + npc.id) * 0.28;
        npc.rig.leftLeg.rotation.x = gentleSwing;
        npc.rig.rightLeg.rotation.x = -gentleSwing;
        npc.rig.leftArm.rotation.x = -gentleSwing * 0.7;
        npc.rig.rightArm.rotation.x = gentleSwing * 0.7;

        (npc.rig.auraRing.material as THREE.MeshBasicMaterial).color.set(
          npc.isBoss ? activeIsl.bossAccent : activeIsl.accentColor
        );
        (npc.rig.auraRing.material as THREE.MeshBasicMaterial).opacity = npc.isBoss ? 0.5 : 0.26;
        if (npc.hp < npc.maxHp) {
          npc.hp = Math.min(npc.maxHp, npc.hp + npc.maxHp * 0.08 * dt);
        }
      }

      const nh = sampleIslandHeightLocal(
        activeIsl,
        npc.rig.root.position.x - activeIsl.worldX,
        npc.rig.root.position.z - activeIsl.worldZ
      );
      npc.rig.root.position.y = Math.max(2.0, nh);
      npc.rig.auraRing.rotation.z += dt * (npc.provoked ? 3.2 : npc.isBoss ? 2.0 : 0.9);
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      for (const npc of this.npcs) {
        if (!npc.alive || p.hitIds.has(npc.id)) continue;
        const dist = Math.hypot(
          npc.rig.root.position.x - p.mesh.position.x,
          npc.rig.root.position.z - p.mesh.position.z
        );
        if (dist < p.radius + (npc.isBoss ? 2.4 : 0.9)) {
          p.hitIds.add(npc.id);
          this.applyNpcHit(npc, p.damage, p.color);
          this.spawnRing(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, p.color, 0.6, 4.8, 0.3);
        }
      }
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Update ring effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const t = Math.min(1, e.age / e.maxAge);
      e.mesh.scale.setScalar(THREE.MathUtils.lerp(e.startScale, e.endScale, t));
      (e.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      if (e.age >= e.maxAge) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        (e.mesh.material as THREE.Material).dispose();
        this.effects.splice(i, 1);
      }
    }

    // Update floaters
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      f.wy += dt * 3.2;
      if (f.age >= f.maxAge) this.floaters.splice(i, 1);
    }

    // Follow sunlight shadow frustum around player island
    this.dirLight.position.set(this.px + 90, 180, this.pz + 80);
    this.dirLight.target.position.set(this.px, 0, this.pz);
    this.dirLight.target.updateMatrixWorld();

    // Update Camera (1st Person or Smooth Orbit 3rd Person)
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 1.4 : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 1.4 : 0;
    if (this.firstPerson) {
      this.camera.position.set(this.px + shakeX, this.py + 3.6 + shakeY, this.pz);
      this._v1.set(
        this.px - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 20,
        this.py + 3.6 - Math.sin(this.camPitch) * 20,
        this.pz - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 20
      );
      this.camera.lookAt(this._v1);
    } else {
      const dist = this.inBoat ? this.camDist + 10 : this.camDist;
      const cx = this.px + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
      const cz = this.pz + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
      const cy = Math.max(SEA_LEVEL + 2.2, this.py + 3.2 + Math.sin(this.camPitch) * dist);
      this._v2.set(cx + shakeX, cy + shakeY, cz);
      this.camera.position.lerp(this._v2, Math.min(1, dt * 10));
      this._v3.set(this.px, this.py + 2.4, this.pz);
      this.camera.lookAt(this._v3);
    }

    // Multiplayer sync (~10 Hz)
    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.1) {
      this.netSyncAccum = 0;
      if (save.alignment) {
        this.mp.sendState({
          name: save.name,
          alignment: save.alignment,
          level: save.level,
          islandId: this.currentIslandId,
          charId: save.eatenCharId,
          weaponId: save.equippedWeaponId,
          accessoryId: save.equippedAccessoryId,
          pvpEnabled: save.pvpEnabled,
          freeRoam: save.freeRoamUnlocked,
          x: this.px,
          y: this.py,
          z: this.pz,
          rotY: this.pRotY,
          inBoat: this.inBoat,
          hp: this.hp,
          maxHp: this.maxHp,
          attackFlash: this.attackFlash,
        });
      }
    }

    // Snapshot to React UI (~15 Hz)
    this.snapAccum += dt;
    if (this.snapAccum >= 0.066) {
      this.snapAccum = 0;
      const boss = this.npcs.find((n) => n.isBoss && n.islandId === this.currentIslandId && n.alive);
      const bossNear =
        boss && Math.hypot(boss.rig.root.position.x - this.px, boss.rig.root.position.z - this.pz) < 34;

      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      const projFloaters: FloatingDamage[] = [];
      for (const f of this.floaters) {
        this._proj.set(f.wx, f.wy, f.wz).project(this.camera);
        if (this._proj.z >= -1 && this._proj.z <= 1) {
          projFloaters.push({
            id: f.id,
            text: f.text,
            color: f.color,
            screenX: (this._proj.x * 0.5 + 0.5) * w,
            screenY: (-this._proj.y * 0.5 + 0.5) * h,
            life: 1 - f.age / f.maxAge,
          });
        }
      }

      this.callbacks.onSnapshot({
        hp: Math.round(this.hp),
        maxHp: Math.round(this.maxHp),
        x: Math.round(this.px),
        y: Math.round(this.py),
        z: Math.round(this.pz),
        inBoat: this.inBoat,
        inCrater: this.inCrater,
        firstPerson: this.firstPerson,
        nearby: this.currentNearby,
        bossActive: Boolean(bossNear),
        bossName: activeIsl.bossName,
        bossHp: boss ? Math.round(boss.hp) : 0,
        bossMaxHp: activeIsl.bossMaxHp,
        bossLevel: activeIsl.bossLevel,
        cooldowns: [...this.techCds] as [number, number, number, number],
        dashCooldown: this.dashCd,
        weaponCooldown: this.weaponCd,
        islandId: this.currentIslandId,
        fpsNotice: this.isSoftwareGl ? "Compat Render" : "",
        floaters: projFloaters,
      });
    }
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    this.keys.add(e.code);

    if (e.code === "Space" && !this.inBoat && this.jumpsLeft > 0) {
      e.preventDefault();
      this.pvy = this.jumpsLeft === 2 ? 17.5 : 16.5;
      this.jumpsLeft--;
      this.grounded = false;
      this.audio.playJump();
    } else if (e.code === "Digit1") this.triggerTechnique(0);
    else if (e.code === "Digit2") this.triggerTechnique(1);
    else if (e.code === "Digit3") this.triggerTechnique(2);
    else if (e.code === "Digit4") this.triggerTechnique(3);
    else if (e.code === "KeyF") this.triggerMelee();
    else if (e.code === "KeyE") this.triggerWeaponStrike();
    else if (e.code === "KeyQ" || e.code === "ShiftLeft") this.triggerDash();
    else if (e.code === "KeyB") this.toggleBoat();
    else if (e.code === "KeyG") this.interactNearest();
    else if (e.code === "Minus") this.toggleFirstPerson();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.target !== this.renderer.domElement) return;
    if (e.button === 2 || e.button === 1) {
      this.dragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 0) {
      this.dragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.triggerMelee();
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.camYaw -= dx * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, -0.25, 1.15);
  };

  private onMouseUp = () => {
    this.dragging = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (e.target !== this.renderer.domElement) return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.014, 7, 36);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onResize = () => {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private attachEvents() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("resize", this.onResize);
    this.renderer.domElement.addEventListener("mousedown", this.onMouseDown);
    this.renderer.domElement.addEventListener("wheel", this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener("contextmenu", this.onContextMenu);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
  }

  public dispose() {
    this.disposed = true;
    this.mp.disconnect();
    if (this.frameId !== null) {
      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    }
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("resize", this.onResize);
    this.renderer.domElement.removeEventListener("mousedown", this.onMouseDown);
    this.renderer.domElement.removeEventListener("wheel", this.onWheel);
    this.renderer.domElement.removeEventListener("contextmenu", this.onContextMenu);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.envTex?.dispose();
    this.pmrem?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
