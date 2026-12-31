import * as THREE from "three";
import { createDomainTexture, createFaceTexture } from "./textures";

export interface RobloxRunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  spawnRing: THREE.Mesh;
  laneX: number;
  baseZ: number;
  phase: number;
  freq: number;
  panicFactor: number;
  label: string;
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
}

export interface GojoRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  blindfold: THREE.Mesh;
  faceMesh: THREE.Mesh;
  faceBlindfoldTex: THREE.CanvasTexture;
  faceSixEyesTex: THREE.CanvasTexture;
  infinityShield: THREE.Mesh;
  auraRings: THREE.Mesh[];
  blueOrb: THREE.Mesh;
  redOrb: THREE.Mesh;
  purpleOrb: THREE.Mesh;
  shockwave: THREE.Mesh;
  orbitDebris: THREE.Mesh[];
}

export interface SukunaRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  auraRing: THREE.Mesh;
  slashArcs: THREE.Mesh[];
}

export interface FirstPersonHandsRig {
  root: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
}

export interface RunnerSpec {
  label: string;
  skin: string;
  torso: string;
  legs: string;
  leftArm?: string;
  rightArm?: string;
  face: "panic" | "scream" | "sweat";
  hat: "none" | "bacon" | "hardhat" | "beanie" | "cap" | "blonde" | "headband" | "office" | "tuft";
  hatColor?: string;
  accessory?: "none" | "tie" | "backpack" | "vest" | "briefcase";
  laneX: number;
  baseZ: number;
  freq: number;
  panicFactor: number;
}

export const RUNNER_SPECS: RunnerSpec[] = [
  { label: "Noob", skin: "#facc15", torso: "#2563eb", legs: "#65a30d", face: "scream", hat: "none", laneX: -1.1, baseZ: -5.4, freq: 15.2, panicFactor: 1.25 },
  { label: "Bacon", skin: "#fde68a", torso: "#1d4ed8", legs: "#1e293b", face: "panic", hat: "bacon", hatColor: "#6d3b1d", laneX: 1.9, baseZ: -6.1, freq: 14.5, panicFactor: 1.15 },
  { label: "Builder", skin: "#f5d0a9", torso: "#ea580c", legs: "#334155", face: "sweat", hat: "hardhat", hatColor: "#facc15", accessory: "vest", laneX: -3.2, baseZ: -7.5, freq: 13.8, panicFactor: 1.0 },
  { label: "Skater", skin: "#e0b690", torso: "#0d9488", legs: "#1f2937", face: "panic", hat: "beanie", hatColor: "#ef4444", laneX: 3.4, baseZ: -7.2, freq: 16.0, panicFactor: 1.2 },
  { label: "Office", skin: "#f3cfb3", torso: "#1e293b", legs: "#0f172a", face: "scream", hat: "office", hatColor: "#3b2314", accessory: "briefcase", laneX: 0.4, baseZ: -8.9, freq: 14.1, panicFactor: 1.1 },
  { label: "Guest", skin: "#f8fafc", torso: "#18181b", legs: "#27272a", face: "panic", hat: "cap", hatColor: "#dc2626", laneX: -2.1, baseZ: -9.8, freq: 15.6, panicFactor: 1.18 },
  { label: "Student", skin: "#f6d2b8", torso: "#f1f5f9", legs: "#1e3a8a", face: "sweat", hat: "tuft", hatColor: "#1f2937", accessory: "backpack", laneX: 2.5, baseZ: -10.1, freq: 15.0, panicFactor: 1.08 },
  { label: "Blonde", skin: "#fce1c5", torso: "#ec4899", legs: "#312e81", face: "scream", hat: "blonde", hatColor: "#eab308", laneX: -4.2, baseZ: -11.0, freq: 16.3, panicFactor: 1.22 },
  { label: "Fighter", skin: "#d6a47e", torso: "#334155", legs: "#0f172a", face: "panic", hat: "headband", hatColor: "#dc2626", laneX: 4.5, baseZ: -11.6, freq: 14.9, panicFactor: 1.05 },
];

function createHeadWithFace(
  skinHex: string,
  faceTex: THREE.CanvasTexture,
  skinMat: THREE.MeshStandardMaterial
): { headGroup: THREE.Group; faceMesh: THREE.Mesh } {
  const headGroup = new THREE.Group();

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.9, 0.92), skinMat);
  headMesh.position.y = 0.45;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.14, 12), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.36,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.84), faceMat);
  faceMesh.position.set(0, 0.45, 0.464);
  headGroup.add(faceMesh);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.42, metalness: 0.0 })
  );
  cap.position.y = 0.92;
  headGroup.add(cap);

  return { headGroup, faceMesh };
}

function addRunnerHat(headGroup: THREE.Group, spec: RunnerSpec) {
  const mat = new THREE.MeshStandardMaterial({
    color: spec.hatColor || "#3b2314",
    roughness: 0.72,
    metalness: 0.05,
  });

  if (spec.hat === "bacon") {
    for (let i = 0; i < 6; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.96), mat);
      strip.position.set(-0.38 + i * 0.15, 0.88 + (i % 2) * 0.06, -0.04);
      strip.rotation.z = (i - 2.5) * 0.14;
      strip.rotation.x = -0.18;
      strip.castShadow = true;
      headGroup.add(strip);
    }
  } else if (spec.hat === "hardhat") {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mat
    );
    dome.position.y = 0.74;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.08, 12), mat);
    brim.position.set(0, 0.74, 0.06);
    headGroup.add(dome, brim);
  } else if (spec.hat === "beanie") {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 1.0), mat);
    dome.position.y = 0.84;
    const cuff = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.18, 1.04),
      new THREE.MeshStandardMaterial({ color: "#991b1b", roughness: 0.82 })
    );
    cuff.position.y = 0.7;
    headGroup.add(dome, cuff);
  } else if (spec.hat === "cap") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.34, 0.98), mat);
    top.position.y = 0.84;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.52), mat);
    visor.position.set(0, 0.7, 0.56);
    headGroup.add(top, visor);
  } else if (spec.hat === "blonde") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 1.04), mat);
    top.position.y = 0.86;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.96), mat);
    sideL.position.set(-0.48, 0.52, -0.04);
    const sideR = sideL.clone();
    sideR.position.x = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.82, 0.24), mat);
    back.position.set(0, 0.52, -0.46);
    headGroup.add(top, sideL, sideR, back);
  } else if (spec.hat === "headband") {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.98), mat);
    band.position.y = 0.72;
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.08), mat);
    tailL.position.set(-0.18, 0.52, -0.58);
    tailL.rotation.x = 0.65;
    tailL.rotation.z = 0.25;
    const tailR = tailL.clone();
    tailR.position.x = 0.18;
    tailR.rotation.z = -0.25;
    headGroup.add(band, tailL, tailR);
  } else if (spec.hat === "office" || spec.hat === "tuft") {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, 1.0), mat);
    hair.position.y = 0.84;
    const part = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.45), mat);
    part.position.set(0.22, 0.96, 0.2);
    part.rotation.z = -0.22;
    headGroup.add(hair, part);
  }
}

export function createRunnerRig(spec: RunnerSpec, maxAnisotropy: number, idx: number): RobloxRunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.38, metalness: 0.04 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: spec.torso, roughness: 0.72, metalness: 0.04 });
  const legMat = new THREE.MeshStandardMaterial({ color: spec.legs, roughness: 0.78, metalness: 0.05 });

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.36, 1.5, 0);
  const leftLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), legMat);
  leftLegMesh.position.y = -0.75;
  leftLegMesh.castShadow = true;
  leftLeg.add(leftLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.36, 1.5, 0);
  const rightLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), legMat);
  rightLegMesh.position.y = -0.75;
  rightLegMesh.castShadow = true;
  rightLeg.add(rightLegMesh);

  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.5, 0.78), torsoMat);
  torsoMesh.position.y = 2.25;
  torsoMesh.castShadow = true;
  body.add(torsoMesh);

  if (spec.accessory === "vest") {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.18, 0.82),
      new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.25, metalness: 0.55 })
    );
    band.position.y = 2.02;
    body.add(band);
  } else if (spec.accessory === "backpack") {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.0, 0.44),
      new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.8 })
    );
    pack.position.set(0, 2.3, -0.56);
    body.add(pack);
  }

  const leftArm = new THREE.Group();
  leftArm.position.set(-1.05, 2.86, 0);
  const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.48, 0.68), skinMat);
  leftArmMesh.position.y = -0.6;
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(1.05, 2.86, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.48, 0.68), skinMat);
  rightArmMesh.position.y = -0.6;
  rightArmMesh.castShadow = true;
  rightArm.add(rightArmMesh);

  if (spec.accessory === "briefcase") {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.72, 0.96),
      new THREE.MeshStandardMaterial({ color: "#451a03", roughness: 0.45, metalness: 0.25 })
    );
    caseMesh.position.set(0, -1.45, 0.18);
    rightArm.add(caseMesh);
  }

  const faceTex = createFaceTexture(spec.skin, spec.face, maxAnisotropy);
  const { headGroup } = createHeadWithFace(spec.skin, faceTex, skinMat);
  headGroup.position.set(0, 3.0, 0);
  addRunnerHat(headGroup, spec);

  // Glowing green Roblox respawn forcefield ring
  const spawnRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.08, 8, 28),
    new THREE.MeshBasicMaterial({ color: "#22c55e", transparent: true, opacity: 0.0, depthWrite: false })
  );
  spawnRing.rotation.x = Math.PI / 2;
  spawnRing.position.y = 0.25;
  root.add(spawnRing);

  body.add(leftLeg, rightLeg, leftArm, rightArm, headGroup);

  root.rotation.y = Math.PI;
  root.position.set(spec.laneX, 0, spec.baseZ);

  return {
    root,
    body,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    spawnRing,
    laneX: spec.laneX,
    baseZ: spec.baseZ,
    phase: idx * 1.15,
    freq: spec.freq,
    panicFactor: spec.panicFactor,
    label: spec.label,
    alive: true,
    respawnTimer: 0,
    spawnShieldTimer: 0,
  };
}

export function createGojoRig(maxAnisotropy: number): GojoRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(1.22);

  const uniformMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.62, metalness: 0.18 });
  const collarTrimMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.45, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.25, metalness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#fde8d7", roughness: 0.38, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.42,
    metalness: 0.08,
    emissive: "#bae6fd",
    emissiveIntensity: 0.12,
  });

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.36, 1.5, 0);
  const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), uniformMat);
  lLegMesh.position.y = -0.75;
  lLegMesh.castShadow = true;
  leftLeg.add(lLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.36, 1.5, 0);
  const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), uniformMat);
  rLegMesh.position.y = -0.75;
  rLegMesh.castShadow = true;
  rightLeg.add(rLegMesh);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.52, 0.82), uniformMat);
  torso.position.y = 2.26;
  torso.castShadow = true;
  body.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.92), collarTrimMat);
  collar.position.set(0, 3.04, 0);
  body.add(collar);

  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), goldMat);
  button.rotation.x = Math.PI / 2;
  button.position.set(0, 2.86, 0.44);
  body.add(button);

  const leftArm = new THREE.Group();
  leftArm.position.set(-1.08, 2.88, 0);
  const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.48, 0.68), uniformMat);
  lArmMesh.position.y = -0.6;
  lArmMesh.castShadow = true;
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.56), skinMat);
  lHand.position.y = -1.24;
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(1.08, 2.88, 0);
  const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.48, 0.68), uniformMat);
  rArmMesh.position.y = -0.6;
  rArmMesh.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.56), skinMat);
  rHand.position.y = -1.24;
  rightArm.add(rArmMesh, rHand);

  const faceBlindfoldTex = createFaceTexture("#fde8d7", "gojo-blindfold", maxAnisotropy);
  const faceSixEyesTex = createFaceTexture("#fde8d7", "gojo-six-eyes", maxAnisotropy);
  const { headGroup, faceMesh } = createHeadWithFace("#fde8d7", faceBlindfoldTex, skinMat);
  headGroup.position.set(0, 3.04, 0);

  const blindfold = new THREE.Mesh(
    new THREE.BoxGeometry(0.99, 0.36, 0.99),
    new THREE.MeshStandardMaterial({ color: "#090b10", roughness: 0.72, metalness: 0.1 })
  );
  blindfold.position.set(0, 0.52, 0);
  headGroup.add(blindfold);

  const hairBase = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.34, 1.04), hairMat);
  hairBase.position.y = 0.86;
  headGroup.add(hairBase);

  const spikeGeo = new THREE.ConeGeometry(0.24, 0.82, 5);
  const spikeDefs: Array<[number, number, number, number, number, number, number]> = [
    [0, 1.24, 0.08, -0.1, 0, 0, 1.15],
    [-0.36, 1.16, 0.18, 0.25, 0, 0.55, 1.0],
    [0.36, 1.16, 0.18, 0.25, 0, -0.55, 1.0],
    [-0.48, 1.02, -0.12, -0.2, 0, 0.92, 0.95],
    [0.48, 1.02, -0.12, -0.2, 0, -0.92, 0.95],
    [0, 1.18, -0.34, -0.75, 0, 0, 1.05],
    [-0.24, 1.12, -0.36, -0.82, 0, 0.38, 0.9],
    [0.24, 1.12, -0.36, -0.82, 0, -0.38, 0.9],
    [-0.18, 1.08, 0.34, 0.45, 0, 0.28, 0.85],
    [0.2, 1.08, 0.34, 0.42, 0, -0.32, 0.85],
    [0, 0.92, -0.52, -1.25, 0, 0, 0.85],
  ];
  for (const [x, y, z, rx, ry, rz, sc] of spikeDefs) {
    const spike = new THREE.Mesh(spikeGeo, hairMat);
    spike.position.set(x, y, z);
    spike.rotation.set(rx, ry, rz);
    spike.scale.setScalar(sc);
    headGroup.add(spike);
  }

  body.add(leftLeg, rightLeg, leftArm, rightArm, headGroup);

  // Translucent Infinity Shield Dome
  const infinityShield = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 24, 18),
    new THREE.MeshBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.0,
      wireframe: true,
      depthWrite: false,
    })
  );
  infinityShield.position.y = 2.25;
  root.add(infinityShield);

  const auraRings: THREE.Mesh[] = [];
  const ringConfigs = [
    { r: 2.15, color: "#38bdf8", opacity: 0.36, tube: 0.045 },
    { r: 2.65, color: "#818cf8", opacity: 0.26, tube: 0.032 },
    { r: 3.1, color: "#c084fc", opacity: 0.2, tube: 0.025 },
  ];
  for (const cfg of ringConfigs) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 8, 48),
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: cfg.opacity,
        depthWrite: false,
      })
    );
    ring.position.y = 2.4;
    root.add(ring);
    auraRings.push(ring);
  }

  const orbitDebris: THREE.Mesh[] = [];
  const debrisMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.88, metalness: 0.06 });
  for (let i = 0; i < 8; i++) {
    const chunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.28 + (i % 3) * 0.14, 0.2 + (i % 2) * 0.12, 0.26 + ((i + 1) % 3) * 0.1),
      debrisMat
    );
    root.add(chunk);
    orbitDebris.push(chunk);
  }

  const blueOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 20, 20),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.0, depthWrite: false })
  );
  root.add(blueOrb);

  const redOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 20, 20),
    new THREE.MeshBasicMaterial({ color: "#f43f5e", transparent: true, opacity: 0.0, depthWrite: false })
  );
  root.add(redOrb);

  const purpleOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 28, 28),
    new THREE.MeshBasicMaterial({ color: "#a855f7", transparent: true, opacity: 0.0, depthWrite: false })
  );
  root.add(purpleOrb);

  const shockwave = new THREE.Mesh(
    new THREE.TorusGeometry(2.0, 0.18, 10, 48),
    new THREE.MeshBasicMaterial({ color: "#d8b4fe", transparent: true, opacity: 0.0, depthWrite: false })
  );
  root.add(shockwave);

  root.rotation.y = Math.PI;
  root.position.set(0, 0.8, 4.6);

  return {
    root,
    body,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    blindfold,
    faceMesh,
    faceBlindfoldTex,
    faceSixEyesTex,
    infinityShield,
    auraRings,
    blueOrb,
    redOrb,
    purpleOrb,
    shockwave,
    orbitDebris,
  };
}

/**
 * Towering Roblox-style Ryomen Sukuna Boss Rig with spiky salmon-pink hair,
 * four-eyed tattooed face, white haori kimono, black obi sash, and crimson slash rings.
 */
export function createSukunaRig(maxAnisotropy: number): SukunaRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(1.45);

  const skinMat = new THREE.MeshStandardMaterial({ color: "#f7d4be", roughness: 0.4, metalness: 0.04 });
  const kimonoMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.72, metalness: 0.04 });
  const sashMat = new THREE.MeshStandardMaterial({ color: "#090b10", roughness: 0.65, metalness: 0.1 });
  const trimRedMat = new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.55, metalness: 0.12 });
  const hairMat = new THREE.MeshStandardMaterial({ color: "#fb7185", roughness: 0.52, metalness: 0.08 });

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.38, 1.5, 0);
  const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.76), sashMat);
  lLeg.position.y = -0.75;
  lLeg.castShadow = true;
  leftLeg.add(lLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.38, 1.5, 0);
  const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.76), sashMat);
  rLeg.position.y = -0.75;
  rLeg.castShadow = true;
  rightLeg.add(rLeg);

  // White kimono torso with dark collar & red scarf trim
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.56, 0.88), kimonoMat);
  torso.position.y = 2.28;
  torso.castShadow = true;
  body.add(torso);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.34, 0.92), sashMat);
  sash.position.set(0, 1.66, 0);
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.94), trimRedMat);
  scarf.position.set(0, 3.0, 0);
  body.add(sash, scarf);

  // Tattooed muscular arms (black wrist bands)
  const leftArm = new THREE.Group();
  leftArm.position.set(-1.12, 2.9, 0);
  const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), skinMat);
  lArm.position.y = -0.62;
  lArm.castShadow = true;
  const lBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.76), sashMat);
  lBand.position.y = -1.05;
  leftArm.add(lArm, lBand);

  const rightArm = new THREE.Group();
  rightArm.position.set(1.12, 2.9, 0);
  const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.72), skinMat);
  rArm.position.y = -0.62;
  rArm.castShadow = true;
  const rBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.76), sashMat);
  rBand.position.y = -1.05;
  rightArm.add(rArm, rBand);

  // Head + tattooed four-eyed face
  const sukunaFaceTex = createFaceTexture("#f7d4be", "sukuna", maxAnisotropy);
  const { headGroup } = createHeadWithFace("#f7d4be", sukunaFaceTex, skinMat);
  headGroup.position.set(0, 3.06, 0);

  const hairBase = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.3, 1.02), hairMat);
  hairBase.position.y = 0.86;
  headGroup.add(hairBase);

  const spikeGeo = new THREE.ConeGeometry(0.24, 0.78, 5);
  const spikes: Array<[number, number, number, number, number, number]> = [
    [0, 1.2, -0.1, -0.45, 0, 0],
    [-0.36, 1.15, -0.05, -0.35, 0, 0.6],
    [0.36, 1.15, -0.05, -0.35, 0, -0.6],
    [-0.42, 1.04, -0.3, -0.8, 0, 0.75],
    [0.42, 1.04, -0.3, -0.8, 0, -0.75],
    [0, 1.08, -0.42, -1.05, 0, 0],
    [-0.2, 1.12, 0.22, 0.18, 0, 0.3],
    [0.2, 1.12, 0.22, 0.18, 0, -0.3],
  ];
  for (const [x, y, z, rx, ry, rz] of spikes) {
    const sp = new THREE.Mesh(spikeGeo, hairMat);
    sp.position.set(x, y, z);
    sp.rotation.set(rx, ry, rz);
    headGroup.add(sp);
  }

  body.add(leftLeg, rightLeg, leftArm, rightArm, headGroup);

  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.08, 10, 48),
    new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.45, depthWrite: false })
  );
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.2;
  root.add(auraRing);

  // Orbiting cursed slash arcs
  const slashArcs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(2.2 + i * 0.4, 0.05, 6, 36, Math.PI * 0.65),
      new THREE.MeshBasicMaterial({ color: "#f87171", transparent: true, opacity: 0.65, depthWrite: false })
    );
    arc.position.y = 2.4;
    root.add(arc);
    slashArcs.push(arc);
  }

  // Faces +Z toward approaching Gojo
  root.position.set(0, 0, -28);
  root.visible = false;

  return { root, body, head: headGroup, leftArm, rightArm, leftLeg, rightLeg, auraRing, slashArcs };
}

/**
 * First-person hands visible inside camera view — switches material for Gojo vs Sukuna.
 */
export function createFirstPersonHands(): FirstPersonHandsRig & {
  setCharacter: (role: "gojo" | "sukuna") => void;
} {
  const root = new THREE.Group();
  const sleeveMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.6, metalness: 0.2 });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#fde8d7", roughness: 0.4 });

  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, -0.58, -0.95);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.7), sleeveMat);
    sleeve.position.z = 0.12;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), skinMat);
    hand.position.z = -0.3;
    arm.add(sleeve, hand);
    return arm;
  };

  const leftHand = makeArm(-0.56);
  const rightHand = makeArm(0.56);
  root.add(leftHand, rightHand);
  root.visible = false;

  const setCharacter = (role: "gojo" | "sukuna") => {
    if (role === "sukuna") {
      sleeveMat.color.set("#090b10");
      skinMat.color.set("#f7d4be");
    } else {
      sleeveMat.color.set("#111827");
      skinMat.color.set("#fde8d7");
    }
  };

  return { root, leftHand, rightHand, setCharacter };
}

export function createDomainDome(maxAnisotropy: number): THREE.Mesh {
  const tex = createDomainTexture(maxAnisotropy);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(52, 32, 24),
    new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  dome.visible = false;
  return dome;
}

export function createShrineDomainDome(): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 28, 20),
    new THREE.MeshBasicMaterial({
      color: "#7f1d1d",
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      wireframe: false,
    })
  );
  dome.visible = false;
  return dome;
}

