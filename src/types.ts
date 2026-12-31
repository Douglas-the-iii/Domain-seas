export type OpenCogEngine = "hyperon" | "classic";

export type BotRoleId = "survivor" | "gatherer" | "builder" | "explorer";

export type DriveKey = "safety" | "hunger" | "gather" | "curiosity" | "build";

export interface OpenPsiDrives {
  safety: number;    // 0.0 - 1.0 weight
  hunger: number;    // 0.0 - 1.0 weight
  gather: number;    // 0.0 - 1.0 weight
  curiosity: number; // 0.0 - 1.0 weight
  build: number;     // 0.0 - 1.0 weight
}

export interface SafetyRules {
  maxActionsPerSecond: number;
  chatCooldownSeconds: number;
  announceAsBot: boolean;
  allowPvp: boolean;
  allowBlockBreakingNearSpawn: boolean;
  avoidLavaRadius: number;
  autoReconnect: boolean;
}

export interface RepoMetadata {
  githubOwner: string;
  repoName: string;
  authorName: string;
  license: "MIT" | "Apache-2.0" | "GPL-3.0";
  summary: string;
}

export interface BotConfig {
  botName: string;
  serverHost: string;
  serverPort: number;
  mcVersion: string;
  authMode: "offline" | "microsoft";
  engine: OpenCogEngine;
  role: BotRoleId;
  tickRateMs: number;
  perceptionRadius: number;
  drives: OpenPsiDrives;
  safety: SafetyRules;
  repo: RepoMetadata;
}

export interface CustomSkill {
  id: string;
  name: string;
  description: string;
  drive: DriveKey;
  priority: number;
  mettaCode: string;
  schemeCode: string;
  mineflayerJs: string;
  createdAt: string;
}

export type TileType =
  | "grass"
  | "water"
  | "sand"
  | "tree"
  | "stone"
  | "iron"
  | "berry"
  | "lava"
  | "wall"
  | "craft"
  | "chest";

export interface Atom {
  id: string;
  type: "ConceptNode" | "PredicateNode" | "EvaluationLink" | "InheritanceLink" | "StateLink";
  expression: string;
  subject: string;
  predicate?: string;
  object?: string;
  stvStrength: number;
  stvConfidence: number;
  sti: number; // Short-Term Importance (0..100)
  lti: number; // Long-Term Importance (0..100)
  updatedTick: number;
}

export interface MobEntity {
  id: string;
  kind: "creeper" | "zombie";
  x: number;
  y: number;
}

export interface BotState {
  x: number;
  y: number;
  facing: "n" | "s" | "e" | "w";
  health: number; // 0..20
  food: number;   // 0..20
  inventory: {
    wood: number;
    stone: number;
    iron: number;
    berries: number;
    planks: number;
  };
  currentDrive: DriveKey;
  currentAction: string;
  target: { x: number; y: number } | null;
  urges: Record<DriveKey, number>; // 0..1 computed urge
  baseX: number;
  baseY: number;
  exploredCount: number;
}

export interface SimLogEntry {
  tick: number;
  drive: DriveKey;
  message: string;
  atomRef?: string;
}

export interface WorldState {
  width: number;
  height: number;
  tick: number;
  tiles: TileType[][];
  explored: boolean[][];
  mobs: MobEntity[];
  bot: BotState;
  atoms: Atom[];
  logs: SimLogEntry[];
  lastToolHint?: string;
}

export interface RepoFile {
  path: string;
  language: "markdown" | "javascript" | "python" | "json" | "yaml" | "metta" | "scheme" | "dockerfile" | "text";
  category: "docs" | "bot" | "cognitive" | "config" | "devops" | "tests" | "skills";
  description: string;
  content: string;
}

export type ActiveSection = "sandbox" | "atomspace" | "skills" | "config" | "repo" | "guide";
