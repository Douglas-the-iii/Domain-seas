import React, { useState } from "react";
import { Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import type { BotConfig, CustomSkill } from "../types";

interface SkillsViewProps {
  config: BotConfig;
  skills: CustomSkill[];
  onAddSkill: (skill: CustomSkill) => void;
  onRemoveSkill: (id: string) => void;
}

const EXAMPLE_PROMPTS = [
  "Harvest mature wheat near water and replant seeds",
  "Place torches along dark camp paths every 6 blocks",
  "Deposit excess iron ore and logs into the base chest",
  "Greet nearby players once politely and step aside",
];

export const SkillsView: React.FC<SkillsViewProps> = ({
  config,
  skills,
  onAddSkill,
  onRemoveSkill,
}) => {
  const [selectedId, setSelectedId] = useState<string>(skills[0]?.id || "");
  const [codeTab, setCodeTab] = useState<"metta" | "scheme" | "js">("metta");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedSkill = skills.find((s) => s.id === selectedId) || skills[0] || null;

  const activeCode = selectedSkill
    ? codeTab === "metta"
      ? selectedSkill.mettaCode
      : codeTab === "scheme"
        ? selectedSkill.schemeCode
        : selectedSkill.mineflayerJs
    : "";

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/synthesize-skill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleaned,
          botName: config.botName,
          engine: config.engine,
          mcVersion: config.mcVersion,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.skill) {
        throw new Error(data?.error || "Could not generate skill module.");
      }

      onAddSkill(data.skill);
      setSelectedId(data.skill.id);
      setPrompt("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate skill.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!activeCode) return;
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Rules &amp; Skills
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Every skill compiles into both OpenCog symbolic rules (MeTTa &amp; Atomese Scheme) and a Mineflayer JavaScript module inside your exported repository.
        </p>
      </div>

      {/* Skill Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="skill-prompt" className="text-sm font-semibold text-slate-900">
            Generate a new Minecraft behavior
          </label>
          <span className="text-xs text-slate-500">
            Outputs MeTTa + Scheme + Mineflayer JS
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="skill-prompt"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe a behavior (e.g., Harvest mature wheat and replant seeds)"
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {loading ? "Generating..." : "Add Skill"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {EXAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setPrompt(sample)}
              className="text-xs text-slate-600 hover:text-slate-900 underline decoration-slate-300 underline-offset-2 cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {error}
          </p>
        )}
      </form>

      {/* Split list + code viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 text-xs font-medium text-slate-600">
            Active Skills ({skills.length})
          </div>
          {skills.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">
              No skills added yet. Use the form above to generate your first OpenCog skill.
            </div>
          ) : (
            skills.map((skill) => {
              const active = selectedSkill?.id === skill.id;
              return (
                <div
                  key={skill.id}
                  className={`p-4 cursor-pointer transition-colors ${
                    active ? "bg-emerald-50/60" : "hover:bg-slate-50"
                  }`}
                  onClick={() => setSelectedId(skill.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {skill.name}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 capitalize">
                        {skill.drive}
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="font-mono tabular-nums">p {skill.priority.toFixed(2)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      title={`Remove ${skill.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveSkill(skill.id);
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                    {skill.description}
                  </p>
                </div>
              );
            })
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {selectedSkill ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
                <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-md">
                  {(
                    [
                      { id: "metta", label: "MeTTa (Hyperon)" },
                      { id: "scheme", label: "Atomese (Scheme)" },
                      { id: "js", label: "Mineflayer JS" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setCodeTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        codeTab === tab.id
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="p-5 bg-[#0F172A] text-slate-100 text-xs leading-relaxed font-mono overflow-x-auto max-h-[460px]">
                <code>{activeCode}</code>
              </pre>
            </>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500">
              Select a skill to inspect its OpenCog rules and Mineflayer implementation.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
