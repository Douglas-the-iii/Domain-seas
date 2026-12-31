import React, { useCallback, useEffect, useState } from "react";
import {
  Blocks,
  BookOpen,
  Boxes,
  Download,
  FolderGit2,
  Menu,
  Network,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AtomSpaceView } from "./components/AtomSpaceView";
import { ConfigView } from "./components/ConfigView";
import { GuideView } from "./components/GuideView";
import { RepoExportView } from "./components/RepoExportView";
import { type BrushTool, SandboxView } from "./components/SandboxView";
import { SkillsView } from "./components/SkillsView";
import { DomainSeasGame } from "./domainSeas/DomainSeasGame";
import { GojoChaseScene } from "./roblox/GojoChaseScene";
import { createInitialWorld, stepSimulation } from "./lib/cogEngine";
import { DEFAULT_CONFIG, ROLE_PRESETS, STARTER_SKILLS } from "./lib/defaults";
import { downloadRepoAsZip } from "./lib/repoGenerator";
import type { ActiveSection, BotConfig, BotRoleId, CustomSkill, DriveKey, WorldState } from "./types";

const CONFIG_KEY = "cogcraft_config_v1";
const SKILLS_KEY = "cogcraft_skills_v1";

function loadConfig(): BotConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BotConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      drives: { ...DEFAULT_CONFIG.drives, ...(parsed.drives || {}) },
      safety: { ...DEFAULT_CONFIG.safety, ...(parsed.safety || {}) },
      repo: { ...DEFAULT_CONFIG.repo, ...(parsed.repo || {}) },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadSkills(): CustomSkill[] {
  try {
    const raw = localStorage.getItem(SKILLS_KEY);
    if (!raw) return STARTER_SKILLS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : STARTER_SKILLS;
  } catch {
    return STARTER_SKILLS;
  }
}

const NAV_ITEMS: Array<{ id: ActiveSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "sandbox", label: "Sandbox", icon: Blocks },
  { id: "atomspace", label: "AtomSpace", icon: Network },
  { id: "skills", label: "Rules & Skills", icon: Boxes },
  { id: "config", label: "Configuration", icon: SlidersHorizontal },
  { id: "repo", label: "GitHub Repo", icon: FolderGit2 },
  { id: "guide", label: "MC Setup Guide", icon: BookOpen },
];

export default function App() {
  const [appMode, setAppMode] = useState<"domain-seas" | "roblox" | "cogcraft">("domain-seas");
  const [section, setSection] = useState<ActiveSection>("sandbox");
  const [config, setConfig] = useState<BotConfig>(loadConfig);
  const [skills, setSkills] = useState<CustomSkill[]>(loadSkills);
  const [world, setWorld] = useState<WorldState>(() => createInitialWorld());
  const [running, setRunning] = useState<boolean>(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Persist config & skills
  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(SKILLS_KEY, JSON.stringify(skills));
    } catch {
      // Ignore quota errors
    }
  }, [skills]);

  // Live OpenCog cognitive simulation tick loop
  useEffect(() => {
    if (!running) return;
    const intervalMs = Math.max(120, Math.round(config.tickRateMs / speed));
    const timer = window.setInterval(() => {
      setWorld((prev) => stepSimulation(prev, config));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [running, speed, config]);

  const handleStep = useCallback(() => {
    setRunning(false);
    setWorld((prev) => stepSimulation(prev, config));
  }, [config]);

  const handleReset = useCallback(() => {
    const seed = Math.floor(1000 + Math.random() * 9000);
    setWorld(createInitialWorld(seed));
  }, []);

  const handleChangeDrive = useCallback((key: DriveKey, value: number) => {
    setConfig((prev) => ({
      ...prev,
      drives: {
        ...prev.drives,
        [key]: value,
      },
    }));
  }, []);

  const handleApplyRole = useCallback((roleId: BotRoleId) => {
    const preset = ROLE_PRESETS.find((r) => r.id === roleId);
    if (!preset) return;
    setConfig((prev) => ({
      ...prev,
      role: roleId,
      drives: { ...preset.drives },
    }));
  }, []);

  const handlePlaceTool = useCallback((x: number, y: number, tool: BrushTool) => {
    setWorld((prev) => {
      if (tool === "creeper") {
        const mobId = `creeper-${Date.now()}`;
        return {
          ...prev,
          mobs: [...prev.mobs.slice(-6), { id: mobId, kind: "creeper", x, y }],
          logs: [
            { tick: prev.tick, drive: "safety", message: `Spawned creeper at (${x}, ${y}).` },
            ...prev.logs.slice(0, 39),
          ],
        };
      }
      const nextTiles = prev.tiles.map((row) => [...row]);
      nextTiles[y][x] = tool;
      return {
        ...prev,
        tiles: nextTiles,
      };
    });
  }, []);

  const handleAddSkill = useCallback((skill: CustomSkill) => {
    setSkills((prev) => {
      const deduped = prev.filter((s) => s.id !== skill.id);
      return [skill, ...deduped];
    });
  }, []);

  const handleRemoveSkill = useCallback((id: string) => {
    setSkills((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleQuickDownload = useCallback(async () => {
    setExporting(true);
    try {
      await downloadRepoAsZip(config, skills);
    } finally {
      setExporting(false);
    }
  }, [config, skills]);

  const currentNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = section === item.id;
        return (
          <button
            key={item.id}
            onClick={() => {
              setSection(item.id);
              onSelect?.();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  if (appMode === "domain-seas") {
    return (
      <DomainSeasGame
        onOpenLegacyGojo={() => setAppMode("roblox")}
        onOpenCogCraft={() => setAppMode("cogcraft")}
      />
    );
  }

  if (appMode === "roblox") {
    return <GojoChaseScene onOpenCogCraft={() => setAppMode("cogcraft")} />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <a
            href="#sandbox"
            onClick={(e) => {
              e.preventDefault();
              setSection("sandbox");
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CogCraft
          </a>
        </div>

        {renderNav()}

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-2.5">
          <button
            type="button"
            onClick={() => setAppMode("domain-seas")}
            className="w-full px-3 py-1.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 font-semibold transition-colors cursor-pointer"
          >
            Open Domain Seas
          </button>
          <button
            type="button"
            onClick={() => setAppMode("roblox")}
            className="w-full px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-medium transition-colors cursor-pointer"
          >
            Open Gojo Chase 3D
          </button>
          <div className="space-y-0.5">
            <div className="font-mono text-slate-700 truncate">{config.repo.repoName}</div>
            <div>
              {config.engine === "hyperon" ? "Hyperon MeTTa" : "Classic AtomSpace"}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>MC {config.mcVersion}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span
                className="text-lg font-bold tracking-tight text-slate-900"
                style={{ fontFamily: "var(--font-display)" }}
              >
                CogCraft
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNav(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left — Primary action right */}
        <header className="h-14 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-white flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0">{config.botName}</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{currentNav.label}</span>
            </div>
          </div>

          <button
            onClick={handleQuickDownload}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:bg-slate-400"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? "Packaging..." : "Download Repo"}</span>
          </button>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {section === "sandbox" && (
            <SandboxView
              world={world}
              config={config}
              running={running}
              speed={speed}
              onToggleRun={() => setRunning((r) => !r)}
              onStep={handleStep}
              onReset={handleReset}
              onChangeSpeed={setSpeed}
              onChangeDrive={handleChangeDrive}
              onPlaceTool={handlePlaceTool}
            />
          )}
          {section === "atomspace" && <AtomSpaceView world={world} config={config} />}
          {section === "skills" && (
            <SkillsView
              config={config}
              skills={skills}
              onAddSkill={handleAddSkill}
              onRemoveSkill={handleRemoveSkill}
            />
          )}
          {section === "config" && (
            <ConfigView
              config={config}
              onUpdate={setConfig}
              onApplyRole={handleApplyRole}
            />
          )}
          {section === "repo" && <RepoExportView config={config} skills={skills} />}
          {section === "guide" && <GuideView config={config} skills={skills} />}
        </main>
      </div>
    </div>
  );
}
