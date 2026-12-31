import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Atom, BotConfig, WorldState } from "../types";

interface AtomSpaceViewProps {
  world: WorldState;
  config: BotConfig;
}

const ATOM_TYPES: Array<"ALL" | Atom["type"]> = [
  "ALL",
  "EvaluationLink",
  "StateLink",
  "InheritanceLink",
  "ConceptNode",
  "PredicateNode",
];

export const AtomSpaceView: React.FC<AtomSpaceViewProps> = ({ world, config }) => {
  const [filterType, setFilterType] = useState<"ALL" | Atom["type"]>("ALL");
  const [query, setQuery] = useState("");

  const filteredAtoms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return world.atoms.filter((a) => {
      if (filterType !== "ALL" && a.type !== filterType) return false;
      if (!q) return true;
      return (
        a.expression.toLowerCase().includes(q) ||
        a.subject.toLowerCase().includes(q) ||
        (a.object && a.object.toLowerCase().includes(q)) ||
        (a.predicate && a.predicate.toLowerCase().includes(q))
      );
    });
  }, [world.atoms, filterType, query]);

  // Top 10 atoms for crisp radial hypergraph visualization
  const graphAtoms = useMemo(() => {
    return world.atoms
      .filter((a) => a.object || a.predicate)
      .slice(0, 10);
  }, [world.atoms]);

  const cx = 360;
  const cy = 148;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            AtomSpace Inspector
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live symbolic memory graph updated by {config.botName}&rsquo;s sensors with STV truth values and STI attention weights.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          {world.atoms.length} active atoms · Tick {world.tick}
        </div>
      </div>

      {/* Live Radial Hypergraph */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Attention Graph</h2>
          <span className="text-xs text-slate-500">Top {graphAtoms.length} links by Short-Term Importance (STI)</span>
        </div>
        <div className="p-4 bg-slate-50/50 flex justify-center overflow-x-auto">
          <svg
            viewBox="0 0 720 296"
            className="w-full max-w-[720px] h-auto"
            role="img"
            aria-label="OpenCog AtomSpace attention graph centered on the bot"
          >
            {/* Radial Links */}
            {graphAtoms.map((atom, idx) => {
              const angle = (idx / Math.max(1, graphAtoms.length)) * Math.PI * 2 - Math.PI / 2;
              const rx = 250;
              const ry = 108;
              const nx = cx + Math.cos(angle) * rx;
              const ny = cy + Math.sin(angle) * ry;
              const isThreat = atom.predicate === "threat-detected" || atom.predicate === "near-hazard";
              const strokeColor = isThreat ? "#DC2626" : atom.type === "StateLink" ? "#2563EB" : "#16A34A";
              const strokeW = 1 + (atom.sti / 100) * 2.2;

              return (
                <g key={atom.id}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                    strokeOpacity={0.35 + (atom.sti / 100) * 0.45}
                  />
                  {/* Predicate label midpoint */}
                  <text
                    x={(cx + nx) / 2}
                    y={(cy + ny) / 2 - 4}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {atom.predicate || atom.type.replace("Link", "")}
                  </text>
                  {/* Node box */}
                  <rect
                    x={nx - 58}
                    y={ny - 15}
                    width={116}
                    height={30}
                    rx={6}
                    fill="#FFFFFF"
                    stroke={isThreat ? "#FCA5A5" : "#CBD5E1"}
                    strokeWidth={1.25}
                  />
                  <text
                    x={nx}
                    y={ny + 3.5}
                    textAnchor="middle"
                    className="fill-slate-800 text-[10.5px] font-mono font-medium"
                  >
                    {(atom.object || atom.subject).slice(0, 16)}
                  </text>
                </g>
              );
            })}

            {/* Center ConceptNode (Bot) */}
            <rect
              x={cx - 64}
              y={cy - 22}
              width={128}
              height={44}
              rx={8}
              fill="#0F172A"
            />
            <text
              x={cx}
              y={cy - 3}
              textAnchor="middle"
              className="fill-white text-[12px] font-mono font-semibold"
            >
              {config.botName}
            </text>
            <text
              x={cx}
              y={cy + 12}
              textAnchor="middle"
              className="fill-emerald-400 text-[9.5px] font-mono"
            >
              ConceptNode
            </text>
          </svg>
        </div>
      </div>

      {/* Atom table with filter & search */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md overflow-x-auto">
            {ATOM_TYPES.map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === type
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {type === "ALL" ? "All Types" : type}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter atoms..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Type</th>
                <th className="py-2.5 px-4">Atomese Expression</th>
                <th className="py-2.5 px-4 text-right">STV (S / C)</th>
                <th className="py-2.5 px-4 text-right">STI</th>
                <th className="py-2.5 px-5 text-right">Tick</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredAtoms.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching atoms found. Run the sandbox or clear your search filter.
                  </td>
                </tr>
              ) : (
                filteredAtoms.map((atom) => (
                  <tr key={atom.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-5 font-medium text-slate-800 whitespace-nowrap">
                      {atom.type}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11.5px] text-slate-700 max-w-[460px] truncate">
                      {atom.expression}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {atom.stvStrength.toFixed(2)} / {atom.stvConfidence.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900 whitespace-nowrap">
                      {atom.sti}
                    </td>
                    <td className="py-2.5 px-5 font-mono tabular-nums text-right text-slate-400 whitespace-nowrap">
                      {atom.updatedTick}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
