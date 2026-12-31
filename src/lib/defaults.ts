import type { BotConfig, BotRoleId, CustomSkill, OpenPsiDrives } from "../types";

export interface RolePreset {
  id: BotRoleId;
  label: string;
  summary: string;
  drives: OpenPsiDrives;
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: "survivor",
    label: "Balanced Survivor",
    summary: "Prioritizes avoiding hazards and eating before gathering wood, ore, and expanding camp walls.",
    drives: { safety: 0.92, hunger: 0.78, gather: 0.65, curiosity: 0.48, build: 0.52 },
  },
  {
    id: "gatherer",
    label: "Resource Gatherer",
    summary: "Focuses on steady wood chopping, stone quarrying, and iron mining while staying out of lava.",
    drives: { safety: 0.75, hunger: 0.6, gather: 0.96, curiosity: 0.55, build: 0.25 },
  },
  {
    id: "builder",
    label: "Base Builder",
    summary: "Collects timber and constructs protective shelter perimeter walls around the crafting camp.",
    drives: { safety: 0.8, hunger: 0.65, gather: 0.72, curiosity: 0.3, build: 0.95 },
  },
  {
    id: "explorer",
    label: "Peaceful Explorer",
    summary: "Roams unmapped terrain to populate the AtomSpace spatial graph and avoids combat.",
    drives: { safety: 0.9, hunger: 0.65, gather: 0.38, curiosity: 0.96, build: 0.15 },
  },
];

export const DEFAULT_CONFIG: BotConfig = {
  botName: "CogBot",
  serverHost: "localhost",
  serverPort: 25565,
  mcVersion: "1.21.4",
  authMode: "offline",
  engine: "hyperon",
  role: "survivor",
  tickRateMs: 550,
  perceptionRadius: 5,
  drives: { ...ROLE_PRESETS[0].drives },
  safety: {
    maxActionsPerSecond: 4,
    chatCooldownSeconds: 8,
    announceAsBot: true,
    allowPvp: false,
    allowBlockBreakingNearSpawn: false,
    avoidLavaRadius: 2,
    autoReconnect: true,
  },
  repo: {
    githubOwner: "your-username",
    repoName: "opencog-minecraft-bot",
    authorName: "OpenCog Contributor",
    license: "MIT",
    summary:
      "Autonomous Minecraft server agent powered by OpenCog cognitive reasoning (Hyperon MeTTa / Classic AtomSpace) and Mineflayer.",
  },
};

export const STARTER_SKILLS: CustomSkill[] = [
  {
    id: "replant-saplings",
    name: "Replant Saplings",
    description: "Replants oak saplings after harvesting logs to keep server forests sustainable.",
    drive: "gather",
    priority: 0.68,
    mettaCode: `;; Sustainable forestry rule for OpenCog Hyperon
(= (should-replant $pos)
   (and (just-harvested $pos oak_log)
        (inventory-has oak_sapling 1)))

(= (select-action replant)
   (if (should-replant $pos)
       (Action place_block oak_sapling $pos)
       NoOp))`,
    schemeCode: `; Classic OpenCog Atomese rule for replanting oak saplings
(BindLink
  (VariableList
    (VariableNode "$pos"))
  (AndLink
    (EvaluationLink
      (PredicateNode "just-harvested")
      (ListLink (VariableNode "$pos") (ConceptNode "oak_log")))
    (EvaluationLink (stv 0.92 0.85)
      (PredicateNode "has-item")
      (ListLink (ConceptNode "Bot") (ConceptNode "oak_sapling"))))
  (ExecutionOutputLink
    (GroundedSchemaNode "py:replant_sapling")
    (ListLink (VariableNode "$pos"))))`,
    mineflayerJs: `/**
 * Replant oak saplings on harvested dirt tiles for sustainable gathering.
 */
export async function executeSkill(bot, context, helpers) {
  const sapling = bot.inventory.items().find((i) => i.name.includes("sapling"));
  if (!sapling || !context.lastHarvestedPos) {
    return { status: "skipped", reason: "No sapling or recent harvest position" };
  }

  const ground = bot.blockAt(context.lastHarvestedPos.offset(0, -1, 0));
  if (!ground || !["grass_block", "dirt"].includes(ground.name)) {
    return { status: "skipped", reason: "Ground is not plantable soil" };
  }

  await helpers.rateLimit();
  await bot.equip(sapling, "hand");
  await bot.placeBlock(ground, helpers.vec3(0, 1, 0));
  return { status: "ok", action: "replant", pos: context.lastHarvestedPos };
}`,
    createdAt: "2026-12-28T07:00:00.000Z",
  },
  {
    id: "lava-perimeter-avoid",
    name: "Lava Hazard Avoidance",
    description: "Maintains a safe radius from lava blocks and lowers pathfinder priority near magma.",
    drive: "safety",
    priority: 0.95,
    mettaCode: `;; Safety heuristic: keep safe distance from lava hazards
(= (hazard-level lava $dist)
   (if (<= $dist 2) critical
       (if (<= $dist 4) elevated safe)))

(= (select-action evade-lava)
   (match &self (sees Bot lava $dist)
     (if (== (hazard-level lava $dist) critical)
         (Action move_away lava 4)
         NoOp)))`,
    schemeCode: `; Classic OpenCog Atomese rule for lava hazard avoidance
(ImplicationLink (stv 0.98 0.95)
  (EvaluationLink
    (PredicateNode "near-hazard")
    (ListLink (ConceptNode "Bot") (ConceptNode "lava")))
  (EvaluationLink
    (PredicateNode "goal-active")
    (ListLink (ConceptNode "Bot") (ConceptNode "FleeHazard"))))`,
    mineflayerJs: `/**
 * Evade nearby lava tiles by computing a safe away vector.
 */
export async function executeSkill(bot, context, helpers) {
  const radius = context.config?.safety?.avoidLavaRadius ?? 2;
  const lava = bot.findBlock({
    matching: (b) => b.name === "lava" || b.name === "flowing_lava",
    maxDistance: radius + 2,
  });
  if (!lava) {
    return { status: "skipped", reason: "No lava detected" };
  }

  const dx = bot.entity.position.x - lava.position.x;
  const dz = bot.entity.position.z - lava.position.z;
  const target = bot.entity.position.offset(Math.sign(dx || 1) * 4, 0, Math.sign(dz || 1) * 4);

  await helpers.rateLimit();
  await helpers.moveTo(target.x, target.y, target.z);
  return { status: "ok", action: "evade-lava", awayFrom: lava.position };
}`,
    createdAt: "2026-12-28T07:05:00.000Z",
  },
];

export const MC_VERSIONS = ["1.21.4", "1.21.1", "1.20.4", "1.20.1", "1.19.4"];
