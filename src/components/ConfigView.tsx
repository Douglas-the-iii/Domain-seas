import React from "react";
import { MC_VERSIONS, ROLE_PRESETS } from "../lib/defaults";
import type { BotConfig, BotRoleId } from "../types";

interface ConfigViewProps {
  config: BotConfig;
  onUpdate: (next: BotConfig) => void;
  onApplyRole: (roleId: BotRoleId) => void;
}

export const ConfigView: React.FC<ConfigViewProps> = ({ config, onUpdate, onApplyRole }) => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Bot Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure Minecraft server connection details, OpenCog engine preference, server safeguards, and GitHub repository metadata.
        </p>
      </div>

      {/* Role presets */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Cognitive Role Preset</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ROLE_PRESETS.map((preset) => {
            const active = config.role === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyRole(preset.id)}
                className={`text-left p-4 rounded-md border transition-colors cursor-pointer ${
                  active
                    ? "border-emerald-600 bg-emerald-50/50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">{preset.label}</div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{preset.summary}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Server & OpenCog engine */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Minecraft Server &amp; OpenCog Engine</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Bot Username</span>
            <input
              type="text"
              value={config.botName}
              onChange={(e) => onUpdate({ ...config, botName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Minecraft Version</span>
            <select
              value={config.mcVersion}
              onChange={(e) => onUpdate({ ...config, mcVersion: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              {MC_VERSIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Server Host</span>
            <input
              type="text"
              value={config.serverHost}
              onChange={(e) => onUpdate({ ...config, serverHost: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Server Port</span>
            <input
              type="number"
              value={config.serverPort}
              onChange={(e) => onUpdate({ ...config, serverPort: Number(e.target.value) || 25565 })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">OpenCog Backend</span>
            <select
              value={config.engine}
              onChange={(e) =>
                onUpdate({ ...config, engine: e.target.value as BotConfig["engine"] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="hyperon">OpenCog Hyperon (MeTTa)</option>
              <option value="classic">OpenCog Classic (AtomSpace + Scheme)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Authentication Mode</span>
            <select
              value={config.authMode}
              onChange={(e) =>
                onUpdate({ ...config, authMode: e.target.value as BotConfig["authMode"] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="offline">Offline / Local Dev Server</option>
              <option value="microsoft">Microsoft Account (Licensed Servers)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Perception Radius ({config.perceptionRadius} blocks)
            </span>
            <input
              type="range"
              min={3}
              max={7}
              value={config.perceptionRadius}
              onChange={(e) => onUpdate({ ...config, perceptionRadius: Number(e.target.value) })}
              className="w-full accent-slate-900 cursor-pointer"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Cognitive Tick Interval ({config.tickRateMs} ms)
            </span>
            <input
              type="range"
              min={250}
              max={1500}
              step={50}
              value={config.tickRateMs}
              onChange={(e) => onUpdate({ ...config, tickRateMs: Number(e.target.value) })}
              className="w-full accent-slate-900 cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* Server Safeguards */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Server Safety &amp; Rate Limits</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Max Actions / Second</span>
            <input
              type="number"
              min={1}
              max={10}
              value={config.safety.maxActionsPerSecond}
              onChange={(e) =>
                onUpdate({
                  ...config,
                  safety: { ...config.safety, maxActionsPerSecond: Number(e.target.value) || 4 },
                })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Chat Cooldown (sec)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={config.safety.chatCooldownSeconds}
              onChange={(e) =>
                onUpdate({
                  ...config,
                  safety: { ...config.safety, chatCooldownSeconds: Number(e.target.value) || 8 },
                })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Lava Safe Radius</span>
            <input
              type="number"
              min={1}
              max={5}
              value={config.safety.avoidLavaRadius}
              onChange={(e) =>
                onUpdate({
                  ...config,
                  safety: { ...config.safety, avoidLavaRadius: Number(e.target.value) || 2 },
                })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {[
            { key: "announceAsBot", label: "Announce as automated bot when joining" },
            { key: "autoReconnect", label: "Auto-reconnect after server restarts" },
            { key: "allowPvp", label: "Allow PvP combat against players" },
            { key: "allowBlockBreakingNearSpawn", label: "Allow breaking blocks near spawn" },
          ].map((item) => {
            const k = item.key as "announceAsBot" | "autoReconnect" | "allowPvp" | "allowBlockBreakingNearSpawn";
            return (
              <label
                key={k}
                className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer py-1"
              >
                <input
                  type="checkbox"
                  checked={config.safety[k]}
                  onChange={(e) =>
                    onUpdate({
                      ...config,
                      safety: { ...config.safety, [k]: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                {item.label}
              </label>
            );
          })}
        </div>
      </section>

      {/* GitHub Metadata */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">GitHub Repository Metadata</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">GitHub Username or Org</span>
            <input
              type="text"
              value={config.repo.githubOwner}
              onChange={(e) =>
                onUpdate({ ...config, repo: { ...config.repo, githubOwner: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Repository Name</span>
            <input
              type="text"
              value={config.repo.repoName}
              onChange={(e) =>
                onUpdate({ ...config, repo: { ...config.repo, repoName: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Author Name</span>
            <input
              type="text"
              value={config.repo.authorName}
              onChange={(e) =>
                onUpdate({ ...config, repo: { ...config.repo, authorName: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Open-Source License</span>
            <select
              value={config.repo.license}
              onChange={(e) =>
                onUpdate({
                  ...config,
                  repo: { ...config.repo, license: e.target.value as BotConfig["repo"]["license"] },
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="MIT">MIT</option>
              <option value="Apache-2.0">Apache-2.0</option>
              <option value="GPL-3.0">GPL-3.0</option>
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Repository Description</span>
          <textarea
            rows={2}
            value={config.repo.summary}
            onChange={(e) =>
              onUpdate({ ...config, repo: { ...config.repo, summary: e.target.value } })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </label>
      </section>
    </div>
  );
};
