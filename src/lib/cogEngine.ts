import type { Atom, BotConfig, DriveKey, MobEntity, SimLogEntry, TileType, WorldState } from "../types";

export const WORLD_WIDTH = 22;
export const WORLD_HEIGHT = 14;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createInitialWorld(seed = 4207): WorldState {
  const rand = seededRandom(seed);
  const tiles: TileType[][] = Array.from({ length: WORLD_HEIGHT }, () =>
    Array.from({ length: WORLD_WIDTH }, () => "grass" as TileType)
  );
  const explored: boolean[][] = Array.from({ length: WORLD_HEIGHT }, () =>
    Array.from({ length: WORLD_WIDTH }, () => false)
  );

  // Winding brook across the east/south corner
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const wy = Math.round(9.5 + Math.sin(x * 0.45) * 1.4);
    if (wy >= 1 && wy < WORLD_HEIGHT - 1 && x >= 11) {
      tiles[wy][x] = "water";
      if (wy - 1 >= 0 && tiles[wy - 1][x] === "grass" && rand() > 0.35) tiles[wy - 1][x] = "sand";
      if (wy + 1 < WORLD_HEIGHT && tiles[wy + 1][x] === "grass" && rand() > 0.35) tiles[wy + 1][x] = "sand";
    }
  }

  // Base camp at center-west
  const baseX = 7;
  const baseY = 6;
  tiles[baseY][baseX - 1] = "craft";
  tiles[baseY - 1][baseX] = "chest";

  // Lava hazard pocket in bottom-west quadrant
  tiles[11][3] = "lava";
  tiles[11][4] = "lava";
  tiles[12][3] = "lava";

  // Scatter trees, stone, iron, berries
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      if (tiles[y][x] !== "grass") continue;
      const distBase = Math.hypot(x - baseX, y - baseY);
      if (distBase < 2.3) continue;

      const r = rand();
      if (r < 0.14) tiles[y][x] = "tree";
      else if (r < 0.21) tiles[y][x] = "stone";
      else if (r < 0.245) tiles[y][x] = "iron";
      else if (r < 0.295) tiles[y][x] = "berry";
    }
  }

  // Ensure a few clear starting resources near camp
  tiles[4][5] = "tree";
  tiles[5][9] = "tree";
  tiles[8][6] = "berry";
  tiles[3][8] = "stone";
  tiles[2][13] = "iron";
  tiles[4][16] = "tree";
  tiles[6][15] = "berry";

  const mobs: MobEntity[] = [
    { id: "creeper-1", kind: "creeper", x: 18, y: 3 },
    { id: "zombie-1", kind: "zombie", x: 2, y: 9 },
  ];

  // Initial explored around base
  let exploredCount = 0;
  for (let y = Math.max(0, baseY - 4); y <= Math.min(WORLD_HEIGHT - 1, baseY + 4); y++) {
    for (let x = Math.max(0, baseX - 4); x <= Math.min(WORLD_WIDTH - 1, baseX + 4); x++) {
      if (Math.hypot(x - baseX, y - baseY) <= 4.3) {
        explored[y][x] = true;
        exploredCount++;
      }
    }
  }

  const initialAtoms: Atom[] = [
    {
      id: "concept-bot",
      type: "ConceptNode",
      expression: `(ConceptNode "CogBot")`,
      subject: "CogBot",
      stvStrength: 1.0,
      stvConfidence: 0.99,
      sti: 95,
      lti: 80,
      updatedTick: 0,
    },
    {
      id: "inh-agent",
      type: "InheritanceLink",
      expression: `(InheritanceLink (ConceptNode "CogBot") (ConceptNode "AutonomousAgent"))`,
      subject: "CogBot",
      object: "AutonomousAgent",
      stvStrength: 1.0,
      stvConfidence: 0.98,
      sti: 70,
      lti: 65,
      updatedTick: 0,
    },
    {
      id: "pred-sees",
      type: "PredicateNode",
      expression: `(PredicateNode "sees")`,
      subject: "sees",
      stvStrength: 0.95,
      stvConfidence: 0.95,
      sti: 60,
      lti: 55,
      updatedTick: 0,
    },
    {
      id: "eval-home",
      type: "EvaluationLink",
      expression: `(EvaluationLink (PredicateNode "home-base") (ListLink (ConceptNode "CogBot") (ConceptNode "camp_7_6")))`,
      subject: "CogBot",
      predicate: "home-base",
      object: "camp_7_6",
      stvStrength: 0.99,
      stvConfidence: 0.96,
      sti: 64,
      lti: 75,
      updatedTick: 0,
    },
  ];

  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    tick: 0,
    tiles,
    explored,
    mobs,
    bot: {
      x: baseX,
      y: baseY,
      facing: "e",
      health: 18,
      food: 15,
      inventory: {
        wood: 2,
        stone: 1,
        iron: 0,
        berries: 1,
        planks: 4,
      },
      currentDrive: "gather",
      currentAction: "Scanning AtomSpace",
      target: null,
      urges: { safety: 0.1, hunger: 0.25, gather: 0.65, curiosity: 0.45, build: 0.35 },
      baseX,
      baseY,
      exploredCount,
    },
    atoms: initialAtoms,
    logs: [
      {
        tick: 0,
        drive: "curiosity",
        message: "AtomSpace initialized with home camp anchor at (7, 6).",
        atomRef: "eval-home",
      },
    ],
  };
}

function isWalkable(tile: TileType): boolean {
  return tile !== "water" && tile !== "lava" && tile !== "wall";
}

function upsertAtom(
  atoms: Map<string, Atom>,
  atom: Omit<Atom, "updatedTick">,
  tick: number
) {
  const existing = atoms.get(atom.id);
  if (existing) {
    atoms.set(atom.id, {
      ...existing,
      stvStrength: Number((existing.stvStrength * 0.4 + atom.stvStrength * 0.6).toFixed(2)),
      stvConfidence: Number(Math.min(0.99, Math.max(existing.stvConfidence, atom.stvConfidence) + 0.01).toFixed(2)),
      sti: Math.min(100, Math.round(Math.max(existing.sti, atom.sti))),
      updatedTick: tick,
    });
  } else {
    atoms.set(atom.id, { ...atom, updatedTick: tick });
  }
}

function findNearestTile(
  tiles: TileType[][],
  bx: number,
  by: number,
  predicate: (t: TileType, x: number, y: number) => boolean,
  maxDist = 14
): { x: number; y: number; dist: number; tile: TileType } | null {
  let best: { x: number; y: number; dist: number; tile: TileType } | null = null;
  for (let y = 0; y < tiles.length; y++) {
    for (let x = 0; x < tiles[0].length; x++) {
      const t = tiles[y][x];
      if (!predicate(t, x, y)) continue;
      const dist = Math.hypot(x - bx, y - by);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { x, y, dist, tile: t };
      }
    }
  }
  return best;
}

function getShelterSlot(tiles: TileType[][], baseX: number, baseY: number): { x: number; y: number } | null {
  const ring: Array<[number, number]> = [
    [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2],
    [2, -1], [2, 1], [2, 2],
    [1, 2], [0, 2], [-1, 2], [-2, 2],
    [-2, 1], [-2, -1],
  ];
  for (const [dx, dy] of ring) {
    const x = baseX + dx;
    const y = baseY + dy;
    if (x >= 0 && y >= 0 && x < tiles[0].length && y < tiles.length) {
      if (tiles[y][x] === "grass" || tiles[y][x] === "sand") {
        return { x, y };
      }
    }
  }
  return null;
}

function stepToward(
  world: WorldState,
  tx: number,
  ty: number
): { nx: number; ny: number; facing: "n" | "s" | "e" | "w" } {
  const { x, y } = world.bot;
  const candidates: Array<{ nx: number; ny: number; facing: "n" | "s" | "e" | "w" }> = [
    { nx: x + 1, ny: y, facing: "e" },
    { nx: x - 1, ny: y, facing: "w" },
    { nx: x, ny: y + 1, facing: "s" },
    { nx: x, ny: y - 1, facing: "n" },
  ];

  const valid = candidates.filter((c) => {
    if (c.nx < 0 || c.ny < 0 || c.nx >= world.width || c.ny >= world.height) return false;
    return isWalkable(world.tiles[c.ny][c.nx]);
  });

  if (valid.length === 0) return { nx: x, ny: y, facing: world.bot.facing };

  valid.sort((a, b) => {
    // Penalize stepping next to lava
    const lavaPenalty = (px: number, py: number) => {
      let penalty = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const lx = px + dx;
          const ly = py + dy;
          if (lx >= 0 && ly >= 0 && lx < world.width && ly < world.height && world.tiles[ly][lx] === "lava") {
            penalty += 3.5;
          }
        }
      }
      return penalty;
    };
    const da = Math.hypot(a.nx - tx, a.ny - ty) + lavaPenalty(a.nx, a.ny);
    const db = Math.hypot(b.nx - tx, b.ny - ty) + lavaPenalty(b.nx, b.ny);
    return da - db;
  });

  return valid[0];
}

export function stepSimulation(prev: WorldState, config: BotConfig): WorldState {
  const tick = prev.tick + 1;
  const tiles = prev.tiles.map((row) => [...row]);
  const explored = prev.explored.map((row) => [...row]);
  const bot = {
    ...prev.bot,
    inventory: { ...prev.bot.inventory },
    urges: { ...prev.bot.urges },
  };
  const mobs = prev.mobs.map((m) => ({ ...m }));
  const logs: SimLogEntry[] = [...prev.logs];
  const pushLog = (drive: DriveKey, message: string, atomRef?: string) => {
    logs.unshift({ tick, drive, message, atomRef });
    if (logs.length > 40) logs.length = 40;
  };

  // Attention decay in AtomSpace
  const atomMap = new Map<string, Atom>();
  for (const a of prev.atoms) {
    const decayedSti = Math.max(8, a.sti - 3);
    atomMap.set(a.id, { ...a, sti: decayedSti });
  }

  // Slowly drain food every 10 ticks; regenerate health if well-fed
  if (tick % 10 === 0 && bot.food > 0) {
    bot.food = Math.max(0, bot.food - 1);
  }
  if (bot.food >= 14 && bot.health < 20 && tick % 6 === 0) {
    bot.health = Math.min(20, bot.health + 1);
  }

  // Roaming mobs move every 2 ticks
  if (tick % 2 === 0) {
    for (const mob of mobs) {
      const distBot = Math.hypot(mob.x - bot.x, mob.y - bot.y);
      let dx = 0;
      let dy = 0;
      if (distBot < 5.5) {
        dx = Math.sign(bot.x - mob.x);
        dy = Math.sign(bot.y - mob.y);
      } else {
        const dir = (tick + mob.x * 3 + mob.y * 7) % 4;
        if (dir === 0) dx = 1;
        else if (dir === 1) dx = -1;
        else if (dir === 2) dy = 1;
        else dy = -1;
      }
      const nx = Math.max(0, Math.min(prev.width - 1, mob.x + dx));
      const ny = Math.max(0, Math.min(prev.height - 1, mob.y + dy));
      if (isWalkable(tiles[ny][nx]) && tiles[ny][nx] !== "tree") {
        mob.x = nx;
        mob.y = ny;
      }
    }
  }

  // Sensor scan: update explored grid & insert/boost Atoms
  let exploredCount = bot.exploredCount;
  const radius = Math.max(3, Math.min(7, config.perceptionRadius));
  let nearestMob: { mob: MobEntity; dist: number } | null = null;
  let nearestLavaDist = 99;

  for (let y = Math.max(0, bot.y - radius); y <= Math.min(prev.height - 1, bot.y + radius); y++) {
    for (let x = Math.max(0, bot.x - radius); x <= Math.min(prev.width - 1, bot.x + radius); x++) {
      if (Math.hypot(x - bot.x, y - bot.y) > radius + 0.4) continue;
      if (!explored[y][x]) {
        explored[y][x] = true;
        exploredCount++;
      }
      const t = tiles[y][x];
      if (t === "lava") {
        const d = Math.hypot(x - bot.x, y - bot.y);
        nearestLavaDist = Math.min(nearestLavaDist, d);
        upsertAtom(
          atomMap,
          {
            id: `eval-lava-${x}-${y}`,
            type: "EvaluationLink",
            expression: `(EvaluationLink (PredicateNode "near-hazard") (ListLink (ConceptNode "${config.botName}") (ConceptNode "lava_${x}_${y}")))`,
            subject: config.botName,
            predicate: "near-hazard",
            object: `lava_${x}_${y}`,
            stvStrength: Number(Math.max(0.4, 1 - d * 0.14).toFixed(2)),
            stvConfidence: 0.94,
            sti: Math.round(96 - d * 8),
            lti: 42,
          },
          tick
        );
      } else if (t === "tree" || t === "iron" || t === "berry" || t === "stone") {
        const label = t === "tree" ? "oak_log" : t === "iron" ? "iron_ore" : t === "berry" ? "sweet_berries" : "cobblestone";
        upsertAtom(
          atomMap,
          {
            id: `eval-res-${t}-${x}-${y}`,
            type: "EvaluationLink",
            expression: `(EvaluationLink (PredicateNode "sees-resource") (ListLink (ConceptNode "${config.botName}") (ConceptNode "${label}")))`,
            subject: config.botName,
            predicate: "sees-resource",
            object: `${label}@${x},${y}`,
            stvStrength: 0.88,
            stvConfidence: 0.85,
            sti: 58,
            lti: 26,
          },
          tick
        );
      }
    }
  }
  bot.exploredCount = exploredCount;

  // Sense mobs
  for (const mob of mobs) {
    const dist = Math.hypot(mob.x - bot.x, mob.y - bot.y);
    if (dist <= 1.2) {
      bot.health = Math.max(2, bot.health - 2);
      pushLog("safety", `${mob.kind} struck ${config.botName}! Health at ${bot.health}/20.`);
    }
    if (dist <= radius + 1.5 && (!nearestMob || dist < nearestMob.dist)) {
      nearestMob = { mob, dist };
    }
    if (dist <= radius + 1.5) {
      upsertAtom(
        atomMap,
        {
          id: `eval-mob-${mob.id}`,
          type: "EvaluationLink",
          expression: `(EvaluationLink (PredicateNode "threat-detected") (ListLink (ConceptNode "${config.botName}") (ConceptNode "${mob.kind}")))`,
          subject: config.botName,
          predicate: "threat-detected",
          object: `${mob.kind}@${mob.x},${mob.y}`,
          stvStrength: Number(Math.max(0.5, 1 - dist * 0.1).toFixed(2)),
          stvConfidence: 0.96,
          sti: Math.round(98 - dist * 6),
          lti: 55,
        },
        tick
      );
    }
  }

  // OpenPsi Drive Urgency Computation
  const hazardSignal =
    (nearestMob && nearestMob.dist <= 4.5 ? Math.min(1, (5 - nearestMob.dist) / 3.5) : 0) +
    (nearestLavaDist <= config.safety.avoidLavaRadius + 1 ? 0.65 : 0) +
    (bot.health < 10 ? 0.55 : 0);

  const hungerSignal = bot.food < 14 ? (14 - bot.food) / 14 : 0.08;
  const totalRes = bot.inventory.wood + bot.inventory.stone + bot.inventory.iron;
  const gatherSignal = totalRes < 20 ? 0.85 : 0.4;
  const shelterSlot = getShelterSlot(tiles, bot.baseX, bot.baseY);
  const buildSignal =
    shelterSlot && (bot.inventory.planks >= 2 || bot.inventory.wood >= 1) ? 0.9 : 0.18;
  const unexploredRatio = 1 - exploredCount / (prev.width * prev.height);
  const curiositySignal = Math.max(0.15, unexploredRatio * 1.15);

  const urges: Record<DriveKey, number> = {
    safety: Number(Math.min(1, hazardSignal * config.drives.safety).toFixed(2)),
    hunger: Number(Math.min(1, hungerSignal * config.drives.hunger).toFixed(2)),
    gather: Number(Math.min(1, gatherSignal * config.drives.gather).toFixed(2)),
    build: Number(Math.min(1, buildSignal * config.drives.build).toFixed(2)),
    curiosity: Number(Math.min(1, curiositySignal * config.drives.curiosity).toFixed(2)),
  };
  bot.urges = urges;

  // Pick winning OpenPsi motivator
  const orderedDrives = (Object.keys(urges) as DriveKey[]).sort((a, b) => urges[b] - urges[a]);
  const chosenDrive = orderedDrives[0];
  bot.currentDrive = chosenDrive;

  upsertAtom(
    atomMap,
    {
      id: "state-active-goal",
      type: "StateLink",
      expression: `(StateLink (ConceptNode "ActiveDrive") (ConceptNode "${chosenDrive}"))`,
      subject: "ActiveDrive",
      object: chosenDrive,
      stvStrength: urges[chosenDrive],
      stvConfidence: 0.92,
      sti: 92,
      lti: 50,
    },
    tick
  );

  // Execute action for winning drive
  const worldSnap: WorldState = { ...prev, tiles, explored, mobs, bot, tick };

  if (chosenDrive === "safety") {
    const threatX = nearestMob ? nearestMob.mob.x : bot.x;
    const threatY = nearestMob ? nearestMob.mob.y : bot.y;
    const fleeX = Math.max(0, Math.min(prev.width - 1, bot.x + Math.sign(bot.x - threatX || 1) * 4));
    const fleeY = Math.max(0, Math.min(prev.height - 1, bot.y + Math.sign(bot.y - threatY || -1) * 4));
    const next = stepToward(worldSnap, fleeX, fleeY);
    bot.x = next.nx;
    bot.y = next.ny;
    bot.facing = next.facing;
    bot.target = { x: fleeX, y: fleeY };
    bot.currentAction = nearestMob
      ? `Evading ${nearestMob.mob.kind} (${nearestMob.dist.toFixed(1)}m)`
      : "Stepping away from hazard";
    if (tick % 3 === 0) {
      pushLog("safety", `${bot.currentAction} -> (${bot.x}, ${bot.y})`, "state-active-goal");
    }
  } else if (chosenDrive === "hunger") {
    if (bot.inventory.berries > 0 && bot.food <= 12) {
      bot.inventory.berries -= 1;
      bot.food = Math.min(20, bot.food + 6);
      bot.currentAction = "Eating sweet berries (+6 food)";
      bot.target = null;
      pushLog("hunger", "Consumed sweet berries from inventory.", "state-active-goal");
    } else {
      const bush = findNearestTile(tiles, bot.x, bot.y, (t) => t === "berry");
      if (bush) {
        if (bush.dist <= 1.45) {
          tiles[bush.y][bush.x] = "grass";
          bot.inventory.berries += 2;
          bot.food = Math.min(20, bot.food + 5);
          bot.currentAction = "Foraged berry bush (+2 berries)";
          pushLog("hunger", `Harvested berry bush at (${bush.x}, ${bush.y}).`);
        } else {
          const next = stepToward(worldSnap, bush.x, bush.y);
          bot.x = next.nx;
          bot.y = next.ny;
          bot.facing = next.facing;
          bot.target = { x: bush.x, y: bush.y };
          bot.currentAction = `Moving to berries (${bush.x}, ${bush.y})`;
        }
      } else {
        bot.currentAction = "Searching for food";
      }
    }
  } else if (chosenDrive === "build" && shelterSlot) {
    if (bot.inventory.planks < 2 && bot.inventory.wood > 0) {
      bot.inventory.wood -= 1;
      bot.inventory.planks += 4;
      bot.currentAction = "Crafted 4 oak planks";
      pushLog("build", "Crafted 4 oak planks from 1 oak log at camp.");
    } else {
      const dist = Math.hypot(shelterSlot.x - bot.x, shelterSlot.y - bot.y);
      if (dist <= 1.55) {
        tiles[shelterSlot.y][shelterSlot.x] = "wall";
        bot.inventory.planks = Math.max(0, bot.inventory.planks - 2);
        bot.currentAction = `Built timber wall at (${shelterSlot.x}, ${shelterSlot.y})`;
        bot.target = null;
        pushLog("build", `Placed defensive timber wall at (${shelterSlot.x}, ${shelterSlot.y}).`);
      } else {
        const next = stepToward(worldSnap, shelterSlot.x, shelterSlot.y);
        bot.x = next.nx;
        bot.y = next.ny;
        bot.facing = next.facing;
        bot.target = shelterSlot;
        bot.currentAction = `Moving to build wall (${shelterSlot.x}, ${shelterSlot.y})`;
      }
    }
  } else if (chosenDrive === "gather") {
    const resource = findNearestTile(
      tiles,
      bot.x,
      bot.y,
      (t) => t === "iron" || t === "tree" || t === "stone"
    );
    if (resource) {
      if (resource.dist <= 1.45) {
        tiles[resource.y][resource.x] = "grass";
        if (resource.tile === "tree") {
          bot.inventory.wood += 2;
          bot.inventory.planks += 2;
          bot.currentAction = "Chopped oak log (+2 wood)";
          pushLog("gather", `Harvested oak tree at (${resource.x}, ${resource.y}).`);
        } else if (resource.tile === "iron") {
          bot.inventory.iron += 2;
          bot.currentAction = "Mined iron ore (+2 iron)";
          pushLog("gather", `Mined iron ore vein at (${resource.x}, ${resource.y}).`);
        } else {
          bot.inventory.stone += 2;
          bot.currentAction = "Quarried stone (+2 stone)";
          pushLog("gather", `Quarried cobblestone at (${resource.x}, ${resource.y}).`);
        }
        bot.target = null;
      } else {
        const next = stepToward(worldSnap, resource.x, resource.y);
        bot.x = next.nx;
        bot.y = next.ny;
        bot.facing = next.facing;
        bot.target = { x: resource.x, y: resource.y };
        const name = resource.tile === "tree" ? "oak tree" : resource.tile === "iron" ? "iron ore" : "stone";
        bot.currentAction = `Pathing to ${name} (${resource.x}, ${resource.y})`;
      }
    } else {
      bot.currentAction = "Patrolling camp perimeter";
    }
  } else {
    // Curiosity: walk toward nearest unexplored walkable tile
    let target: { x: number; y: number } | null = null;
    let bestD = 999;
    for (let y = 0; y < prev.height; y++) {
      for (let x = 0; x < prev.width; x++) {
        if (!explored[y][x] && isWalkable(tiles[y][x])) {
          const d = Math.hypot(x - bot.x, y - bot.y);
          if (d < bestD) {
            bestD = d;
            target = { x, y };
          }
        }
      }
    }
    if (!target) {
      // Gentle wander around map
      target = {
        x: (bot.x + 5 + tick) % prev.width,
        y: (bot.y + 3 + Math.floor(tick / 3)) % prev.height,
      };
    }
    const next = stepToward(worldSnap, target.x, target.y);
    bot.x = next.nx;
    bot.y = next.ny;
    bot.facing = next.facing;
    bot.target = target;
    bot.currentAction = `Exploring chunk (${target.x}, ${target.y})`;
    if (tick % 4 === 0) {
      pushLog("curiosity", `Expanding AtomSpace spatial map toward (${target.x}, ${target.y}).`);
    }
  }

  // Keep AtomSpace crisp (top 48 most important atoms)
  const atoms = Array.from(atomMap.values())
    .sort((a, b) => b.sti - a.sti || b.updatedTick - a.updatedTick)
    .slice(0, 48);

  return {
    ...prev,
    tick,
    tiles,
    explored,
    mobs,
    bot,
    atoms,
    logs,
  };
}
