import React, { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { downloadRepoAsZip } from "../lib/repoGenerator";
import type { BotConfig, CustomSkill } from "../types";

interface GuideViewProps {
  config: BotConfig;
  skills: CustomSkill[];
}

interface CopyBlockProps {
  id: string;
  label?: string;
  code: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

const CopyBlock: React.FC<CopyBlockProps> = ({ id, label, code, copiedId, onCopy }) => {
  const isCopied = copiedId === id;
  return (
    <div className="rounded-md overflow-hidden border border-slate-200">
      {label && (
        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">{label}</span>
          <button
            type="button"
            onClick={() => onCopy(id, code)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {isCopied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs leading-relaxed font-mono overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const GuideView: React.FC<GuideViewProps> = ({ config, skills }) => {
  const [serverMode, setServerMode] = useState<"local" | "online">(
    config.authMode === "microsoft" ? "online" : "local"
  );
  const [runMode, setRunMode] = useState<"manual" | "docker">("manual");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadRepoAsZip(config, skills);
    } finally {
      setDownloading(false);
    }
  };

  const repoSlug = `${config.repo.githubOwner}/${config.repo.repoName}`;

  const envSnippet =
    serverMode === "local"
      ? `MC_HOST=${config.serverHost}
MC_PORT=${config.serverPort}
MC_USERNAME=${config.botName}
MC_VERSION=${config.mcVersion}
MC_AUTH=offline
OPENCOG_WS_URL=ws://localhost:8765
OPENCOG_PORT=8765`
      : `MC_HOST=play.your-allowed-server.net
MC_PORT=25565
MC_USERNAME=your-microsoft-email@example.com
MC_VERSION=${config.mcVersion}
MC_AUTH=microsoft
OPENCOG_WS_URL=ws://localhost:8765
OPENCOG_PORT=8765`;

  const mcServerProps = `# Inside your local PaperMC / Vanilla server.properties
online-mode=false
enable-command-block=true
spawn-protection=0
allow-flight=true
max-players=10
motd=OpenCog Bot Test World`;

  const openCogCmd = `python -m venv .venv
source .venv/bin/activate   # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
${config.engine === "hyperon" ? "# Optional: install native OpenCog Hyperon engine\n# pip install hyperon\n" : ""}python cognitive/server.py`;

  const botCmd = `npm install
npm start`;

  const dockerCmd = `docker compose up --build`;

  const gitCmd = `git init -b main
git add .
git commit -m "feat: initial OpenCog Minecraft bot"
git remote add origin https://github.com/${repoSlug}.git
git push -u origin main`;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Run on Minecraft &amp; Publish
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Step-by-step instructions to connect {config.botName} to a real Minecraft Java server and publish {config.repo.repoName} on GitHub.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:bg-slate-400"
        >
          <Download className="w-3.5 h-3.5" />
          {downloading ? "Packaging..." : "Download Project ZIP"}
        </button>
      </div>

      {/* Mode toggles */}
      <div className="flex flex-wrap items-center gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Server:</span>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setServerMode("local")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                serverMode === "local" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Local Test Server
            </button>
            <button
              type="button"
              onClick={() => setServerMode("online")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                serverMode === "online" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Online Server (Microsoft)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Runtime:</span>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setRunMode("manual")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                runMode === "manual" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Node.js + Python
            </button>
            <button
              type="button"
              onClick={() => setRunMode("docker")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                runMode === "docker" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Docker Compose
            </button>
          </div>
        </div>
      </div>

      {/* Step 1 */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          01. Prepare your Minecraft Java server
        </h2>
        {serverMode === "local" ? (
          <>
            <p className="text-sm text-slate-600 leading-relaxed">
              The easiest way to develop is a local PaperMC or Vanilla Java server matching version{" "}
              <span className="font-mono text-slate-900">{config.mcVersion}</span>. Set{" "}
              <span className="font-mono text-slate-900">online-mode=false</span> in its{" "}
              <span className="font-mono text-slate-900">server.properties</span> so your bot can join without a paid account, then start the server and join with your regular Minecraft launcher at{" "}
              <span className="font-mono text-slate-900">localhost:{config.serverPort}</span>.
            </p>
            <CopyBlock
              id="server-props"
              label="server.properties (local dev only)"
              code={mcServerProps}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </>
        ) : (
          <p className="text-sm text-slate-600 leading-relaxed">
            For licensed online servers, use a server where automated bots are explicitly allowed by the owner (such as your own private SMP or a bot sandbox). Switch Authentication Mode to{" "}
            <span className="font-medium text-slate-900">Microsoft Account</span> in Configuration. On first start, Mineflayer prints a one-time Microsoft device sign-in code in your terminal.
          </p>
        )}
      </section>

      {/* Step 2 */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          02. Extract the project and configure .env
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Download the ZIP above, unzip it on your computer, copy <span className="font-mono text-slate-900">.env.example</span> to{" "}
          <span className="font-mono text-slate-900">.env</span>, and verify your server details. Never commit{" "}
          <span className="font-mono text-slate-900">.env</span> to GitHub (it is already listed in{" "}
          <span className="font-mono text-slate-900">.gitignore</span>).
        </p>
        <CopyBlock
          id="env-file"
          label=".env"
          code={envSnippet}
          copiedId={copiedId}
          onCopy={handleCopy}
        />
      </section>

      {/* Step 3 */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          03. Start OpenCog and join Minecraft
        </h2>
        {runMode === "manual" ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Open two terminals inside your project folder. Start the Python OpenCog server first, then launch the Node.js Mineflayer bot bridge.
            </p>
            <CopyBlock
              id="opencog-cmd"
              label="Terminal 1 — Python OpenCog Cognitive Server (Python 3.10+)"
              code={openCogCmd}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
            <CopyBlock
              id="bot-cmd"
              label="Terminal 2 — Mineflayer Bot Bridge (Node.js 20+)"
              code={botCmd}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 leading-relaxed">
              With Docker Desktop running, launch both services together with one command. On Linux/macOS/Windows, if your Minecraft server runs on your host machine, set{" "}
              <span className="font-mono text-slate-900">MC_HOST=host.docker.internal</span> in <span className="font-mono text-slate-900">.env</span>.
            </p>
            <CopyBlock
              id="docker-cmd"
              label="Run both containers"
              code={dockerCmd}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </div>
        )}
      </section>

      {/* Step 4 */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          04. Publish your bot on GitHub
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Create an empty public repository named <span className="font-mono text-slate-900">{config.repo.repoName}</span> on GitHub (do not initialize with a README), then push from your unzipped folder. GitHub Actions CI, MIT/Apache/GPL license, docs, and tests are already included.
        </p>
        <CopyBlock
          id="git-cmd"
          label="Publish commands"
          code={gitCmd}
          copiedId={copiedId}
          onCopy={handleCopy}
        />
      </section>

      {/* Quick Troubleshooting */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Common Fixes</h2>
        <dl className="divide-y divide-slate-100 text-sm">
          <div className="py-2.5">
            <dt className="font-medium text-slate-900">Bot gets kicked with &ldquo;Invalid session&rdquo;</dt>
            <dd className="text-xs text-slate-600 mt-0.5">
              Set <span className="font-mono">online-mode=false</span> on your local test server, or change <span className="font-mono">MC_AUTH=microsoft</span> for licensed servers.
            </dd>
          </div>
          <div className="py-2.5">
            <dt className="font-medium text-slate-900">Unsupported Minecraft version error</dt>
            <dd className="text-xs text-slate-600 mt-0.5">
              Match <span className="font-mono">MC_VERSION</span> to your server (for example <span className="font-mono">1.20.4</span> or <span className="font-mono">1.21.1</span>), or add the ViaVersion plugin to your PaperMC server.
            </dd>
          </div>
          <div className="py-2.5">
            <dt className="font-medium text-slate-900">Want OpenCog Hyperon native MeTTa reasoning?</dt>
            <dd className="text-xs text-slate-600 mt-0.5">
              Install <span className="font-mono">pip install hyperon</span> in Python 3.10+. Even without it, <span className="font-mono">cognitive/server.py</span> runs the OpenPsi decision loop cleanly in fallback mode.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
};
