import * as THREE from "three";

function applyTextureDefaults(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Classic Roblox stud grid texture for sidewalks, baseplates, and building rooftops.
 */
export function createStudTexture(
  baseHex: string,
  maxAnisotropy: number,
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cells = 4;
  const step = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const cx = x * step + step * 0.5;
      const cy = y * step + step * 0.5;
      const r = step * 0.27;

      // Subtle bevel rim shadow
      ctx.beginPath();
      ctx.arc(cx + 1.5, cy + 2, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fill();

      // Stud top
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = baseHex;
      ctx.fill();

      // Top-left rim highlight
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, Math.PI * 0.9, Math.PI * 1.9);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Subtle seam
      ctx.strokeStyle = "rgba(0,0,0,0.06)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x * step, y * step, step, step);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, repeatX, repeatY);
}

/**
 * Asphalt avenue texture with dashed lane markers, double yellow centerline, and tire scuff grain.
 */
export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#262b36";
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt grain
  for (let i = 0; i < 4200; i++) {
    const gx = (i * 197) % w;
    const gy = (i * 353) % h;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.09)";
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Edge curb strips
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(10, 0, 10, h);
  ctx.fillRect(w - 20, 0, 10, h);

  // Double yellow center line
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(w * 0.5 - 12, 0, 8, h);
  ctx.fillRect(w * 0.5 + 4, 0, 8, h);

  // Dashed lane lines
  ctx.fillStyle = "rgba(241, 245, 249, 0.78)";
  for (let y = 16; y < h; y += 96) {
    ctx.fillRect(w * 0.25 - 4, y, 8, 48);
    ctx.fillRect(w * 0.75 - 4, y, 8, 48);
  }

  // Crosswalk stripes near top of segment
  ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
  for (let x = 36; x < w - 36; x += 48) {
    ctx.fillRect(x, 22, 26, 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, 1, 1);
}

/**
 * Procedural building facade texture with lit evening windows and subtle architectural banding.
 */
export function createBuildingTexture(
  wallHex: string,
  trimHex: string,
  windowWarm: string,
  maxAnisotropy: number,
  seed: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);

  // Horizontal concrete slab lines
  const rows = 8;
  const cols = 4;
  const rowH = h / rows;
  const colW = w / cols;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, r * rowH, w, 6);

    for (let c = 0; c < cols; c++) {
      const hash = ((r * 31 + c * 17 + seed * 13) % 100) / 100;
      const wx = c * colW + 10;
      const wy = r * rowH + 14;
      const ww = colW - 20;
      const wh = rowH - 26;

      // Dark window recess
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      if (hash > 0.38) {
        ctx.fillStyle = hash > 0.82 ? "#93c5fd" : windowWarm;
        ctx.fillRect(wx, wy, ww, wh);
        // Glass diagonal glint
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(wx, wy, ww * 0.4, wh);
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(wx, wy, ww, wh);
      }

      // Mullion divider
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an expressive Roblox-style front face decal.
 */
export function createFaceTexture(
  skinHex: string,
  variant: "panic" | "scream" | "sweat" | "gojo-blindfold" | "gojo-six-eyes" | "sukuna",
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  if (variant === "sukuna") {
    // Dark forehead & cheek tattoo markings
    ctx.fillStyle = "#090b10";
    // Forehead mark
    ctx.beginPath();
    ctx.moveTo(96, 18);
    ctx.lineTo(160, 18);
    ctx.lineTo(148, 52);
    ctx.lineTo(128, 36);
    ctx.lineTo(108, 52);
    ctx.closePath();
    ctx.fill();
    // Nose bridge line
    ctx.fillRect(118, 128, 20, 8);
    // Cheek curves
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#090b10";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(28, 118);
    ctx.quadraticCurveTo(64, 152, 86, 146);
    ctx.moveTo(228, 118);
    ctx.quadraticCurveTo(192, 152, 170, 146);
    ctx.stroke();

    // Glowing crimson eyes (main pair + lower extra pair)
    const drawCrimsonEye = (ex: number, ey: number, rw: number, rh: number) => {
      ctx.fillStyle = "#180509";
      ctx.beginPath();
      ctx.ellipse(ex, ey, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.ellipse(ex, ey, rw * 0.62, rh * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fecaca";
      ctx.beginPath();
      ctx.arc(ex - rw * 0.15, ey - rh * 0.15, Math.max(2, rh * 0.28), 0, Math.PI * 2);
      ctx.fill();
    };
    drawCrimsonEye(84, 92, 22, 12);
    drawCrimsonEye(172, 92, 22, 12);
    drawCrimsonEye(86, 126, 14, 7);
    drawCrimsonEye(170, 126, 14, 7);

    // Menacing jagged grin
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#090b10";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(74, 182);
    ctx.quadraticCurveTo(128, 224, 182, 176);
    ctx.quadraticCurveTo(128, 194, 74, 182);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (variant === "gojo-blindfold") {
    // Sleek black blindfold band
    ctx.fillStyle = "#090b10";
    ctx.fillRect(0, 62, size, 88);
    // Subtle fabric fold sheen
    ctx.fillStyle = "rgba(148,163,184,0.16)";
    ctx.fillRect(0, 72, size, 8);
    ctx.fillRect(0, 126, size, 5);
    // Confident Gojo smirk
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(86, 186);
    ctx.quadraticCurveTo(132, 206, 174, 174);
    ctx.stroke();
  } else if (variant === "gojo-six-eyes") {
    // Glowing Six Eyes cyan irises + smug grin
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(62, 92, 46, 26);
    ctx.fillRect(148, 92, 46, 26);

    const drawEye = (ex: number) => {
      const grad = ctx.createRadialGradient(ex, 105, 3, ex, 105, 22);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.35, "#38bdf8");
      grad.addColorStop(0.7, "#0284c7");
      grad.addColorStop(1, "rgba(2,132,199,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ex, 105, 22, 0, Math.PI * 2);
      ctx.fill();
      // White lashes
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(ex - 24, 86, 48, 6);
    };
    drawEye(85);
    drawEye(171);

    // Wide cocky grin
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(82, 176);
    ctx.quadraticCurveTo(128, 220, 174, 172);
    ctx.quadraticCurveTo(128, 190, 82, 176);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (variant === "panic") {
    // Wide startled eyes + wavy open mouth
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(86, 98, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(170, 98, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny terrified pupils
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.arc(88, 100, 6, 0, Math.PI * 2);
    ctx.arc(168, 100, 6, 0, Math.PI * 2);
    ctx.fill();

    // Raised panicked eyebrows
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(60, 62);
    ctx.lineTo(106, 52);
    ctx.moveTo(196, 62);
    ctx.lineTo(150, 52);
    ctx.stroke();

    // Screaming O mouth
    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.ellipse(128, 180, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.ellipse(128, 198, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === "scream") {
    // Classic Roblox >_< panic scream
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(68, 86);
    ctx.lineTo(102, 104);
    ctx.lineTo(68, 122);
    ctx.moveTo(188, 86);
    ctx.lineTo(154, 104);
    ctx.lineTo(188, 122);
    ctx.stroke();

    // Huge comic shouting mouth
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(78, 152, 100, 64, 24);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(88, 158, 80, 12);
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.ellipse(128, 200, 32, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Blue comic tear drop
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(54, 126, 9, 0, Math.PI * 2);
    ctx.arc(202, 126, 9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Sweat drop + wide grimace
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.arc(88, 100, 11, 0, Math.PI * 2);
    ctx.arc(168, 100, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(85, 96, 4, 0, Math.PI * 2);
    ctx.arc(165, 96, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(64, 72);
    ctx.lineTo(106, 62);
    ctx.moveTo(192, 72);
    ctx.lineTo(150, 62);
    ctx.stroke();

    // Grimacing teeth rectangle
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(78, 160, 100, 38, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(78, 179);
    ctx.lineTo(178, 179);
    ctx.moveTo(108, 160);
    ctx.lineTo(108, 198);
    ctx.moveTo(148, 160);
    ctx.lineTo(148, 198);
    ctx.stroke();

    // Big blue sweat drop on forehead
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(202, 42);
    ctx.quadraticCurveTo(220, 74, 202, 86);
    ctx.quadraticCurveTo(184, 74, 202, 42);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural cosmic starfield + indigo nebula texture for Unlimited Void Domain Expansion.
 */
export function createDomainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#020617");
  grad.addColorStop(0.45, "#0f172a");
  grad.addColorStop(0.75, "#1e1b4b");
  grad.addColorStop(1, "#020617");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cyan & violet nebula swirls
  const blobs = [
    { x: 140, y: 120, r: 95, c: "rgba(56, 189, 248, 0.24)" },
    { x: 340, y: 110, r: 120, c: "rgba(168, 85, 247, 0.22)" },
    { x: 250, y: 170, r: 80, c: "rgba(255, 255, 255, 0.14)" },
  ];
  for (const b of blobs) {
    const bg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r);
    bg.addColorStop(0, b.c);
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp stars & streaks
  for (let i = 0; i < 240; i++) {
    const sx = (i * 197 + 41) % w;
    const sy = (i * 131 + 17) % h;
    const sr = (i % 7 === 0) ? 2.2 : 1.0;
    ctx.fillStyle = i % 5 === 0 ? "#bae6fd" : i % 9 === 0 ? "#e9d5ff" : "#ffffff";
    ctx.fillRect(sx, sy, sr, sr);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

