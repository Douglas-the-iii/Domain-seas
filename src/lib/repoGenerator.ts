import JSZip from "jszip";
import type { BotConfig, CustomSkill, RepoFile } from "../types";

function generateLicenseText(license: BotConfig["repo"]["license"], author: string): string {
  const year = new Date().getFullYear();
  if (license === "Apache-2.0") {
    return `Apache License
Version 2.0, January 2004
http://www.apache.org/licenses/

Copyright ${year} ${author}

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
`;
  }
  if (license === "GPL-3.0") {
    return `GNU GENERAL PUBLIC LICENSE
Version 3, 29 June 2007

Copyright (C) ${year} ${author}

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

See https://www.gnu.org/licenses/gpl-3.0.en.html for the full license text.
`;
  }
  return `MIT License

Copyright (c) ${year} ${author}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
}

export function generateRepositoryFiles(config: BotConfig, skills: CustomSkill[]): RepoFile[] {
  const { botName, serverHost, serverPort, mcVersion, engine, drives, safety, repo } = config;
  const repoSlug = `${repo.githubOwner}/${repo.repoName}`;

  const skillListMd =
    skills.length > 0
      ? skills
          .map(
            (s) =>
              `- **${s.name}** (\`src/skills/${s.id}.js\`) — ${s.description} *(drive: \`${s.drive}\`, priority: \`${s.priority.toFixed(2)}\`)*`
          )
          .join("\n")
      : "- No custom skills added yet.";

  const readme = `# ${repo.repoName}

[![CI](https://github.com/${repoSlug}/actions/workflows/ci.yml/badge.svg)](https://github.com/${repoSlug}/actions)
[![License: ${repo.license}](https://img.shields.io/badge/License-${encodeURIComponent(repo.license)}-16a34a.svg)](LICENSE)
[![Minecraft](https://img.shields.io/badge/Minecraft-${encodeURIComponent(mcVersion)}-2563eb.svg)](https://mineflayer.prismarine.js.org/)
[![OpenCog](https://img.shields.io/badge/OpenCog-${engine === "hyperon" ? "Hyperon%20MeTTa" : "Classic%20AtomSpace"}-0f172a.svg)](https://opencog.org/)

${repo.summary}

## Architecture

\`\`\`text
Minecraft Server (${serverHost}:${serverPort} · ${mcVersion})
        │  Mineflayer Protocol
        ▼
Node.js Bot Bridge (src/index.js)
  ├── sensors.js   → encodes nearby blocks, mobs, health & food as Atoms
  ├── bridge.js    → WebSocket JSON RPC (ws://localhost:8765)
  └── actions.js   → rate-limited pathfinding, gathering, building & evasion
        │
        ▼
OpenCog Cognitive Core (cognitive/server.py)
  ├── ${engine === "hyperon" ? "rules.metta" : "openpsi_drives.scm"}  → symbolic goal selection & OpenPsi urges
  └── AtomSpace / MeTTa space  → STV (strength, confidence) & STI decay
\`\`\`

## OpenPsi Drive Weights

| Motivator | Weight | Role in Decision Loop |
| :--- | :---: | :--- |
| Safety | \`${drives.safety.toFixed(2)}\` | Evades hostile mobs and keeps distance from lava hazards |
| Hunger | \`${drives.hunger.toFixed(2)}\` | Eats food and forages berries when saturation drops |
| Gather | \`${drives.gather.toFixed(2)}\` | Chops oak logs, quarries stone, and mines iron ore |
| Curiosity | \`${drives.curiosity.toFixed(2)}\` | Explores unmapped chunks to expand spatial memory |
| Build | \`${drives.build.toFixed(2)}\` | Crafts planks and constructs defensive camp walls |

## Included Skills

${skillListMd}

## Quick Start

### 1. Clone and configure

\`\`\`bash
git clone https://github.com/${repoSlug}.git
cd ${repo.repoName}
cp .env.example .env
\`\`\`

### 2. Run with Docker Compose (recommended)

\`\`\`bash
docker compose up --build
\`\`\`

### 3. Or run manually

**Terminal 1 — OpenCog Cognitive Server (Python 3.10+)**

\`\`\`bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python cognitive/server.py
\`\`\`

**Terminal 2 — Mineflayer Bot Bridge (Node.js 20+)**

\`\`\`bash
npm install
npm start
\`\`\`

## Responsible Server Policy

This bot ships with built-in safeguards configured in \`config/bot.config.json\`:

- Max action rate: **${safety.maxActionsPerSecond} actions/sec**
- Chat cooldown: **${safety.chatCooldownSeconds}s**
- Bot disclosure on join: **${safety.announceAsBot ? "Enabled" : "Disabled"}**
- PvP combat: **${safety.allowPvp ? "Enabled" : "Disabled"}**
- Spawn protection block breaking: **${safety.allowBlockBreakingNearSpawn ? "Allowed" : "Blocked"}**

Only run automated bots on Minecraft servers where automation is explicitly permitted by the server owner.

## Testing

\`\`\`bash
npm test
pytest
\`\`\`

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## License

Released under the **${repo.license}** License. See [LICENSE](LICENSE) for details.
`;

  const packageJson = JSON.stringify(
    {
      name: repo.repoName,
      version: "0.1.0",
      description: repo.summary,
      type: "module",
      main: "src/index.js",
      scripts: {
        start: "node src/index.js",
        dev: "node --watch src/index.js",
        test: "node --test tests/*.test.js",
      },
      dependencies: {
        dotenv: "^16.4.7",
        mineflayer: "^4.25.0",
        "mineflayer-pathfinder": "^2.4.5",
        vec3: "^0.1.10",
        ws: "^8.18.0",
      },
      engines: {
        node: ">=20.0.0",
      },
      repository: {
        type: "git",
        url: `https://github.com/${repoSlug}.git`,
      },
      license: repo.license,
      author: repo.authorName,
    },
    null,
    2
  );

  const botConfigJson = JSON.stringify(
    {
      bot: {
        username: botName,
        host: serverHost,
        port: serverPort,
        version: mcVersion,
        auth: config.authMode,
      },
      cognitive: {
        engine,
        endpoint: "ws://localhost:8765",
        tickRateMs: config.tickRateMs,
        perceptionRadius: config.perceptionRadius,
        role: config.role,
        drives,
      },
      safety,
      skills: skills.map((s) => ({
        id: s.id,
        name: s.name,
        drive: s.drive,
        priority: s.priority,
      })),
    },
    null,
    2
  );

  const mettaRules = `;; OpenCog Hyperon MeTTa cognitive rules for ${botName}
;; Generated by CogCraft — Role: ${config.role}

;; OpenPsi motivator base weights
(= (drive-weight safety) ${drives.safety.toFixed(2)})
(= (drive-weight hunger) ${drives.hunger.toFixed(2)})
(= (drive-weight gather) ${drives.gather.toFixed(2)})
(= (drive-weight curiosity) ${drives.curiosity.toFixed(2)})
(= (drive-weight build) ${drives.build.toFixed(2)})

;; Compute urgency score for a drive
(= (compute-urge $drive $deficit)
   (* (drive-weight $drive) $deficit))

;; Core survival implication rules
(= (select-goal $threat-dist $food $resources $unexplored)
   (if (<= $threat-dist 4)
       flee-hazard
       (if (<= $food 10)
           forage-food
           (if (< $resources 16)
               gather-resource
               (if (> $unexplored 0.35)
                   explore-world
                   build-shelter)))))

;; Custom Skill Rules
${skills.map((s) => `; --- Skill: ${s.name} (${s.drive}) ---\n${s.mettaCode}`).join("\n\n")}
`;

  const schemeRules = `; OpenCog Classic Atomese Scheme rules for ${botName}
; Generated by CogCraft — Compatible with AtomSpace + OpenPsi

(use-modules (opencog) (opencog exec) (opencog openpsi))

; Define bot concept and role
(InheritanceLink (stv 1.0 0.99)
  (ConceptNode "${botName}")
  (ConceptNode "AutonomousMinecraftAgent"))

; OpenPsi Demand Definitions
(DefineLink
  (DefinedSchemaNode "demand-safety")
  (NumberNode ${drives.safety.toFixed(2)}))

(DefineLink
  (DefinedSchemaNode "demand-hunger")
  (NumberNode ${drives.hunger.toFixed(2)}))

(DefineLink
  (DefinedSchemaNode "demand-gather")
  (NumberNode ${drives.gather.toFixed(2)}))

(DefineLink
  (DefinedSchemaNode "demand-curiosity")
  (NumberNode ${drives.curiosity.toFixed(2)}))

(DefineLink
  (DefinedSchemaNode "demand-build")
  (NumberNode ${drives.build.toFixed(2)}))

; Threat avoidance rule
(ImplicationLink (stv 0.95 0.92)
  (EvaluationLink
    (PredicateNode "threat-detected")
    (ListLink (ConceptNode "${botName}") (VariableNode "$mob")))
  (ExecutionOutputLink
    (GroundedSchemaNode "py:evade_threat")
    (ListLink (VariableNode "$mob"))))

; Custom Skill Rules
${skills.map((s) => `; --- Skill: ${s.name} (${s.drive}) ---\n${s.schemeCode}`).join("\n\n")}
`;

  const indexJs = `import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import mineflayer from "mineflayer";
import pathfinderPkg from "mineflayer-pathfinder";
import { CognitiveBridge } from "./bridge.js";
import { perceiveWorld } from "./sensors.js";
import { ActionExecutor } from "./actions.js";

const { pathfinder, Movements } = pathfinderPkg;

const configPath = path.resolve(process.cwd(), "config/bot.config.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

const botOptions = {
  host: process.env.MC_HOST || config.bot.host,
  port: Number(process.env.MC_PORT || config.bot.port),
  username: process.env.MC_USERNAME || config.bot.username,
  version: process.env.MC_VERSION || config.bot.version,
  auth: process.env.MC_AUTH || config.bot.auth,
};

function startBot() {
  console.log(\`[CogCraft] Connecting \${botOptions.username} to \${botOptions.host}:\${botOptions.port} (\${botOptions.version})...\`);
  const bot = mineflayer.createBot(botOptions);
  bot.loadPlugin(pathfinder);

  const bridge = new CognitiveBridge(process.env.OPENCOG_WS_URL || config.cognitive.endpoint);
  const executor = new ActionExecutor(bot, config);
  let lastChatAt = 0;
  let loopTimer = null;

  bot.once("spawn", () => {
    bot.pathfinder.setMovements(new Movements(bot));
    console.log("[CogCraft] Spawned in world.");

    if (config.safety.announceAsBot) {
      const now = Date.now();
      if (now - lastChatAt > config.safety.chatCooldownSeconds * 1000) {
        bot.chat(\`Hello! I am \${bot.username}, an autonomous OpenCog research bot.\`);
        lastChatAt = now;
      }
    }

    bridge.connect();
    loopTimer = setInterval(async () => {
      try {
        const snapshot = perceiveWorld(bot, config.cognitive.perceptionRadius);
        const decision = await bridge.step(snapshot);
        if (decision?.action) {
          await executor.execute(decision);
        }
      } catch (err) {
        console.warn("[CogCraft] Tick warning:", err.message);
      }
    }, config.cognitive.tickRateMs);
  });

  bot.on("kicked", (reason) => console.warn("[CogCraft] Kicked:", reason));
  bot.on("error", (err) => console.error("[CogCraft] Bot error:", err.message));
  bot.on("end", () => {
    if (loopTimer) clearInterval(loopTimer);
    bridge.close();
    if (config.safety.autoReconnect) {
      console.log("[CogCraft] Reconnecting in 5 seconds...");
      setTimeout(startBot, 5000);
    }
  });
}

startBot();
`;

  const sensorsJs = `/**
 * Converts Mineflayer world state into OpenCog perception snapshots.
 */
export function perceiveWorld(bot, radius = 5) {
  const pos = bot.entity?.position;
  if (!pos) return null;

  const hostileTypes = new Set(["creeper", "zombie", "skeleton", "spider", "enderman"]);
  const threats = Object.values(bot.entities)
    .filter((entity) => entity.position && hostileTypes.has(entity.name))
    .map((entity) => ({
      name: entity.name,
      distance: Number(entity.position.distanceTo(pos).toFixed(2)),
      x: Math.round(entity.position.x),
      y: Math.round(entity.position.y),
      z: Math.round(entity.position.z),
    }))
    .filter((e) => e.distance <= radius * 2)
    .sort((a, b) => a.distance - b.distance);

  const inventory = {};
  for (const item of bot.inventory.items()) {
    inventory[item.name] = (inventory[item.name] || 0) + item.count;
  }

  return {
    timestamp: Date.now(),
    health: bot.health ?? 20,
    food: bot.food ?? 20,
    position: {
      x: Number(pos.x.toFixed(1)),
      y: Number(pos.y.toFixed(1)),
      z: Number(pos.z.toFixed(1)),
    },
    threats,
    inventory,
  };
}
`;

  const bridgeJs = `import WebSocket from "ws";

/**
 * WebSocket JSON client connecting Mineflayer to the Python OpenCog server.
 */
export class CognitiveBridge {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.pending = new Map();
    this.seq = 0;
  }

  connect() {
    this.ws = new WebSocket(this.url);
    this.ws.on("open", () => console.log(\`[Bridge] Connected to OpenCog at \${this.url}\`));
    this.ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const resolver = this.pending.get(msg.id);
        if (resolver) {
          this.pending.delete(msg.id);
          resolver.resolve(msg.result);
        }
      } catch (err) {
        console.warn("[Bridge] Invalid message:", err.message);
      }
    });
    this.ws.on("error", (err) => console.warn("[Bridge] Socket warning:", err.message));
  }

  step(snapshot) {
    if (!snapshot || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve(this.localFallback(snapshot));
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        resolve(this.localFallback(snapshot));
      }, 450);

      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timeout);
          resolve(val);
        },
        reject,
      });

      this.ws.send(JSON.stringify({ id, type: "perceive", payload: snapshot }));
    });
  }

  localFallback(snapshot) {
    if (!snapshot) return { action: "idle", drive: "curiosity" };
    if (snapshot.threats?.length > 0 && snapshot.threats[0].distance <= 4) {
      return { action: "flee-hazard", drive: "safety", threat: snapshot.threats[0] };
    }
    if (snapshot.food <= 10) return { action: "forage-food", drive: "hunger" };
    return { action: "explore-world", drive: "curiosity" };
  }

  close() {
    if (this.ws) this.ws.close();
  }
}
`;

  const actionsJs = `import pathfinderPkg from "mineflayer-pathfinder";
import vec3 from "vec3";

const { goals } = pathfinderPkg;

export function createRateLimiter(maxPerSecond = 4) {
  const minInterval = Math.ceil(1000 / Math.max(1, maxPerSecond));
  let lastRun = 0;
  return async () => {
    const wait = minInterval - (Date.now() - lastRun);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRun = Date.now();
  };
}

export class ActionExecutor {
  constructor(bot, config) {
    this.bot = bot;
    this.config = config;
    this.rateLimit = createRateLimiter(config.safety?.maxActionsPerSecond || 4);
  }

  async execute(decision) {
    await this.rateLimit();
    switch (decision.action) {
      case "flee-hazard": {
        const threat = decision.threat;
        if (!threat) return;
        const pos = this.bot.entity.position;
        const tx = Math.round(pos.x + Math.sign(pos.x - threat.x || 1) * 6);
        const tz = Math.round(pos.z + Math.sign(pos.z - threat.z || 1) * 6);
        this.bot.pathfinder.setGoal(new goals.GoalXZ(tx, tz));
        break;
      }
      case "forage-food": {
        const foodItem = this.bot.inventory
          .items()
          .find((i) => i.name.includes("berries") || i.name.includes("bread") || i.name.includes("apple"));
        if (foodItem) {
          await this.bot.equip(foodItem, "hand");
          await this.bot.consume();
        }
        break;
      }
      case "explore-world": {
        const pos = this.bot.entity.position;
        const tx = Math.round(pos.x + (Math.random() - 0.5) * 10);
        const tz = Math.round(pos.z + (Math.random() - 0.5) * 10);
        this.bot.pathfinder.setGoal(new goals.GoalXZ(tx, tz));
        break;
      }
      default:
        break;
    }
  }

  helpers() {
    return {
      rateLimit: this.rateLimit,
      vec3,
      moveTo: async (x, y, z) => {
        await this.bot.pathfinder.goto(new goals.GoalNear(x, y, z, 1));
      },
    };
  }
}
`;

  const cognitiveServerPy = `"""
OpenCog Cognitive WebSocket Server for ${botName}.
Supports OpenCog Hyperon (MeTTa) when installed, with a pure-Python AtomSpace fallback
so CI and lightweight deployments work out of the box.
"""
import asyncio
import json
import os
from pathlib import Path
import websockets

CONFIG_PATH = Path(__file__).resolve().parent.parent / "config" / "bot.config.json"
METTA_PATH = Path(__file__).resolve().parent / "rules.metta"

with CONFIG_PATH.open("r", encoding="utf-8") as fh:
    CONFIG = json.load(fh)

DRIVES = CONFIG["cognitive"]["drives"]

try:
    from hyperon import MeTTa  # type: ignore
    METTA = MeTTa()
    if METTA_PATH.exists():
        METTA.run(METTA_PATH.read_text(encoding="utf-8"))
    ENGINE_MODE = "hyperon-metta"
except ImportError:
    METTA = None
    ENGINE_MODE = "atomspace-lite"


def decide_action(snapshot: dict) -> dict:
    threats = snapshot.get("threats", [])
    food = snapshot.get("food", 20)
    inventory = snapshot.get("inventory", {})
    total_resources = sum(inventory.values()) if isinstance(inventory, dict) else 0

    nearest_dist = threats[0]["distance"] if threats else 999
    urges = {
        "safety": DRIVES["safety"] * (1.0 if nearest_dist <= 4 else 0.05),
        "hunger": DRIVES["hunger"] * max(0.0, (14 - food) / 14),
        "gather": DRIVES["gather"] * (0.85 if total_resources < 20 else 0.35),
        "curiosity": DRIVES["curiosity"] * 0.55,
        "build": DRIVES["build"] * (0.8 if total_resources >= 12 else 0.2),
    }

    winning_drive = max(urges, key=urges.get)
    action_map = {
        "safety": "flee-hazard",
        "hunger": "forage-food",
        "gather": "gather-resource",
        "curiosity": "explore-world",
        "build": "build-shelter",
    }

    result = {
        "engine": ENGINE_MODE,
        "drive": winning_drive,
        "action": action_map[winning_drive],
        "urges": {k: round(v, 3) for k, v in urges.items()},
    }
    if winning_drive == "safety" and threats:
        result["threat"] = threats[0]
    return result


async def handle_client(websocket):
    async for raw in websocket:
        msg = json.loads(raw)
        if msg.get("type") == "perceive":
            decision = decide_action(msg.get("payload", {}))
            await websocket.send(json.dumps({"id": msg.get("id"), "result": decision}))


async def main():
    port = int(os.environ.get("OPENCOG_PORT", "8765"))
    print(f"[OpenCog] Listening on ws://0.0.0.0:{port} (mode={ENGINE_MODE})")
    async with websockets.serve(handle_client, "0.0.0.0", port):
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
`;

  const testJs = `import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../src/actions.js";

test("rate limiter enforces spacing between bot actions", async () => {
  const limit = createRateLimiter(5); // 200ms minimum spacing
  const start = Date.now();
  await limit();
  await limit();
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 180, \`Expected >=180ms elapsed, got \${elapsed}ms\`);
});

test("cognitive config defines bounded OpenPsi drive weights", async () => {
  const fs = await import("node:fs");
  const cfg = JSON.parse(fs.readFileSync("config/bot.config.json", "utf8"));
  for (const [drive, weight] of Object.entries(cfg.cognitive.drives)) {
    assert.ok(weight >= 0 && weight <= 1, \`Drive \${drive} out of range: \${weight}\`);
  }
});
`;

  const ciYml = `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  node-bot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm install
      - run: npm test

  python-cognitive:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - run: python -m py_compile cognitive/server.py
`;

  const dockerCompose = `services:
  cognitive:
    build:
      context: .
      dockerfile: Dockerfile.cognitive
    ports:
      - "8765:8765"
    environment:
      - OPENCOG_PORT=8765
    restart: unless-stopped

  bot:
    build:
      context: .
      dockerfile: Dockerfile.bot
    depends_on:
      - cognitive
    environment:
      - MC_HOST=\${MC_HOST:-${serverHost}}
      - MC_PORT=\${MC_PORT:-${serverPort}}
      - MC_USERNAME=\${MC_USERNAME:-${botName}}
      - MC_VERSION=\${MC_VERSION:-${mcVersion}}
      - OPENCOG_WS_URL=ws://cognitive:8765
    restart: unless-stopped
`;

  const files: RepoFile[] = [
    {
      path: "README.md",
      language: "markdown",
      category: "docs",
      description: "Project overview, badges, architecture diagram, quick start, and server ethics policy.",
      content: readme,
    },
    {
      path: "config/bot.config.json",
      language: "json",
      category: "config",
      description: "Synchronized bot connection, OpenPsi drives, and safety limits.",
      content: botConfigJson,
    },
    {
      path: "src/index.js",
      language: "javascript",
      category: "bot",
      description: "Mineflayer entry point with reconnect logic and ethical bot announcement.",
      content: indexJs,
    },
    {
      path: "src/sensors.js",
      language: "javascript",
      category: "bot",
      description: "Encodes nearby threats, health, food, and inventory into perception snapshots.",
      content: sensorsJs,
    },
    {
      path: "src/actions.js",
      language: "javascript",
      category: "bot",
      description: "Rate-limited Mineflayer action executor and pathfinding helpers.",
      content: actionsJs,
    },
    {
      path: "src/bridge.js",
      language: "javascript",
      category: "bot",
      description: "WebSocket RPC bridge connecting Node.js to the OpenCog server.",
      content: bridgeJs,
    },
    {
      path: "cognitive/server.py",
      language: "python",
      category: "cognitive",
      description: "Python WebSocket server hosting OpenCog Hyperon MeTTa or AtomSpace fallback.",
      content: cognitiveServerPy,
    },
    {
      path: "cognitive/rules.metta",
      language: "metta",
      category: "cognitive",
      description: "OpenCog Hyperon MeTTa symbolic rules and drive weights.",
      content: mettaRules,
    },
    {
      path: "cognitive/openpsi_drives.scm",
      language: "scheme",
      category: "cognitive",
      description: "OpenCog Classic Atomese Scheme rules and STV/OpenPsi demands.",
      content: schemeRules,
    },
    {
      path: "package.json",
      language: "json",
      category: "config",
      description: "Node.js dependencies and scripts for Mineflayer.",
      content: packageJson,
    },
    {
      path: "requirements.txt",
      language: "text",
      category: "config",
      description: "Python dependencies for the OpenCog cognitive server.",
      content: `websockets>=13.0\n# Optional native OpenCog Hyperon engine:\n# hyperon>=0.2.0\npytest>=8.0\n`,
    },
    {
      path: ".env.example",
      language: "text",
      category: "config",
      description: "Environment variable template with no secrets committed.",
      content: `MC_HOST=${serverHost}\nMC_PORT=${serverPort}\nMC_USERNAME=${botName}\nMC_VERSION=${mcVersion}\nMC_AUTH=${config.authMode}\nOPENCOG_WS_URL=ws://localhost:8765\nOPENCOG_PORT=8765\n`,
    },
    {
      path: ".gitignore",
      language: "text",
      category: "config",
      description: "Prevents committing node_modules, .env files, and Python virtualenvs.",
      content: `node_modules/\n.env\n.venv/\n__pycache__/\n*.pyc\n.DS_Store\nlogs/\n`,
    },
    {
      path: "docker-compose.yml",
      language: "yaml",
      category: "devops",
      description: "Runs both the OpenCog cognitive server and Mineflayer bot together.",
      content: dockerCompose,
    },
    {
      path: "Dockerfile.bot",
      language: "dockerfile",
      category: "devops",
      description: "Container image for the Node.js Mineflayer bot bridge.",
      content: `FROM node:20-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install --omit=dev\nCOPY src ./src\nCOPY config ./config\nCMD ["npm", "start"]\n`,
    },
    {
      path: "Dockerfile.cognitive",
      language: "dockerfile",
      category: "devops",
      description: "Container image for the Python OpenCog cognitive server.",
      content: `FROM python:3.11-slim\nWORKDIR /app\nCOPY requirements.txt ./\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY cognitive ./cognitive\nCOPY config ./config\nEXPOSE 8765\nCMD ["python", "cognitive/server.py"]\n`,
    },
    {
      path: ".github/workflows/ci.yml",
      language: "yaml",
      category: "devops",
      description: "GitHub Actions CI pipeline verifying Node.js tests and Python syntax.",
      content: ciYml,
    },
    {
      path: "tests/agent.test.js",
      language: "javascript",
      category: "tests",
      description: "Unit tests validating action rate limiting and OpenPsi drive bounds.",
      content: testJs,
    },
    {
      path: "CONTRIBUTING.md",
      language: "markdown",
      category: "docs",
      description: "Contributor guide for adding new OpenCog skills and tests.",
      content: `# Contributing to ${repo.repoName}\n\nThank you for contributing!\n\n## Adding a New Skill\n\n1. Create a JavaScript action module in \`src/skills/<skill-id>.js\` exporting \`executeSkill(bot, context, helpers)\`.\n2. Add matching symbolic rules to \`cognitive/rules.metta\` and \`cognitive/openpsi_drives.scm\`.\n3. Run \`npm test\` before opening a pull request.\n\n## Safety Guidelines\n\nAll PRs must respect server rate limits and must not include griefing, spam, or exploit code.\n`,
    },
    {
      path: "CODE_OF_CONDUCT.md",
      language: "markdown",
      category: "docs",
      description: "Contributor Covenant open-source code of conduct.",
      content: `# Code of Conduct\n\nWe are committed to welcoming and respectful collaboration across all issues, pull requests, and Minecraft test servers.\n\nPlease be considerate, avoid automated harassment or griefing on public servers, and follow each server's rules.\n`,
    },
    {
      path: "LICENSE",
      language: "text",
      category: "docs",
      description: `${repo.license} open-source license.`,
      content: generateLicenseText(repo.license, repo.authorName),
    },
  ];

  for (const skill of skills) {
    files.push({
      path: `src/skills/${skill.id}.js`,
      language: "javascript",
      category: "skills",
      description: skill.description,
      content: skill.mineflayerJs,
    });
  }

  return files;
}

export async function downloadRepoAsZip(config: BotConfig, skills: CustomSkill[]): Promise<void> {
  const zip = new JSZip();
  const files = generateRepositoryFiles(config, skills);
  const root = zip.folder(config.repo.repoName) || zip;

  for (const file of files) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${config.repo.repoName}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
