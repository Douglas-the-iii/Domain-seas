export type Alignment = "good" | "evil";

export type Rarity = "common" | "rare" | "mythic" | "legendary";

export interface TechniqueDef {
  id: string;
  key: "1" | "2" | "3" | "4";
  name: string;
  color: string;
  cooldown: number;
  damageMult: number;
  range: number;
  kind: "bolt" | "slash" | "aoe" | "dash" | "heal" | "domain";
}

export interface CharacterDef {
  id: string;
  name: string;
  alignment: Alignment;
  rarity: Rarity;
  price: number; // In Douglas (Ð)
  powerMult: number;
  hpBonus: number;
  speedBonus: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  hairColor: string;
  description: string;
  spinWeightBoost?: number; // Smaller = rarer inside its tier (e.g. final character)
  unplayableBoss?: boolean;
  techniques: TechniqueDef[];
}

export interface WeaponDef {
  id: string;
  name: string;
  price: number;
  damageBonus: number;
  color: string;
  style: "katana" | "cleaver" | "spear" | "staff" | "chain" | "gauntlet";
  rarity: Rarity;
}

export interface AccessoryDef {
  id: string;
  name: string;
  price: number;
  hpBonus: number;
  speedBonus: number;
  color: string;
  slot: "head" | "back" | "aura";
  rarity: Rarity;
}

export interface IslandDef {
  id: number; // 1..10
  name: string;
  subtitle: string;
  minLevel: number;
  bossLevel: number;
  worldX: number;
  worldZ: number;
  radius: number;
  mountainOffset: { x: number; z: number };
  mountainRadius: number;
  mountainHeight: number;
  craterRadius: number;
  craterDepth: number;
  biome:
    | "harbor"
    | "bridge"
    | "maple"
    | "school"
    | "shibuya"
    | "reef"
    | "sendai"
    | "tomb"
    | "shinjuku"
    | "malevolent";
  groundColor: string;
  rockColor: string;
  skyTop: string;
  skyFog: string;
  accentColor: string;
  npcName: string;
  npcColor: string;
  npcMaxHp: number;
  npcRewardDouglas: number;
  npcRewardXp: number;
  bossName: string;
  bossColor: string;
  bossAccent: string;
  bossMaxHp: number;
  bossRewardDouglas: number;
  bossRewardXp: number;
  isFinalBoss?: boolean;
  craterWeaponId: string;
  craterAccessoryId: string;
  craterGoodCharId: string;
}

export interface ActiveQuest {
  islandId: number;
  targetCount: 5 | 10;
  currentCount: number;
  rewardDouglas: number;
  rewardXp: number;
  npcName: string;
}

export interface PlayerSave {
  version: number;
  name: string;
  alignment: Alignment | null;
  level: number;
  xp: number;
  douglas: number;
  currentIslandId: number;
  unlockedIslandId: number;
  defeatedBossIds: number[];
  eatenCharId: string; // Currently eaten/active character
  satchelCharIds: string[]; // Obtained characters waiting to be eaten or donated
  ownedWeaponIds: string[];
  equippedWeaponId: string | null;
  ownedAccessoryIds: string[];
  equippedAccessoryId: string | null;
  activeQuest: ActiveQuest | null;
  pvpEnabled: boolean;
  freeRoamUnlocked: boolean;
  totalSpins: number;
}

export interface FloatingDamage {
  id: number;
  text: string;
  color: string;
  screenX: number;
  screenY: number;
  life: number;
}

export type ActiveModal =
  | "none"
  | "shop"
  | "spin"
  | "exchange"
  | "quest"
  | "crater"
  | "map"
  | "multiplayer"
  | "satchel"
  | "victory"
  | "menu";

export type NearbyInteractable =
  | { kind: "quest"; label: string }
  | { kind: "shop"; label: string }
  | { kind: "exchange"; label: string }
  | { kind: "crater"; label: string }
  | { kind: "dock"; label: string }
  | { kind: "boss"; label: string }
  | null;

export interface RemotePlayerSnapshot {
  id: string;
  name: string;
  alignment: Alignment;
  level: number;
  islandId: number;
  charId: string;
  weaponId: string | null;
  accessoryId: string | null;
  pvpEnabled: boolean;
  freeRoam: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  inBoat: boolean;
  hp: number;
  maxHp: number;
  attackFlash: number;
}

export interface EngineSnapshot {
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  inBoat: boolean;
  inCrater: boolean;
  firstPerson: boolean;
  nearby: NearbyInteractable;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossLevel: number;
  cooldowns: [number, number, number, number];
  dashCooldown: number;
  weaponCooldown: number;
  islandId: number;
  fpsNotice: string;
  floaters: FloatingDamage[];
}

export const RarityColors: Record<Rarity, string> = {
  common: "#94A3B8",
  rare: "#38BDF8",
  mythic: "#C084FC",
  legendary: "#FBBF24",
};
