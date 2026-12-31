import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FileCode2, FolderGit2 } from "lucide-react";
import { downloadRepoAsZip, generateRepositoryFiles } from "../lib/repoGenerator";
import type { BotConfig, CustomSkill } from "../types";

interface RepoExportViewProps {
  config: BotConfig;
  skills: CustomSkill[];
}

const BANNER_SRC = "/src/assets/images/cogcraft_repo_banner_1798471904357.jpg";

export const RepoExportView: React.FC<RepoExportViewProps> = ({ config, skills }) => {
  const files = useMemo(() => generateRepositoryFiles(config, skills), [config, skills]);
  const [selectedPath, setSelectedPath] = useState<string>("README.md");
  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) || files[0];
  const repoSlug = `${config.repo.githubOwner}/${config.repo.repoName}`;

  const publishCommands = `unzip ${config.repo.repoName}.zip
cd ${config.repo.repoName}
git init -b main
git add .
git commit -m "feat: initial OpenCog Minecraft bot"
git remote add origin https://github.com/${repoSlug}.git
git push -u origin main`;

  const handleCopyFile = async () => {
    await navigator.clipboard.writeText(selectedFile.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 1800);
  };

  const handleCopyCmd = async () => {
    await navigator.clipboard.writeText(publishCommands);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadRepoAsZip(config, skills);
    } finally {
      setDownloading(false);
    }
  };

  const checklist = [
    { label: "README with architecture & quick start", ready: true },
    { label: `Open-source license (${config.repo.license})`, ready: true },
    { label: "GitHub Actions CI workflow", ready: true },
    { label: "Docker Compose & Dockerfiles", ready: true },
    { label: "OpenCog rules + Mineflayer bridge", ready: true },
    { label: "Responsible bot rate limits configured", ready: config.safety.maxActionsPerSecond <= 10 },
    {
      label: "GitHub username customized",
      ready: config.repo.githubOwner.trim() !== "" && config.repo.githubOwner !== "your-username",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Banner header card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-[1.2fr_1fr] items-stretch">
        <div className="p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <FolderGit2 className="w-3.5 h-3.5" />
              <span>{repoSlug}</span>
              <span aria-hidden="true">·</span>
              <span>{config.repo.license}</span>
              <span aria-hidden="true">·</span>
              <span>{files.length} files</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Publishable GitHub Repository
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-xl">
              {config.repo.summary}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:bg-slate-400"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? "Packaging ZIP..." : "Download Repository (.zip)"}
            </button>
            <button
              onClick={handleCopyCmd}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? "Copied Git Commands" : "Copy Push Commands"}
            </button>
          </div>
        </div>

        <div className="bg-slate-100 min-h-[190px] relative overflow-hidden">
          {!bannerError ? (
            <img
              src={BANNER_SRC}
              alt="Isometric voxel forest camp with subtle cognitive memory graph"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-200 to-emerald-100 p-6 text-center">
              <span className="text-sm font-mono font-medium text-slate-700">{repoSlug}</span>
            </div>
          )}
        </div>
      </div>

      {/* Checklist + Git CLI */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Publish Readiness</h2>
          <ul className="space-y-2 text-xs">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 py-1 border-b border-slate-100 last:border-b-0">
                <span className="text-slate-700">{item.label}</span>
                <span
                  className={`font-medium whitespace-nowrap shrink-0 ${
                    item.ready ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {item.ready ? "Ready" : "Optional"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-1">Push to GitHub</h2>
            <p className="text-xs text-slate-500">
              Create an empty repository named <span className="font-mono text-slate-700">{config.repo.repoName}</span> on GitHub, then run:
            </p>
          </div>
          <pre className="p-3.5 bg-[#0F172A] text-slate-100 text-[11.5px] leading-relaxed font-mono rounded-md overflow-x-auto">
            <code>{publishCommands}</code>
          </pre>
        </div>
      </div>

      {/* File Explorer + Code Viewer */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-[260px_1fr]">
        <div className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 max-h-[540px] overflow-y-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-medium text-slate-600">
            Repository Files ({files.length})
          </div>
          <div className="p-2 space-y-0.5">
            {files.map((file) => {
              const active = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-xs font-mono rounded transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-200/60"
                  }`}
                >
                  <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${active ? "text-emerald-400" : "text-slate-400"}`} />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
            <div className="min-w-0">
              <div className="text-xs font-mono font-semibold text-slate-900 truncate">
                {selectedFile.path}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{selectedFile.description}</div>
            </div>
            <button
              onClick={handleCopyFile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedFile ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedFile ? "Copied" : "Copy File"}
            </button>
          </div>
          <pre className="p-5 bg-[#0F172A] text-slate-100 text-xs leading-relaxed font-mono overflow-auto max-h-[480px] flex-1">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
