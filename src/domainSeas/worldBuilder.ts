import * as THREE from "three";
import { getAccessoryById, getCharacterById, getWeaponById } from "./data";
import type { IslandDef } from "./types";

export const SEA_LEVEL = 0;

/**
 * Exact shared heightfield for an island, including its climbable mountain
 * and hollowed summit crater pit where the secret Crater Merchant lives.
 */
export function sampleIslandHeightLocal(island: IslandDef, lx: number, lz: number): number {
  const dist = Math.hypot(lx, lz);
  const edge = island.radius;
  if (dist > edge + 8) return -3.5;

  // Base island plateau with soft sloping beach
  let h = -3.5;
  if (dist <= edge) {
    const t = dist / edge;
    if (t < 0.78) {
      h = 2.0 + Math.sin(lx * 0.09) * 0.25 + Math.cos(lz * 0.09) * 0.25;
    } else {
      const beachT = (t - 0.78) / 0.22;
      h = THREE.MathUtils.lerp(2.0, -0.6, beachT * beachT);
    }
  } else {
    const dropT = Math.min(1, (dist - edge) / 8);
    h = THREE.MathUtils.lerp(-0.6, -3.5, dropT);
  }

  // Climbable Mountain with Summit Crater Pit
  const mx = lx - island.mountainOffset.x;
  const mz = lz - island.mountainOffset.z;
  const mDist = Math.hypot(mx, mz);
  if (mDist < island.mountainRadius) {
    const mt = mDist / island.mountainRadius;
    // Smooth cosine volcano-like ridge profile
    const rimFrac = island.craterRadius / island.mountainRadius;
    let mh = 0;
    if (mt >= rimFrac) {
      const slopeT = (mt - rimFrac) / Math.max(0.01, 1 - rimFrac);
      const ridge = Math.pow(Math.cos(slopeT * Math.PI * 0.5), 1.35);
      // Add slight rocky ridges for visual texture
      const rib = (Math.sin(Math.atan2(mz, mx) * 6) * 0.5 + 0.5) * 0.9 * (1 - slopeT);
      mh = island.mountainHeight * ridge + rib;
    } else {
      // Inside the crater pit: plunge down to a flat chamber floor!
      const ct = mt / Math.max(0.01, rimFrac);
      if (ct < 0.58) {
        mh = island.mountainHeight - island.craterDepth;
      } else {
        const wallT = (ct - 0.58) / 0.42;
        mh = THREE.MathUtils.lerp(
          island.mountainHeight - island.craterDepth,
          island.mountainHeight,
          wallT * wallT
        );
      }
    }
    h = Math.max(h, 2.0 + mh);
  }

  return h;
}

export function isInsideCraterLocal(island: IslandDef, lx: number, lz: number, wy: number): boolean {
  const mDist = Math.hypot(lx - island.mountainOffset.x, lz - island.mountainOffset.z);
  const rimHeight = 2.0 + island.mountainHeight;
  return mDist < island.craterRadius * 0.72 && wy < rimHeight - 2.4;
}

export function createOceanMesh(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.PlaneGeometry(1800, 1800, 128, 128);
  geo.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color("#0EA5E9") },
      uDeepColor: { value: new THREE.Color("#0B2545") },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.4).normalize() },
      uFogColor: { value: new THREE.Color("#BAE6FD") },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 0.045 + uTime * 1.15) * 0.55;
        float w2 = cos(p.z * 0.055 + uTime * 0.92) * 0.45;
        float w3 = sin((p.x + p.z) * 0.085 - uTime * 1.55) * 0.25;
        p.y += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        float crest = smoothstep(0.18, 1.05, vWave);
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        vec3 base = mix(uDeepColor, uShallowColor, 0.42 + crest * 0.45);
        // Specular sun shimmer
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(vec3(0.0, 1.0, 0.0), halfVec), 0.0), 48.0);
        float gridShimmer = sin(vWorldPos.x * 0.35 + uTime * 1.7) * cos(vWorldPos.z * 0.35 - uTime * 1.3);
        vec3 foam = vec3(0.88, 0.97, 1.0) * smoothstep(0.76, 1.08, vWave) * 0.45;
        vec3 col = base + foam + vec3(1.0, 0.96, 0.85) * (spec * 0.85 + max(0.0, gridShimmer) * 0.06);
        float fogFactor = smoothstep(140.0, 720.0, dist);
        col = mix(col, uFogColor, fogFactor * 0.88);
        gl_FragColor = vec4(col, 0.95);
      }
    `,
    transparent: true,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = SEA_LEVEL;
  return { mesh, material };
}

export function createNameSprite(text: string, color = "#F8FAFC", bg = "rgba(15,23,42,0.78)"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(12, 8, 232, 40, 10);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = "700 20px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text.slice(0, 22), 128, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.8, 1.05, 1);
  return sprite;
}

export interface LandmarkPositions {
  spawn: THREE.Vector3;
  quest: THREE.Vector3;
  shop: THREE.Vector3;
  exchange: THREE.Vector3;
  dock: THREE.Vector3;
  crater: THREE.Vector3;
  boss: THREE.Vector3;
}

export function getIslandLandmarks(island: IslandDef): LandmarkPositions {
  const wx = island.worldX;
  const wz = island.worldZ;
  const cx = island.mountainOffset.x;
  const cz = island.mountainOffset.z;
  const craterFloorY = 2.0 + island.mountainHeight - island.craterDepth;
  return {
    spawn: new THREE.Vector3(wx, 2.2, wz + 28),
    quest: new THREE.Vector3(wx - 10, 2.0, wz + 19),
    shop: new THREE.Vector3(wx + 11, 2.0, wz + 18),
    exchange: new THREE.Vector3(wx, 2.0, wz + 8),
    dock: new THREE.Vector3(wx, 1.5, wz + island.radius + 4),
    crater: new THREE.Vector3(wx + cx, craterFloorY, wz + cz),
    boss: new THREE.Vector3(wx - cx * 0.55, 2.0, wz - 6),
  };
}

export function buildIslandGroup(island: IslandDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(island.worldX, 0, island.worldZ);

  // Sculpted terrain geometry matching sampleIslandHeightLocal exactly
  const size = (island.radius + 10) * 2;
  const segs = 46;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const groundCol = new THREE.Color(island.groundColor);
  const rockCol = new THREE.Color(island.rockColor);
  const sandCol = new THREE.Color(island.biome === "malevolent" ? "#3B1818" : "#E5C890");
  const craterCol = new THREE.Color(island.accentColor).lerp(rockCol, 0.45);
  const temp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const y = sampleIslandHeightLocal(island, lx, lz);
    posAttr.setY(i, y);

    const mDist = Math.hypot(lx - island.mountainOffset.x, lz - island.mountainOffset.z);
    if (mDist < island.craterRadius * 0.85 && y > 4) {
      temp.copy(craterCol);
    } else if (y > 4.2) {
      const rockT = Math.min(1, (y - 4.2) / 6);
      temp.copy(groundCol).lerp(rockCol, rockT);
    } else if (y < 1.3) {
      temp.copy(sandCol);
    } else {
      temp.copy(groundCol);
    }
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Subtle shoreline foam ring around each island
  const foamGeo = new THREE.RingGeometry(island.radius - 2.5, island.radius + 3.2, 48);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: island.biome === "malevolent" ? "#FCA5A5" : "#E0F2FE",
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = 0.25;
  group.add(foamRing);

  // Mountain Crater Rim Glow Beacon so players can ALWAYS spot the climb target!
  const mx = island.mountainOffset.x;
  const mz = island.mountainOffset.z;
  const rimY = 2.0 + island.mountainHeight;
  const craterFloorY = rimY - island.craterDepth;

  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(island.craterRadius * 0.92, 0.32, 8, 28),
    new THREE.MeshBasicMaterial({ color: island.accentColor })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.set(mx, rimY + 0.35, mz);
  group.add(rimRing);

  // Tall translucent light beam rising from the mountain crater
  const craterBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, island.craterRadius * 0.45, 38, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: island.accentColor,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  craterBeam.position.set(mx, craterFloorY + 19, mz);
  group.add(craterBeam);

  // Climbing stepping rocks spiraling up the mountain toward the crater rim
  const stepMat = new THREE.MeshStandardMaterial({
    color: island.accentColor,
    emissive: island.accentColor,
    emissiveIntensity: 0.28,
    roughness: 0.5,
  });
  for (let s = 0; s < 10; s++) {
    const angle = (s / 10) * Math.PI * 1.45 + 0.8;
    const dist = THREE.MathUtils.lerp(island.mountainRadius * 0.96, island.craterRadius * 1.05, s / 9);
    const sx = mx + Math.cos(angle) * dist;
    const sz = mz + Math.sin(angle) * dist;
    const sy = sampleIslandHeightLocal(island, sx, sz);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.65, 2.8), stepMat);
    step.position.set(sx, sy + 0.25, sz);
    group.add(step);
  }

  // Secret Crater Merchant NPC inside the hollowed pit
  const craterNpc = createMiniNpc(island.accentColor, "#FDE047", "Crater Merchant", "!");
  craterNpc.position.set(mx, craterFloorY, mz);
  group.add(craterNpc);

  // Wooden Dock at +Z edge
  const dockGroup = new THREE.Group();
  dockGroup.position.set(0, 0.85, island.radius + 1.5);
  const plankMat = new THREE.MeshStandardMaterial({ color: "#78350F", roughness: 0.88 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.7, 13), plankMat);
  deck.position.set(0, 0, 2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  dockGroup.add(deck);

  for (const px of [-3.6, 3.6]) {
    for (const pz of [-2, 6.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.2, 8), plankMat);
      post.position.set(px, -0.5, pz);
      dockGroup.add(post);
    }
  }
  const boatLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshBasicMaterial({ color: "#38BDF8" })
  );
  boatLantern.position.set(3.6, 2.2, 6.5);
  dockGroup.add(boatLantern);
  const dockLabel = createNameSprite("Dock • Sail [B]", "#38BDF8");
  dockLabel.position.set(0, 4.2, 5.5);
  dockGroup.add(dockLabel);
  group.add(dockGroup);

  // Quest Giver NPC
  const questNpc = createMiniNpc("#0EA5E9", "#FACC15", "Quest Giver (5/10)", "!");
  questNpc.position.set(-10, 2.0, 19);
  group.add(questNpc);

  // Character Shop Stall
  const shopGroup = new THREE.Group();
  shopGroup.position.set(11, 2.0, 18);
  const stallBase = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.8, 3.4),
    new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.5 })
  );
  stallBase.position.y = 0.9;
  shopGroup.add(stallBase);
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.45, 4.2),
    new THREE.MeshStandardMaterial({ color: "#DC2626", roughness: 0.6 })
  );
  awning.position.set(0, 3.7, 0);
  shopGroup.add(awning);
  for (const px of [-2.6, 2.6]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), plankMat);
    pole.position.set(px, 1.8, 1.5);
    shopGroup.add(pole);
  }
  const shopOrb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.75, 1),
    new THREE.MeshBasicMaterial({ color: "#FBBF24" })
  );
  shopOrb.position.set(0, 2.55, 0);
  shopGroup.add(shopOrb);
  const shopLabel = createNameSprite("Shop & Spin Wheel", "#FBBF24");
  shopLabel.position.set(0, 5.5, 0);
  shopGroup.add(shopLabel);
  group.add(shopGroup);

  // Character Exchange Point (donate for Douglas)
  const exchGroup = new THREE.Group();
  exchGroup.position.set(0, 2.0, 8);
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.8, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: "#312E81", roughness: 0.4, metalness: 0.35 })
  );
  pedestal.position.y = 0.42;
  exchGroup.add(pedestal);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.1, 0),
    new THREE.MeshBasicMaterial({ color: "#C084FC" })
  );
  crystal.position.y = 2.65;
  exchGroup.add(crystal);
  const exchLabel = createNameSprite("Character Exchange", "#C084FC");
  exchLabel.position.set(0, 5.1, 0);
  exchGroup.add(exchLabel);
  group.add(exchGroup);

  // Biome-specific decorative scenery around the flat perimeter
  addBiomeProps(group, island);

  return group;
}

function createMiniNpc(color: string, emblemColor: string, label: string, marker: string): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.0, 0.9),
    new THREE.MeshStandardMaterial({ color, roughness: 0.5 })
  );
  body.position.y = 1.6;
  g.add(body);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.05, 1.05),
    new THREE.MeshStandardMaterial({ color: "#F6D5B0", roughness: 0.6 })
  );
  head.position.y = 3.2;
  g.add(head);
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshBasicMaterial({ color: emblemColor })
  );
  diamond.position.y = 4.65;
  g.add(diamond);
  const sp = createNameSprite(`${marker} ${label}`, emblemColor);
  sp.position.y = 5.65;
  g.add(sp);
  return g;
}

function addBiomeProps(group: THREE.Group, island: IslandDef) {
  const leafColor =
    island.biome === "maple"
      ? "#EA580C"
      : island.biome === "malevolent"
      ? "#7F1D1D"
      : island.biome === "reef"
      ? "#0EA5E9"
      : island.biome === "shinjuku" || island.biome === "shibuya"
      ? "#6366F1"
      : "#16A34A";

  const trunkMat = new THREE.MeshStandardMaterial({ color: "#5C3A21", roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.72, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: island.rockColor, roughness: 0.85, flatShading: true });

  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + island.id * 0.4;
    const dist = island.radius * 0.68 + (i % 3) * 4;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Skip near dock or mountain
    if (z > island.radius * 0.55 && Math.abs(x) < 12) continue;
    if (Math.hypot(x - island.mountainOffset.x, z - island.mountainOffset.z) < island.mountainRadius + 2) continue;
    const y = sampleIslandHeightLocal(island, x, z);

    if (island.biome === "shibuya" || island.biome === "shinjuku" || island.biome === "school") {
      // Stylized city building / ruined pillar
      const h = 7 + (i % 4) * 4.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(4.5, h, 4.5), stoneMat);
      b.position.set(x, y + h / 2 - 0.5, z);
      group.add(b);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(4.7, 0.5, 4.7),
        new THREE.MeshBasicMaterial({ color: island.accentColor })
      );
      trim.position.set(x, y + h - 1.2, z);
      group.add(trim);
    } else if (island.biome === "tomb" || island.biome === "sendai") {
      // Ancient monolith column
      const h = 6 + (i % 3) * 3.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, h, 6), stoneMat);
      col.position.set(x, y + h / 2 - 0.3, z);
      group.add(col);
    } else {
      // Stylized low-poly tree
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.6, 6), trunkMat);
      trunk.position.set(x, y + 1.8, z);
      group.add(trunk);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4 + (i % 2) * 0.5, 0), leafMat);
      crown.position.set(x, y + 4.4, z);
      group.add(crown);
    }
  }

  // Grand Torii Gate at entrance of Maple, Harbor, Bridge, and Malevolent Peak
  if (
    island.biome === "harbor" ||
    island.biome === "maple" ||
    island.biome === "bridge" ||
    island.biome === "malevolent"
  ) {
    const toriiMat = new THREE.MeshStandardMaterial({
      color: island.biome === "malevolent" ? "#991B1B" : "#DC2626",
      roughness: 0.45,
    });
    const gate = new THREE.Group();
    gate.position.set(0, 2.0, 38);
    for (const px of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 9.2, 10), toriiMat);
      p.position.set(px, 4.6, 0);
      gate.add(p);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 1.2), toriiMat);
    topBar.position.set(0, 9.2, 0);
    gate.add(topBar);
    const subBar = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 0.75), toriiMat);
    subBar.position.set(0, 7.6, 0);
    gate.add(subBar);
    group.add(gate);
  }

  // Sukuna's Malevolent Shrine landmark on Island 10!
  if (island.isFinalBoss) {
    const shrine = new THREE.Group();
    shrine.position.set(0, 2.0, -4);
    const darkMat = new THREE.MeshStandardMaterial({ color: "#450A0A", roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: "#FACC15", metalness: 0.6, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(14, 1.8, 12), darkMat);
    base.position.y = 0.9;
    shrine.add(base);
    for (const px of [-5, 5]) {
      for (const pz of [-4, 4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 9.5, 8), darkMat);
        col.position.set(px, 6.2, pz);
        shrine.add(col);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 5.2, 4), darkMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 13.0, 0);
    shrine.add(roof);
    const skull = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 1), goldMat);
    skull.position.set(0, 10.2, 5.4);
    shrine.add(skull);
    group.add(shrine);
  }
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  auraRing: THREE.Mesh;
  weaponGroup: THREE.Group;
  accessoryGroup: THREE.Group;
  nameSprite: THREE.Sprite | null;
  updateLook: (charId: string, weaponId: string | null, accessoryId: string | null) => void;
}

export function createCharacterRig(
  charId: string,
  weaponId: string | null,
  accessoryId: string | null,
  labelText?: string,
  scale = 1.0
): CharacterRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const skinMat = new THREE.MeshStandardMaterial({ color: "#F6D5B0", roughness: 0.58 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: "#0F172A", roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.55 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.35, 0.7), legMat);
  leftLeg.position.set(-0.38, 0.68, 0);
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.35, 0.7), legMat);
  rightLeg.position.set(0.38, 0.68, 0);
  root.add(rightLeg);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 0.85), bodyMat);
  body.position.set(0, 2.15, 0);
  root.add(body);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.6), bodyMat);
  leftArm.position.set(-1.05, 2.1, 0);
  root.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.6), bodyMat);
  rightArm.position.set(1.05, 2.1, 0);
  root.add(rightArm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.08, 1.08), skinMat);
  head.position.set(0, 3.55, 0);
  root.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.58, 1.18), hairMat);
  hair.position.set(0, 0.44, -0.04);
  head.add(hair);

  // Subtle glowing eyes facing -Z (forward)
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#38BDF8" });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), eyeMat);
  eyeL.position.set(-0.24, 0.05, -0.55);
  head.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), eyeMat);
  eyeR.position.set(0.24, 0.05, -0.55);
  head.add(eyeR);

  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.08, 8, 28),
    new THREE.MeshBasicMaterial({ color: "#38BDF8", transparent: true, opacity: 0.65 })
  );
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.25;
  root.add(auraRing);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.55, -0.5);
  rightArm.add(weaponGroup);

  const accessoryGroup = new THREE.Group();
  root.add(accessoryGroup);

  let nameSprite: THREE.Sprite | null = null;
  if (labelText) {
    nameSprite = createNameSprite(labelText, "#F8FAFC");
    nameSprite.position.set(0, 5.1, 0);
    root.add(nameSprite);
  }

  const updateLook = (cId: string, wId: string | null, aId: string | null) => {
    const ch = getCharacterById(cId);
    bodyMat.color.set(ch.primaryColor);
    legMat.color.set(ch.secondaryColor);
    hairMat.color.set(ch.hairColor);
    eyeMat.color.set(ch.accentColor);
    (auraRing.material as THREE.MeshBasicMaterial).color.set(ch.accentColor);

    // Rebuild weapon mesh
    while (weaponGroup.children.length > 0) {
      const child = weaponGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    const wpn = getWeaponById(wId);
    if (wpn) {
      const wMat = new THREE.MeshStandardMaterial({
        color: wpn.color,
        emissive: wpn.color,
        emissiveIntensity: 0.3,
        metalness: 0.5,
        roughness: 0.25,
      });
      if (wpn.style === "katana" || wpn.style === "cleaver") {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(wpn.style === "cleaver" ? 0.34 : 0.16, 0.2, 2.7),
          wMat
        );
        blade.position.set(0, 0, -1.2);
        weaponGroup.add(blade);
      } else if (wpn.style === "spear" || wpn.style === "staff") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 8), wMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0, -1.0);
        weaponGroup.add(shaft);
      } else {
        const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), wMat);
        relic.position.set(0, 0, -0.5);
        weaponGroup.add(relic);
      }
    }

    // Rebuild accessory mesh
    while (accessoryGroup.children.length > 0) {
      const child = accessoryGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    const acc = getAccessoryById(aId);
    if (acc) {
      const aMat = new THREE.MeshStandardMaterial({
        color: acc.color,
        emissive: acc.color,
        emissiveIntensity: acc.slot === "aura" ? 0.55 : 0.18,
        roughness: 0.35,
      });
      if (acc.id === "mahoraga-wheel" || acc.id === "sovereign-halo") {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.1, 8, 16), aMat);
        wheel.position.set(0, 4.55, 0.45);
        accessoryGroup.add(wheel);
      } else if (acc.id === "domain-wings") {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 0.2), aMat);
          wing.position.set(side * 1.45, 2.55, 0.65);
          wing.rotation.z = side * 0.28;
          accessoryGroup.add(wing);
        }
      } else if (acc.slot === "head") {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 1.2), aMat);
        band.position.set(0, 3.65, 0);
        accessoryGroup.add(band);
      } else if (acc.slot === "back") {
        const scarf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 1.15), aMat);
        scarf.position.set(0, 2.95, 0.22);
        accessoryGroup.add(scarf);
      } else {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 8, 28), aMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 2.0;
        accessoryGroup.add(halo);
      }
    }
  };

  updateLook(charId, weaponId, accessoryId);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    auraRing,
    weaponGroup,
    accessoryGroup,
    nameSprite,
    updateLook,
  };
}

export function createSailBoat(): THREE.Group {
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: "#78350F", roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#F59E0B", roughness: 0.45, metalness: 0.3 });
  const sailMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.7, side: THREE.DoubleSide });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 9.0), hullMat);
  hull.position.y = 0.2;
  boat.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.4, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.position.set(0, 0.35, -5.2);
  boat.add(bow);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.5, 8), trimMat);
  mast.position.set(0, 4.9, -0.5);
  boat.add(mast);

  const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.2), sailMat);
  sail.position.set(0, 5.4, -0.3);
  boat.add(sail);

  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.5, 0),
    new THREE.MeshBasicMaterial({ color: "#38BDF8" })
  );
  lantern.position.set(0, 1.8, -5.8);
  boat.add(lantern);

  return boat;
}
