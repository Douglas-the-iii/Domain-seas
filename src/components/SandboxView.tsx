import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import type { BotConfig, DriveKey, TileType, WorldState } from "../types";

interface SandboxViewProps {
  world: WorldState;
  config: BotConfig;
  running: boolean;
  speed: 1 | 2 | 4;
  onToggleRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onChangeSpeed: (s: 1 | 2 | 4) => void;
  onChangeDrive: (key: DriveKey, value: number) => void;
  onPlaceTool: (x: number, y: number, tool: BrushTool) => void;
}

export type BrushTool = "tree" | "iron" | "berry" | "lava" | "creeper" | "grass";

const BRUSH_TOOLS: Array<{ id: BrushTool; label: string; swatch: string }> = [
  { id: "tree", label: "Oak Tree", swatch: "#2E7D32" },
  { id: "iron", label: "Iron Ore", swatch: "#78716C" },
  { id: "berry", label: "Berries", swatch: "#DC2626" },
  { id: "lava", label: "Lava", swatch: "#EA580C" },
  { id: "creeper", label: "Creeper", swatch: "#16A34A" },
  { id: "grass", label: "Clear", swatch: "#84CC16" },
];

const DRIVE_LABELS: Record<DriveKey, { label: string; color: string }> = {
  safety: { label: "Safety", color: "#DC2626" },
  hunger: { label: "Hunger", color: "#D97706" },
  gather: { label: "Gather", color: "#16A34A" },
  build: { label: "Build", color: "#2563EB" },
  curiosity: { label: "Curiosity", color: "#0D9488" },
};

function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: TileType,
  x: number,
  y: number,
  size: number,
  tick: number
) {
  const px = x * size;
  const py = y * size;
  const checker = (x + y) % 2 === 0;

  // Ground base
  if (tile === "water") {
    ctx.fillStyle = (x + y + Math.floor(tick / 2)) % 2 === 0 ? "#3B82F6" : "#2563EB";
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(px + size * 0.18, py + size * 0.3, size * 0.35, 2);
    return;
  }

  if (tile === "sand") {
    ctx.fillStyle = checker ? "#E7D5A3" : "#DFC993";
    ctx.fillRect(px, py, size, size);
    return;
  }

  if (tile === "lava") {
    ctx.fillStyle = (x + tick) % 2 === 0 ? "#EA580C" : "#DC2626";
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = "#FACC15";
    ctx.fillRect(px + size * 0.2, py + size * 0.22, size * 0.32, size * 0.18);
    ctx.fillRect(px + size * 0.52, py + size * 0.62, size * 0.24, size * 0.16);
    return;
  }

  // Default lush grass tile
  ctx.fillStyle = checker ? "#8FBF60" : "#86B657";
  ctx.fillRect(px, py, size, size);

  if (tile === "grass") {
    // Subtle blade speckle
    if ((x * 7 + y * 13) % 5 === 0) {
      ctx.fillStyle = "rgba(45, 90, 39, 0.25)";
      ctx.fillRect(px + size * 0.3, py + size * 0.4, 2, 3);
      ctx.fillRect(px + size * 0.65, py + size * 0.7, 2, 2);
    }
    return;
  }

  if (tile === "tree") {
    // Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.2)";
    ctx.fillRect(px + size * 0.18, py + size * 0.65, size * 0.68, size * 0.26);
    // Trunk
    ctx.fillStyle = "#6B4423";
    ctx.fillRect(px + size * 0.4, py + size * 0.55, size * 0.2, size * 0.32);
    // Canopy layers
    ctx.fillStyle = "#2E6F32";
    ctx.fillRect(px + size * 0.14, py + size * 0.12, size * 0.72, size * 0.52);
    ctx.fillStyle = "#3E8E41";
    ctx.fillRect(px + size * 0.22, py + size * 0.08, size * 0.52, size * 0.34);
    ctx.fillStyle = "#56AB4B";
    ctx.fillRect(px + size * 0.28, py + size * 0.12, size * 0.2, size * 0.14);
    return;
  }

  if (tile === "stone") {
    ctx.fillStyle = "#64748B";
    ctx.fillRect(px + size * 0.16, py + size * 0.24, size * 0.68, size * 0.58);
    ctx.fillStyle = "#94A3B8";
    ctx.fillRect(px + size * 0.2, py + size * 0.24, size * 0.58, size * 0.24);
    ctx.fillStyle = "#475569";
    ctx.fillRect(px + size * 0.16, py + size * 0.68, size * 0.68, size * 0.14);
    return;
  }

  if (tile === "iron") {
    ctx.fillStyle = "#64748B";
    ctx.fillRect(px + size * 0.14, py + size * 0.2, size * 0.72, size * 0.62);
    ctx.fillStyle = "#94A3B8";
    ctx.fillRect(px + size * 0.18, py + size * 0.2, size * 0.62, size * 0.22);
    // Copper/iron flecks
    ctx.fillStyle = "#E2C6A6";
    ctx.fillRect(px + size * 0.26, py + size * 0.34, size * 0.16, size * 0.12);
    ctx.fillRect(px + size * 0.56, py + size * 0.5, size * 0.16, size * 0.14);
    ctx.fillRect(px + size * 0.32, py + size * 0.62, size * 0.12, size * 0.1);
    return;
  }

  if (tile === "berry") {
    ctx.fillStyle = "#1E5631";
    ctx.fillRect(px + size * 0.2, py + size * 0.28, size * 0.6, size * 0.5);
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(px + size * 0.28, py + size * 0.38, 4, 4);
    ctx.fillRect(px + size * 0.58, py + size * 0.36, 4, 4);
    ctx.fillRect(px + size * 0.44, py + size * 0.58, 4, 4);
    return;
  }

  if (tile === "wall") {
    ctx.fillStyle = "#8D633A";
    ctx.fillRect(px + 2, py + 2, size - 4, size - 4);
    ctx.fillStyle = "#B08250";
    ctx.fillRect(px + 4, py + 4, size - 8, size * 0.34);
    ctx.strokeStyle = "#5C3D1E";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5);
    return;
  }

  if (tile === "craft") {
    ctx.fillStyle = "#7C4A22";
    ctx.fillRect(px + size * 0.12, py + size * 0.14, size * 0.76, size * 0.72);
    ctx.fillStyle = "#C18D56";
    ctx.fillRect(px + size * 0.12, py + size * 0.14, size * 0.76, size * 0.28);
    ctx.strokeStyle = "#4A2B12";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + size * 0.37, py + size * 0.14);
    ctx.lineTo(px + size * 0.37, py + size * 0.42);
    ctx.moveTo(px + size * 0.63, py + size * 0.14);
    ctx.lineTo(px + size * 0.63, py + size * 0.42);
    ctx.stroke();
    return;
  }

  if (tile === "chest") {
    ctx.fillStyle = "#925D24";
    ctx.fillRect(px + size * 0.18, py + size * 0.24, size * 0.64, size * 0.54);
    ctx.strokeStyle = "#3E2712";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + size * 0.18, py + size * 0.24, size * 0.64, size * 0.54);
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(px + size * 0.45, py + size * 0.46, size * 0.1, size * 0.12);
  }
}

export const SandboxView: React.FC<SandboxViewProps> = ({
  world,
  config,
  running,
  speed,
  onToggleRun,
  onStep,
  onReset,
  onChangeSpeed,
  onChangeDrive,
  onPlaceTool,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeBrush, setActiveBrush] = useState<BrushTool>("creeper");
  const TILE_SIZE = 32;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const widthPx = world.width * TILE_SIZE;
    const heightPx = world.height * TILE_SIZE;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = widthPx * dpr;
    canvas.height = heightPx * dpr;
    ctx.scale(dpr, dpr);

    // 1. Tiles
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        drawTile(ctx, world.tiles[y][x], x, y, TILE_SIZE, world.tick);
        if (!world.explored[y][x]) {
          ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
          ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // 2. Subtle grid
    ctx.strokeStyle = "rgba(15, 23, 42, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= world.width; x++) {
      ctx.beginPath();
      ctx.moveTo(x * TILE_SIZE + 0.5, 0);
      ctx.lineTo(x * TILE_SIZE + 0.5, heightPx);
      ctx.stroke();
    }
    for (let y = 0; y <= world.height; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * TILE_SIZE + 0.5);
      ctx.lineTo(widthPx, y * TILE_SIZE + 0.5);
      ctx.stroke();
    }

    // 3. Perception radius ring
    const bx = world.bot.x * TILE_SIZE + TILE_SIZE / 2;
    const by = world.bot.y * TILE_SIZE + TILE_SIZE / 2;
    ctx.save();
    ctx.strokeStyle = "rgba(22, 163, 74, 0.45)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bx, by, config.perceptionRadius * TILE_SIZE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4. Target vector line
    if (world.bot.target) {
      const tx = world.bot.target.x * TILE_SIZE + TILE_SIZE / 2;
      const ty = world.bot.target.y * TILE_SIZE + TILE_SIZE / 2;
      ctx.save();
      ctx.strokeStyle = DRIVE_LABELS[world.bot.currentDrive].color;
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Mobs
    for (const mob of world.mobs) {
      const mx = mob.x * TILE_SIZE;
      const my = mob.y * TILE_SIZE;
      if (mob.kind === "creeper") {
        ctx.fillStyle = "#16A34A";
        ctx.fillRect(mx + 6, my + 5, 20, 22);
        ctx.strokeStyle = "#064E3B";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mx + 6, my + 5, 20, 22);
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(mx + 10, my + 10, 4, 4);
        ctx.fillRect(mx + 18, my + 10, 4, 4);
        ctx.fillRect(mx + 13, my + 14, 6, 4);
        ctx.fillRect(mx + 11, my + 18, 3, 5);
        ctx.fillRect(mx + 18, my + 18, 3, 5);
      } else {
        ctx.fillStyle = "#3F6212";
        ctx.fillRect(mx + 6, my + 5, 20, 22);
        ctx.strokeStyle = "#1A2E05";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mx + 6, my + 5, 20, 22);
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(mx + 10, my + 12, 4, 3);
        ctx.fillRect(mx + 18, my + 12, 4, 3);
      }
    }

    // 6. CogBot Avatar
    const ox = world.bot.x * TILE_SIZE;
    const oy = world.bot.y * TILE_SIZE;
    ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
    ctx.fillRect(ox + 6, oy + 24, 20, 6);

    ctx.fillStyle = "#0F172A";
    ctx.fillRect(ox + 5, oy + 4, 22, 22);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(ox + 8, oy + 7, 16, 16);
    // Visor
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(ox + 10, oy + 11, 12, 6);
    // Optical sensors colored by active drive
    ctx.fillStyle = DRIVE_LABELS[world.bot.currentDrive].color;
    ctx.fillRect(ox + 11, oy + 13, 3, 2);
    ctx.fillRect(ox + 18, oy + 13, 3, 2);
    // Antenna
    ctx.fillStyle = "#16A34A";
    ctx.fillRect(ox + 15, oy + 1, 2, 4);
  }, [world, config.perceptionRadius]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = world.width / rect.width;
    const scaleY = world.height / rect.height;
    const gx = Math.floor((e.clientX - rect.left) * scaleX);
    const gy = Math.floor((e.clientY - rect.top) * scaleY);
    if (gx >= 0 && gx < world.width && gy >= 0 && gy < world.height) {
      onPlaceTool(gx, gy, activeBrush);
    }
  };

  const exploredPct = Math.round((world.bot.exploredCount / (world.width * world.height)) * 100);

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Cognitive Sandbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Test {config.botName}&rsquo;s live OpenCog AtomSpace perception and OpenPsi drive selection before deploying to a server.
          </p>
        </div>

        {/* Simulation controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleRun}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? "Pause" : "Run Bot"}
          </button>
          <button
            onClick={onStep}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <StepForward className="w-3.5 h-3.5" />
            Step
          </button>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md">
            {([1, 2, 4] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors tabular-nums cursor-pointer ${
                  speed === s
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <button
            onClick={onReset}
            title="Reset world"
            className="inline-flex items-center justify-center p-2 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main split: Canvas + OpenPsi panel */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Brush toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-slate-500 mr-1">Click map to place:</span>
              {BRUSH_TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  onClick={() => setActiveBrush(tool.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeBrush === tool.id
                      ? "bg-white border-slate-900 text-slate-900"
                      : "bg-transparent border-transparent text-slate-600 hover:bg-white hover:border-slate-200"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
                    style={{ backgroundColor: tool.swatch }}
                    aria-hidden="true"
                  />
                  {tool.label}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
              Tick {world.tick} · ({world.bot.x}, {world.bot.y})
            </div>
          </div>

          {/* Canvas viewport */}
          <div className="p-4 bg-slate-100/60 flex justify-center overflow-x-auto">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="w-full max-w-[704px] h-auto rounded border border-slate-300 cursor-crosshair block"
              style={{ imageRendering: "pixelated" }}
            />
          </div>

          {/* Current action readout strip */}
          <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <span className="font-medium text-slate-900">Active Goal:</span>
              <span className="font-mono text-emerald-700 font-medium">
                {DRIVE_LABELS[world.bot.currentDrive].label}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{world.bot.currentAction}</span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600">
              <span>HP {world.bot.health}/20</span>
              <span aria-hidden="true" className="text-slate-300">/</span>
              <span>Food {world.bot.food}/20</span>
              <span aria-hidden="true" className="text-slate-300">/</span>
              <span>Map {exploredPct}%</span>
            </div>
          </div>
        </div>

        {/* Right column: OpenPsi + Inventory */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">OpenPsi Drive Weights</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust weights to shift behavior live and update exported MeTTa/Scheme files.
              </p>
            </div>
            <div className="space-y-3.5">
              {(Object.keys(DRIVE_LABELS) as DriveKey[]).map((key) => {
                const meta = DRIVE_LABELS[key];
                const urge = world.bot.urges[key];
                const weight = config.drives[key];
                const isWinner = world.bot.currentDrive === key;
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${isWinner ? "text-slate-900" : "text-slate-700"}`}>
                        {meta.label}
                        {isWinner ? " (active)" : ""}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        w {weight.toFixed(2)} · urge {(urge * 100).toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={weight}
                      onChange={(e) => onChangeDrive(key, Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                    />
                    <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{ width: `${Math.round(urge * 100)}%`, backgroundColor: meta.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Bot Inventory</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <dt className="text-slate-600">Oak Logs</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.bot.inventory.wood}</dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <dt className="text-slate-600">Planks</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.bot.inventory.planks}</dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <dt className="text-slate-600">Stone</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.bot.inventory.stone}</dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <dt className="text-slate-600">Iron Ore</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.bot.inventory.iron}</dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-slate-600">Berries</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.bot.inventory.berries}</dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-slate-600">Atoms</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">{world.atoms.length}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Decision Trace Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Cognitive Decisions</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {world.logs.length} events
          </span>
        </div>
        <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
          {world.logs.map((entry, idx) => (
            <div key={`${entry.tick}-${idx}`} className="px-5 py-2.5 flex items-center gap-4 text-xs">
              <span className="font-mono tabular-nums text-slate-400 w-14 shrink-0">
                T{entry.tick}
              </span>
              <span
                className="font-medium w-20 shrink-0 capitalize"
                style={{ color: DRIVE_LABELS[entry.drive].color }}
              >
                {entry.drive}
              </span>
              <span className="text-slate-700 truncate">{entry.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
