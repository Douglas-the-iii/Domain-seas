import * as THREE from "three";
import { getAccessoryById, getCharacterById, getWeaponById } from "./data";
import type { IslandDef } from "./types";

export const SEA_LEVEL = 0;

// ---- Cached Procedural PBR Canvas Textures ----
let cachedNoiseTex: THREE.CanvasTexture | null = null;
let cachedBumpTex: THREE.CanvasTexture | null = null;
let cachedWoodTex: THREE.CanvasTexture | null = null;
let cachedStoneTex: THREE.CanvasTexture | null = null;
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedGlowTex: THREE.CanvasTexture | null = null;

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getTerrainDetailTex(): THREE.CanvasTexture {
  if (cachedNoiseTex) return cachedNoiseTex;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#e8e8e8";
  ctx.fillRect(0, 0, size, size);
  const rand = seededRand(1337);
  // Layered organic grass/soil grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.5;
    const shade = Math.round(188 + (rand() - 0.5) * 68);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedNoiseTex = tex;
  return tex;
}

function getTerrainBumpTex(): THREE.CanvasTexture {
  if (cachedBumpTex) return cachedBumpTex;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  const rand = seededRand(4242);
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 4.2;
    const v = Math.round(rand() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},0.2)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  cachedBumpTex = tex;
  return tex;
}

function getWoodPlankTex(): THREE.CanvasTexture {
  if (cachedWoodTex) return cachedWoodTex;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#7c4a24";
  ctx.fillRect(0, 0, size, size);
  const rand = seededRand(99);
  for (let py = 0; py < size; py += 32) {
    const tint = Math.round((rand() - 0.5) * 24);
    ctx.fillStyle = `rgb(${124 + tint},${74 + Math.round(tint * 0.6)},${36 + Math.round(tint * 0.4)})`;
    ctx.fillRect(0, py + 2, size, 28);
    // Grain streaks
    for (let g = 0; g < 18; g++) {
      ctx.fillStyle = `rgba(45,22,8,${0.08 + rand() * 0.14})`;
      ctx.fillRect(0, py + 3 + rand() * 25, size, 1.5);
    }
    // Plank seam
    ctx.fillStyle = "rgba(25,12,4,0.75)";
    ctx.fillRect(0, py, size, 2);
    // Subtle iron nails
    ctx.fillStyle = "#2b1d14";
    ctx.fillRect(16, py + 12, 4, 4);
    ctx.fillRect(size - 20, py + 12, 4, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWoodTex = tex;
  return tex;
}

function getStoneTex(): THREE.CanvasTexture {
  if (cachedStoneTex) return cachedStoneTex;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#828a96";
  ctx.fillRect(0, 0, size, size);
  const rand = seededRand(777);
  for (let y = 0; y < size; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < size + 32; x += 64) {
      const shade = Math.round(115 + (rand() - 0.5) * 44);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      ctx.fillRect(x + offset + 2, y + 2, 60, 28);
      ctx.strokeStyle = "rgba(30,36,48,0.55)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + offset + 1, y + 1, 62, 30);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStoneTex = tex;
  return tex;
}

function getContactShadowTex(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, "rgba(0,0,0,0.48)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.2)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  cachedShadowTex = tex;
  return tex;
}

function getGlowParticleTex(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  cachedGlowTex = tex;
  return tex;
}

/**
 * Exact shared heightfield for an island, including its climbable mountain
 * and hollowed summit crater pit where the secret Crater Merchant lives.
 */
export function sampleIslandHeightLocal(island: IslandDef, lx: number, lz: number): number {
  const dist = Math.hypot(lx, lz);
  const edge = island.radius;
  if (dist > edge + 8) return -3.5;

  let h = -3.5;
  if (dist <= edge) {
    const t = dist / edge;
    if (t < 0.78) {
      h =
        2.0 +
        Math.sin(lx * 0.085) * 0.28 +
        Math.cos(lz * 0.085) * 0.28 +
        Math.sin((lx + lz) * 0.14) * 0.1;
    } else {
      const beachT = (t - 0.78) / 0.22;
      h = THREE.MathUtils.lerp(2.0, -0.65, beachT * beachT);
    }
  } else {
    const dropT = Math.min(1, (dist - edge) / 8);
    h = THREE.MathUtils.lerp(-0.65, -3.5, dropT);
  }

  // Climbable Mountain with Summit Crater Pit
  const mx = lx - island.mountainOffset.x;
  const mz = lz - island.mountainOffset.z;
  const mDist = Math.hypot(mx, mz);
  if (mDist < island.mountainRadius) {
    const mt = mDist / island.mountainRadius;
    const rimFrac = island.craterRadius / island.mountainRadius;
    let mh = 0;
    if (mt >= rimFrac) {
      const slopeT = (mt - rimFrac) / Math.max(0.01, 1 - rimFrac);
      const ridge = Math.pow(Math.cos(slopeT * Math.PI * 0.5), 1.32);
      const rib = (Math.sin(Math.atan2(mz, mx) * 6) * 0.5 + 0.5) * 1.15 * (1 - slopeT);
      mh = island.mountainHeight * ridge + rib;
    } else {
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

/**
 * Atmospheric gradient sky dome with glowing sun disc and Mie horizon scattering.
 */
export function createSkyDome(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.SphereGeometry(980, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color("#1D4ED8") },
      uHorizonColor: { value: new THREE.Color("#BAE6FD") },
      uSunColor: { value: new THREE.Color("#FFFBEB") },
      uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.52));
        float sunAmt = max(dot(normalize(vDir), uSunDir), 0.0);
        float halo = pow(sunAmt, 12.0) * 0.36;
        float disc = smoothstep(0.9965, 0.9992, sunAmt);
        col += uSunColor * (halo + disc * 1.4);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, material), material };
}

/**
 * Fluffy multi-cluster drifting cloud layer high above the sea.
 */
export function createCloudLayer(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: "#FFFFFF",
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: 0.84,
  });
  const rand = seededRand(2026);
  for (let i = 0; i < 28; i++) {
    const cluster = new THREE.Group();
    const x = (rand() - 0.5) * 1100;
    const z = (rand() - 0.5) * 1100;
    const y = 78 + rand() * 38;
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const r = 10 + rand() * 14;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), cloudMat);
      puff.scale.set(1.4, 0.52, 1.1);
      puff.position.set((p - puffs * 0.5) * 14, (rand() - 0.5) * 3.5, (rand() - 0.5) * 10);
      cluster.add(puff);
    }
    cluster.position.set(x, y, z);
    group.add(cluster);
  }
  return group;
}

/**
 * Upgraded realistic GLSL ocean shader with analytical wave normals,
 * Fresnel sky reflection, turquoise depth absorption, and sun glints.
 */
export function createOceanMesh(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.PlaneGeometry(1800, 1800, 150, 150);
  geo.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color("#0EA5E9") },
      uDeepColor: { value: new THREE.Color("#07223B") },
      uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
      uSkyColor: { value: new THREE.Color("#BAE6FD") },
      uFogColor: { value: new THREE.Color("#BAE6FD") },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWave;
      void main() {
        vec3 p = position;
        float t = uTime;
        float w1 = sin(p.x * 0.042 + t * 1.15) * 0.58;
        float w2 = cos(p.z * 0.052 + t * 0.92) * 0.48;
        float w3 = sin((p.x + p.z) * 0.085 - t * 1.48) * 0.24;
        float w4 = cos((p.x - p.z) * 0.16 + t * 2.1) * 0.12;
        p.y += w1 + w2 + w3 + w4;
        vWave = w1 + w2 + w3 + w4;

        // Analytical partial derivatives for crisp water normals!
        float ddx = cos(p.x * 0.042 + t * 1.15) * 0.042 * 0.58
                  + cos((p.x + p.z) * 0.085 - t * 1.48) * 0.085 * 0.24
                  - sin((p.x - p.z) * 0.16 + t * 2.1) * 0.16 * 0.12;
        float ddz = -sin(p.z * 0.052 + t * 0.92) * 0.052 * 0.48
                  + cos((p.x + p.z) * 0.085 - t * 1.48) * 0.085 * 0.24
                  + sin((p.x - p.z) * 0.16 + t * 2.1) * 0.16 * 0.12;
        vNormal = normalize(vec3(-ddx * 2.8, 1.0, -ddz * 2.8));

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
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWave;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Micro-ripple perturbation
        float r1 = sin(vWorldPos.x * 0.62 + uTime * 2.1) * cos(vWorldPos.z * 0.55 - uTime * 1.8);
        float r2 = sin(vWorldPos.x * 1.2 - uTime * 2.8 + vWorldPos.z * 0.9);
        N = normalize(N + vec3(r1 * 0.045, 0.0, r2 * 0.045));

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        float crest = smoothstep(0.08, 1.15, vWave);
        vec3 waterCol = mix(uDeepColor, uShallowColor, 0.34 + crest * 0.48);
        vec3 col = mix(waterCol, uSkyColor, clamp(fresnel * 0.78, 0.0, 0.85));

        // Crisp sun specular sparkle
        vec3 H = normalize(uSunDir + V);
        float specSharp = pow(max(dot(N, H), 0.0), 160.0) * 1.45;
        float specSoft = pow(max(dot(N, H), 0.0), 28.0) * 0.25;
        col += vec3(1.0, 0.97, 0.88) * (specSharp + specSoft);

        // Crest sea-foam
        float foam = smoothstep(0.84, 1.2, vWave + r1 * 0.14);
        col = mix(col, vec3(0.92, 0.98, 1.0), foam * 0.52);

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogFactor = smoothstep(140.0, 740.0, dist);
        col = mix(col, uFogColor, fogFactor * 0.9);
        gl_FragColor = vec4(col, 0.94);
      }
    `,
    transparent: true,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = SEA_LEVEL;
  return { mesh, material };
}

export function createNameSprite(
  text: string,
  color = "#F8FAFC",
  bg = "rgba(10,16,30,0.82)"
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(10, 8, 236, 40, 10);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.font = "700 19px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text.slice(0, 24), 128, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.0, 1.1, 1);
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
    quest: new THREE.Vector3(wx - 9.5, 2.0, wz + 21),
    shop: new THREE.Vector3(wx + 11, 2.0, wz + 18),
    exchange: new THREE.Vector3(wx, 2.0, wz + 8),
    dock: new THREE.Vector3(wx, 1.5, wz + island.radius + 4),
    crater: new THREE.Vector3(wx + cx, craterFloorY, wz + cz),
    boss: new THREE.Vector3(wx - cx * 0.55, 2.0, wz - 6),
  };
}

function createContactShadow(radius = 1.6): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
  return mesh;
}

function createStoneLantern(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: getStoneTex(),
    color: "#cbd5e1",
    roughness: 0.85,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.5, 6), stoneMat);
  base.position.y = 0.25;
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.7, 6), stoneMat);
  post.position.y = 1.3;
  g.add(post);
  const flame = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshBasicMaterial({ color: "#FDE68A" })
  );
  flame.position.y = 2.4;
  g.add(flame);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.65, 4), stoneMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 2.95;
  g.add(cap);
  g.add(createContactShadow(0.9));
  return g;
}

export function buildIslandGroup(island: IslandDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(island.worldX, 0, island.worldZ);

  // Higher-resolution smoothly shaded terrain with procedural grain + bump map!
  const size = (island.radius + 10) * 2;
  const segs = 64;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const groundCol = new THREE.Color(island.groundColor);
  const rockCol = new THREE.Color(island.rockColor);
  const sandCol = new THREE.Color(island.biome === "malevolent" ? "#3B1818" : "#E6CBA0");
  const craterCol = new THREE.Color(island.accentColor).lerp(rockCol, 0.42);
  const mossCol = groundCol.clone().multiplyScalar(0.82);
  const temp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const y = sampleIslandHeightLocal(island, lx, lz);
    posAttr.setY(i, y);

    const mDist = Math.hypot(lx - island.mountainOffset.x, lz - island.mountainOffset.z);
    if (mDist < island.craterRadius * 0.86 && y > 4) {
      temp.copy(craterCol);
    } else if (y > 4.4) {
      const rockT = Math.min(1, (y - 4.4) / 7.0);
      temp.copy(groundCol).lerp(rockCol, rockT);
    } else if (y < 1.35) {
      temp.copy(sandCol);
    } else {
      const patch = Math.sin(lx * 0.14) * Math.cos(lz * 0.16) * 0.5 + 0.5;
      temp.copy(groundCol).lerp(mossCol, patch * 0.45);
    }
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: getTerrainDetailTex(),
    bumpMap: getTerrainBumpTex(),
    bumpScale: 0.35,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: false,
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Soft animated shoreline foam ring
  const foamGeo = new THREE.RingGeometry(island.radius - 2.6, island.radius + 3.8, 64);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: island.biome === "malevolent" ? "#FCA5A5" : "#E0F2FE",
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
  });
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = 0.24;
  group.add(foamRing);

  // Floating atmospheric island motes (petals, embers, cursed energy dust)
  const moteCount = 65;
  const motePositions = new Float32Array(moteCount * 3);
  const rand = seededRand(island.id * 919);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * (island.radius * 0.88);
    motePositions[i * 3] = Math.cos(a) * d;
    motePositions[i * 3 + 1] = 3.5 + rand() * 20;
    motePositions[i * 3 + 2] = Math.sin(a) * d;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: getGlowParticleTex(),
    color: island.biome === "maple" ? "#FDBA74" : island.accentColor,
    size: 1.35,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  group.add(new THREE.Points(moteGeo, moteMat));

  // Mountain Crater Rim Glow Beacon & climbing steps
  const mx = island.mountainOffset.x;
  const mz = island.mountainOffset.z;
  const rimY = 2.0 + island.mountainHeight;
  const craterFloorY = rimY - island.craterDepth;

  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(island.craterRadius * 0.92, 0.28, 12, 36),
    new THREE.MeshBasicMaterial({ color: island.accentColor })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.set(mx, rimY + 0.35, mz);
  group.add(rimRing);

  const craterBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, island.craterRadius * 0.42, 42, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: island.accentColor,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  craterBeam.position.set(mx, craterFloorY + 21, mz);
  group.add(craterBeam);

  const stepMat = new THREE.MeshStandardMaterial({
    map: getStoneTex(),
    color: island.accentColor,
    emissive: island.accentColor,
    emissiveIntensity: 0.18,
    roughness: 0.72,
  });
  for (let s = 0; s < 12; s++) {
    const angle = (s / 12) * Math.PI * 1.45 + 0.8;
    const dist = THREE.MathUtils.lerp(island.mountainRadius * 0.96, island.craterRadius * 1.05, s / 11);
    const sx = mx + Math.cos(angle) * dist;
    const sz = mz + Math.sin(angle) * dist;
    const sy = sampleIslandHeightLocal(island, sx, sz);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.65, 3.0), stepMat);
    step.position.set(sx, sy + 0.25, sz);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // Secret Crater Merchant NPC inside the hollowed pit
  const craterNpc = createFriendlyNpc(island.accentColor, "#FDE047", "Crater Merchant", "!", "merchant");
  craterNpc.position.set(mx, craterFloorY, mz);
  group.add(craterNpc);

  // Wooden Dock with real plank PBR texture
  const dockGroup = new THREE.Group();
  dockGroup.position.set(0, 0.85, island.radius + 1.5);
  const plankMat = new THREE.MeshStandardMaterial({
    map: getWoodPlankTex(),
    roughness: 0.84,
    metalness: 0.04,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.72, 13.5), plankMat);
  deck.position.set(0, 0, 2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  dockGroup.add(deck);

  for (const px of [-3.9, 3.9]) {
    for (const pz of [-2, 6.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.4, 10), plankMat);
      post.position.set(px, -0.5, pz);
      post.castShadow = true;
      dockGroup.add(post);
    }
  }
  const boatLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.6, 0),
    new THREE.MeshBasicMaterial({ color: "#38BDF8" })
  );
  boatLantern.position.set(3.9, 2.25, 6.8);
  dockGroup.add(boatLantern);
  const dockLabel = createNameSprite("Dock • Sail [B]", "#38BDF8");
  dockLabel.position.set(0, 4.2, 5.5);
  dockGroup.add(dockLabel);
  group.add(dockGroup);

  // Stone Lanterns guiding the path from spawn toward Quest Giver, Shop, and Exchange
  for (const [lx, lz] of [
    [-4.8, 30],
    [4.8, 30],
    [-6.5, 22],
    [7.2, 20],
    [-4.0, 12],
    [4.0, 12],
  ]) {
    const lantern = createStoneLantern();
    lantern.position.set(lx, 2.0, lz);
    group.add(lantern);
  }

  // Prominent Quest Giver NPC (clearly marked with golden ring + straw hat!)
  const questNpc = createFriendlyNpc("#0284C7", "#FACC15", "Quest Giver (5/10)", "!", "quest");
  questNpc.position.set(-9.5, 2.0, 21);
  const questRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.12, 10, 32),
    new THREE.MeshBasicMaterial({ color: "#FACC15", transparent: true, opacity: 0.72 })
  );
  questRing.rotation.x = Math.PI / 2;
  questRing.position.set(-9.5, 2.15, 21);
  group.add(questRing);
  group.add(questNpc);

  // Detailed Character Shop Stall
  const shopGroup = new THREE.Group();
  shopGroup.position.set(11, 2.0, 18);
  const stallBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 1.85, 3.6),
    new THREE.MeshStandardMaterial({ map: getStoneTex(), color: "#334155", roughness: 0.7 })
  );
  stallBase.position.y = 0.92;
  stallBase.castShadow = true;
  shopGroup.add(stallBase);
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.42, 4.5),
    new THREE.MeshStandardMaterial({ color: "#B91C1C", roughness: 0.65 })
  );
  awning.position.set(0, 3.8, 0);
  awning.castShadow = true;
  shopGroup.add(awning);
  for (const px of [-2.7, 2.7]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.7, 8), plankMat);
    pole.position.set(px, 1.85, 1.6);
    shopGroup.add(pole);
  }
  const shopOrb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.75, 2),
    new THREE.MeshStandardMaterial({
      color: "#FBBF24",
      emissive: "#F59E0B",
      emissiveIntensity: 0.75,
      metalness: 0.6,
      roughness: 0.2,
    })
  );
  shopOrb.position.set(0, 2.6, 0);
  shopGroup.add(shopOrb);
  const shopLabel = createNameSprite("Shop & Spin Wheel", "#FBBF24");
  shopLabel.position.set(0, 5.6, 0);
  shopGroup.add(shopLabel);
  shopGroup.add(createContactShadow(3.6));
  group.add(shopGroup);

  // Character Exchange Shrine
  const exchGroup = new THREE.Group();
  exchGroup.position.set(0, 2.0, 8);
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 3.0, 0.9, 12),
    new THREE.MeshStandardMaterial({ map: getStoneTex(), color: "#312E81", roughness: 0.55, metalness: 0.35 })
  );
  pedestal.position.y = 0.45;
  pedestal.castShadow = true;
  exchGroup.add(pedestal);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: "#C084FC",
      emissive: "#A855F7",
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.15,
    })
  );
  crystal.position.y = 2.75;
  exchGroup.add(crystal);
  const exchLabel = createNameSprite("Character Exchange", "#C084FC");
  exchLabel.position.set(0, 5.15, 0);
  exchGroup.add(exchLabel);
  exchGroup.add(createContactShadow(2.9));
  group.add(exchGroup);

  // Rich biome scenery (multi-layered trees, rocks, ruins, Torii gates, Malevolent Shrine)
  addBiomeProps(group, island);

  return group;
}

function createFriendlyNpc(
  color: string,
  emblemColor: string,
  label: string,
  marker: string,
  variant: "quest" | "merchant"
): THREE.Group {
  const g = new THREE.Group();
  const robeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.58 });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#F1C9A5", roughness: 0.52 });
  const darkMat = new THREE.MeshStandardMaterial({ color: "#0F172A", roughness: 0.7 });

  // Ground shadow
  g.add(createContactShadow(1.35));

  // Tapered legs & robe skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.85, 1.3, 10), darkMat);
  skirt.position.y = 0.65;
  skirt.castShadow = true;
  g.add(skirt);

  // Upper torso coat
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.92), robeMat);
  body.position.y = 1.95;
  body.castShadow = true;
  g.add(body);

  // Arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.48), robeMat);
    arm.position.set(side * 0.98, 1.95, 0);
    arm.rotation.z = side * 0.14;
    g.add(arm);
  }

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02), skinMat);
  head.position.y = 3.22;
  head.castShadow = true;
  g.add(head);

  // Straw hat for Quest Giver / Hooded cap for Crater Merchant
  if (variant === "quest") {
    const brim = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 0.55, 16),
      new THREE.MeshStandardMaterial({ color: "#D9A85F", roughness: 0.8 })
    );
    brim.position.y = 3.85;
    g.add(brim);
    // Scroll held in hand
    const scroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: "#FEF3C7", roughness: 0.7 })
    );
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(0.9, 1.65, 0.45);
    g.add(scroll);
  } else {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 12, 10),
      new THREE.MeshStandardMaterial({ color: "#1E1B4B", roughness: 0.75 })
    );
    hood.position.set(0, 3.45, -0.05);
    g.add(hood);
  }

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.44, 0),
    new THREE.MeshBasicMaterial({ color: emblemColor })
  );
  diamond.position.y = 4.7;
  g.add(diamond);

  const sp = createNameSprite(`${marker} ${label}`, emblemColor);
  sp.position.y = 5.75;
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
      ? "#0284C7"
      : island.biome === "shinjuku" || island.biome === "shibuya"
      ? "#4F46E5"
      : "#15803D";

  const trunkMat = new THREE.MeshStandardMaterial({ map: getWoodPlankTex(), color: "#6E472B", roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.78 });
  const leafAltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(leafColor).offsetHSL(0.02, 0.05, 0.08),
    roughness: 0.78,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: getStoneTex(),
    color: island.rockColor,
    roughness: 0.88,
  });

  const rand = seededRand(island.id * 404);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + island.id * 0.4;
    const dist = island.radius * (0.58 + rand() * 0.22);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (z > island.radius * 0.5 && Math.abs(x) < 13) continue;
    if (Math.hypot(x - island.mountainOffset.x, z - island.mountainOffset.z) < island.mountainRadius + 2) continue;
    const y = sampleIslandHeightLocal(island, x, z);

    if (island.biome === "shibuya" || island.biome === "shinjuku" || island.biome === "school") {
      const h = 8 + (i % 4) * 5.2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(4.8, h, 4.8), stoneMat);
      b.position.set(x, y + h / 2 - 0.5, z);
      b.castShadow = true;
      b.receiveShadow = true;
      group.add(b);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(5.0, 0.48, 5.0),
        new THREE.MeshBasicMaterial({ color: island.accentColor })
      );
      trim.position.set(x, y + h - 1.2, z);
      group.add(trim);
    } else if (island.biome === "tomb" || island.biome === "sendai") {
      const h = 6.5 + (i % 3) * 3.8;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.35, h, 8), stoneMat);
      col.position.set(x, y + h / 2 - 0.3, z);
      col.castShadow = true;
      group.add(col);
    } else {
      // Multi-tiered realistic stylized tree
      const treeH = 3.8 + rand() * 2.0;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, treeH, 8), trunkMat);
      trunk.position.set(x, y + treeH / 2 - 0.2, z);
      trunk.castShadow = true;
      group.add(trunk);

      const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.5, 1), leafMat);
      c1.scale.set(1.15, 0.78, 1.15);
      c1.position.set(x, y + treeH + 0.6, z);
      c1.castShadow = true;
      group.add(c1);

      const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), leafAltMat);
      c2.position.set(x + 1.1, y + treeH + 1.7, z - 0.5);
      c2.castShadow = true;
      group.add(c2);

      const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), leafMat);
      c3.position.set(x - 0.9, y + treeH + 1.5, z + 0.7);
      group.add(c3);

      const sh = createContactShadow(2.8);
      sh.position.set(x, y + 0.09, z);
      group.add(sh);
    }
  }

  // Scattered realistic boulders
  for (let b = 0; b < 12; b++) {
    const a = rand() * Math.PI * 2;
    const d = 14 + rand() * (island.radius * 0.65);
    const rx = Math.cos(a) * d;
    const rz = Math.sin(a) * d;
    if (Math.hypot(rx - island.mountainOffset.x, rz - island.mountainOffset.z) < island.mountainRadius) continue;
    const ry = sampleIslandHeightLocal(island, rx, rz);
    const sz = 0.9 + rand() * 1.4;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 1), stoneMat);
    rock.scale.set(1.2, 0.72, 1.0);
    rock.position.set(rx, ry + sz * 0.3, rz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Grand Torii Gate at entrance
  if (
    island.biome === "harbor" ||
    island.biome === "maple" ||
    island.biome === "bridge" ||
    island.biome === "malevolent"
  ) {
    const toriiMat = new THREE.MeshStandardMaterial({
      color: island.biome === "malevolent" ? "#991B1B" : "#C81E1E",
      roughness: 0.42,
      metalness: 0.1,
    });
    const gate = new THREE.Group();
    gate.position.set(0, 2.0, 38);
    for (const px of [-4.4, 4.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 9.6, 12), toriiMat);
      p.position.set(px, 4.8, 0);
      p.castShadow = true;
      gate.add(p);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.95, 1.25), toriiMat);
    topBar.position.set(0, 9.5, 0);
    topBar.castShadow = true;
    gate.add(topBar);
    const subBar = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.55, 0.78), toriiMat);
    subBar.position.set(0, 7.8, 0);
    gate.add(subBar);
    group.add(gate);
  }

  // Sukuna's Malevolent Shrine landmark on Island 10
  if (island.isFinalBoss) {
    const shrine = new THREE.Group();
    shrine.position.set(0, 2.0, -4);
    const darkMat = new THREE.MeshStandardMaterial({ map: getWoodPlankTex(), color: "#450A0A", roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: "#FACC15", metalness: 0.75, roughness: 0.22 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(15, 1.9, 13), darkMat);
    base.position.y = 0.95;
    base.castShadow = true;
    base.receiveShadow = true;
    shrine.add(base);
    for (const px of [-5.2, 5.2]) {
      for (const pz of [-4.2, 4.2]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 9.8, 12), darkMat);
        col.position.set(px, 6.4, pz);
        col.castShadow = true;
        shrine.add(col);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 5.4, 4), darkMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 13.4, 0);
    roof.castShadow = true;
    shrine.add(roof);
    const skull = new THREE.Mesh(new THREE.OctahedronGeometry(1.75, 2), goldMat);
    skull.position.set(0, 10.4, 5.6);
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

  // Ground contact shadow for crisp visual grounding
  root.add(createContactShadow(1.4));

  const skinMat = new THREE.MeshStandardMaterial({ color: "#F2C8A2", roughness: 0.52 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.48 });
  const legMat = new THREE.MeshStandardMaterial({ color: "#0F172A", roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.52 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.38, 0.66), legMat);
  leftLeg.position.set(-0.36, 0.69, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.38, 0.66), legMat);
  rightLeg.position.set(0.36, 0.69, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 0.88), bodyMat);
  body.position.set(0, 2.18, 0);
  body.castShadow = true;
  root.add(body);

  // High collar detail
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.36, 10), legMat);
  collar.position.set(0, 3.05, 0);
  root.add(collar);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.44, 0.56), bodyMat);
  leftArm.position.set(-1.04, 2.14, 0);
  leftArm.castShadow = true;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.44, 0.56), bodyMat);
  rightArm.position.set(1.04, 2.14, 0);
  rightArm.castShadow = true;
  root.add(rightArm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), skinMat);
  head.position.set(0, 3.6, 0);
  head.castShadow = true;
  root.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.56, 1.16), hairMat);
  hair.position.set(0, 0.42, -0.02);
  head.add(hair);

  // Expressive spiky hair crown
  const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 5), hairMat);
  spike1.position.set(-0.28, 0.72, 0.12);
  spike1.rotation.z = 0.28;
  head.add(spike1);
  const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 5), hairMat);
  spike2.position.set(0.28, 0.72, 0.08);
  spike2.rotation.z = -0.24;
  head.add(spike2);

  // Eyes facing -Z
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#38BDF8" });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.08), eyeMat);
  eyeL.position.set(-0.23, 0.04, -0.53);
  head.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.08), eyeMat);
  eyeR.position.set(0.23, 0.04, -0.53);
  head.add(eyeR);

  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.065, 10, 32),
    new THREE.MeshBasicMaterial({ color: "#38BDF8", transparent: true, opacity: 0.45 })
  );
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.24;
  root.add(auraRing);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.55, -0.5);
  rightArm.add(weaponGroup);

  const accessoryGroup = new THREE.Group();
  root.add(accessoryGroup);

  let nameSprite: THREE.Sprite | null = null;
  if (labelText) {
    nameSprite = createNameSprite(labelText, "#F8FAFC");
    nameSprite.position.set(0, 5.2, 0);
    root.add(nameSprite);
  }

  const updateLook = (cId: string, wId: string | null, aId: string | null) => {
    const ch = getCharacterById(cId);
    bodyMat.color.set(ch.primaryColor);
    legMat.color.set(ch.secondaryColor);
    hairMat.color.set(ch.hairColor);
    eyeMat.color.set(ch.accentColor);
    (auraRing.material as THREE.MeshBasicMaterial).color.set(ch.accentColor);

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
        metalness: 0.65,
        roughness: 0.2,
      });
      if (wpn.style === "katana" || wpn.style === "cleaver") {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(wpn.style === "cleaver" ? 0.34 : 0.14, 0.22, 2.8),
          wMat
        );
        blade.position.set(0, 0, -1.25);
        weaponGroup.add(blade);
        const guard = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.18, 0.18),
          new THREE.MeshStandardMaterial({ color: "#FACC15", metalness: 0.8, roughness: 0.25 })
        );
        guard.position.set(0, 0, -0.05);
        weaponGroup.add(guard);
      } else if (wpn.style === "spear" || wpn.style === "staff") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.5, 10), wMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0, -1.0);
        weaponGroup.add(shaft);
      } else {
        const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), wMat);
        relic.position.set(0, 0, -0.5);
        weaponGroup.add(relic);
      }
    }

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
        roughness: 0.32,
        metalness: 0.2,
      });
      if (acc.id === "mahoraga-wheel" || acc.id === "sovereign-halo") {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.1, 10, 20), aMat);
        wheel.position.set(0, 4.65, 0.45);
        accessoryGroup.add(wheel);
      } else if (acc.id === "domain-wings") {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 0.2), aMat);
          wing.position.set(side * 1.45, 2.55, 0.65);
          wing.rotation.z = side * 0.28;
          accessoryGroup.add(wing);
        }
      } else if (acc.slot === "head") {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 1.18), aMat);
        band.position.set(0, 3.66, 0);
        accessoryGroup.add(band);
      } else if (acc.slot === "back") {
        const scarf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 1.15), aMat);
        scarf.position.set(0, 2.95, 0.22);
        accessoryGroup.add(scarf);
      } else {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 10, 32), aMat);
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
  const hullMat = new THREE.MeshStandardMaterial({ map: getWoodPlankTex(), color: "#78350F", roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#F59E0B", roughness: 0.35, metalness: 0.55 });
  const sailMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.75, side: THREE.DoubleSide });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 9.4), hullMat);
  hull.position.y = 0.2;
  hull.castShadow = true;
  boat.add(hull);

  // Side rails for richer silhouette
  for (const sx of [-2.05, 2.05]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 8.8), trimMat);
    rail.position.set(sx, 0.95, 0);
    boat.add(rail);
  }

  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.65, 3.6, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.position.set(0, 0.35, -5.5);
  boat.add(bow);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.8, 10), trimMat);
  mast.position.set(0, 5.0, -0.5);
  boat.add(mast);

  const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 6.4), sailMat);
  sail.position.set(0, 5.5, -0.3);
  boat.add(sail);

  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.5, 0),
    new THREE.MeshBasicMaterial({ color: "#38BDF8" })
  );
  lantern.position.set(0, 1.85, -6.1);
  boat.add(lantern);

  return boat;
}
