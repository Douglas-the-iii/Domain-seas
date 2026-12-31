import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Anchor,
  ArrowUpRight,
  Coins,
  Compass,
  Copy,
  Crown,
  Flame,
  Gift,
  Lock,
  Map as MapIcon,
  Menu,
  Mountain,
  RefreshCw,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DomainSeasAudio } from "./audio";
import {
  ACCESSORIES,
  createDefaultSave,
  getAccessoryById,
  getCharacterById,
  getExchangePayout,
  getIslandById,
  getShopCharacters,
  getWeaponById,
  ISLANDS,
  loadPlayerSave,
  MAX_LEVEL,
  persistPlayerSave,
  rollSpinCharacter,
  SPIN_COST_EVIL,
  SPIN_COST_GOOD,
  SPIN_DISPLAY_LABELS,
  WEAPONS,
  xpForLevel,
} from "./data";
import { DomainSeasEngine } from "./engine";
import {
  type ActiveModal,
  type Alignment,
  type CharacterDef,
  type EngineSnapshot,
  type IslandDef,
  type PlayerSave,
  RarityColors,
  type RemotePlayerSnapshot,
} from "./types";

interface Props {
  onOpenLegacyGojo?: () => void;
  onOpenCogCraft?: () => void;
}

const INITIAL_SNAP: EngineSnapshot = {
  hp: 200,
  maxHp: 200,
  x: 0,
  y: 2,
  z: 28,
  inBoat: false,
  inCrater: false,
  firstPerson: false,
  nearby: null,
  bossActive: false,
  bossName: "",
  bossHp: 0,
  bossMaxHp: 1,
  bossLevel: 10,
  cooldowns: [0, 0, 0, 0],
  dashCooldown: 0,
  weaponCooldown: 0,
  islandId: 1,
  fpsNotice: "",
  floaters: [],
};

function formatDouglas(n: number) {
  return `${Math.round(n).toLocaleString()} Ð`;
}

export function DomainSeasGame({ onOpenLegacyGojo, onOpenCogCraft }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DomainSeasEngine | null>(null);
  const audioRef = useRef<DomainSeasAudio>(new DomainSeasAudio());

  const [existingSave] = useState<PlayerSave | null>(() => loadPlayerSave());
  const [started, setStarted] = useState(false);
  const [playerNameInput, setPlayerNameInput] = useState(existingSave?.name || "Sorcerer");
  const [selectedAlignment, setSelectedAlignment] = useState<Alignment>(existingSave?.alignment || "good");

  const [save, setSave] = useState<PlayerSave>(() => existingSave || createDefaultSave("good", "Sorcerer"));
  const saveRef = useRef<PlayerSave>(save);
  saveRef.current = save;

  const [snap, setSnap] = useState<EngineSnapshot>(INITIAL_SNAP);
  const [modal, setModal] = useState<ActiveModal>("none");
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: "info" | "good" | "warn" } | null>(null);

  // Spin Wheel state
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinResult, setSpinResult] = useState<CharacterDef | null>(null);

  // Eat confirmation
  const [pendingEatCharId, setPendingEatCharId] = useState<string | null>(null);

  // Multiplayer state
  const [roomCode, setRoomCode] = useState(() => {
    const param = new URLSearchParams(window.location.search).get("dsroom");
    return (param || "SEAS1").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "SEAS1";
  });
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerSnapshot[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<Array<{ fromName: string; text: string; alignment: Alignment }>>([]);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Crater shop tab
  const [craterTab, setCraterTab] = useState<"chars" | "weapons" | "accessories">("weapons");

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string, tone: "info" | "good" | "warn" = "info") => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // Persist save whenever it changes after starting
  useEffect(() => {
    if (!started || !save.alignment) return;
    persistPlayerSave(save);
  }, [save, started]);

  const grantXpAndDouglas = useCallback(
    (xpGain: number, douglasGain: number, extra?: (prev: PlayerSave) => Partial<PlayerSave>) => {
      setSave((prev) => {
        let level = prev.level;
        let xp = prev.xp + xpGain;
        let leveledUp = false;
        while (level < MAX_LEVEL && xp >= xpForLevel(level)) {
          xp -= xpForLevel(level);
          level++;
          leveledUp = true;
        }
        if (leveledUp) {
          audioRef.current.playLevelUp();
          showToast(`LEVEL UP! You are now Level ${level}!`, "good");
        }
        const next: PlayerSave = {
          ...prev,
          level,
          xp: level >= MAX_LEVEL ? 0 : xp,
          douglas: prev.douglas + douglasGain,
          ...(extra ? extra(prev) : {}),
        };
        return next;
      });
    },
    [showToast]
  );

  const handleNpcDefeated = useCallback(
    (island: IslandDef, isBoss: boolean) => {
      audioRef.current.playDouglas();
      if (isBoss) {
        audioRef.current.playVictory();
        grantXpAndDouglas(island.bossRewardXp, island.bossRewardDouglas, (prev) => {
          const defeated = prev.defeatedBossIds.includes(island.id)
            ? prev.defeatedBossIds
            : [...prev.defeatedBossIds, island.id];
          const unlocked = Math.min(10, Math.max(prev.unlockedIslandId, island.id + 1));
          const freeRoam = prev.freeRoamUnlocked || Boolean(island.isFinalBoss);
          if (island.isFinalBoss && !prev.freeRoamUnlocked) {
            setModal("victory");
          } else if (!prev.defeatedBossIds.includes(island.id) && island.id < 10) {
            showToast(
              `BOSS DEFEATED! +${formatDouglas(island.bossRewardDouglas)} — Island ${island.id + 1} unlocked!`,
              "good"
            );
          } else {
            showToast(`Defeated ${island.bossName}! +${formatDouglas(island.bossRewardDouglas)}`, "good");
          }
          return {
            defeatedBossIds: defeated,
            unlockedIslandId: unlocked,
            freeRoamUnlocked: freeRoam,
          };
        });
        return;
      }

      // Regular NPC defeat -> update 5/10 quest progress if active on this island
      let questRewardD = 0;
      let questRewardX = 0;
      let finishedQuest = false;
      grantXpAndDouglas(island.npcRewardXp, island.npcRewardDouglas, (prev) => {
        if (prev.activeQuest && prev.activeQuest.islandId === island.id) {
          const nextCount = prev.activeQuest.currentCount + 1;
          if (nextCount >= prev.activeQuest.targetCount) {
            questRewardD = prev.activeQuest.rewardDouglas;
            questRewardX = prev.activeQuest.rewardXp;
            finishedQuest = true;
            return {
              douglas: prev.douglas + island.npcRewardDouglas + questRewardD,
              xp: prev.xp + island.npcRewardXp + questRewardX,
              activeQuest: null,
            };
          }
          return {
            activeQuest: { ...prev.activeQuest, currentCount: nextCount },
          };
        }
        return {};
      });
      if (finishedQuest) {
        showToast(`QUEST COMPLETE! Bonus +${formatDouglas(questRewardD)} & +${questRewardX} XP!`, "good");
      }
    },
    [grantXpAndDouglas, showToast]
  );

  // Boot Three.js engine when started
  useEffect(() => {
    if (!started || !mountRef.current) return;
    audioRef.current.setEnabled(soundOn);

    const engine = new DomainSeasEngine(mountRef.current, audioRef.current, {
      getSave: () => saveRef.current,
      onSnapshot: (s) => setSnap(s),
      onNpcDefeated: handleNpcDefeated,
      onIslandEntered: (id) => {
        setSave((prev) => (prev.currentIslandId === id ? prev : { ...prev, currentIslandId: id }));
      },
      onInteract: (kind) => {
        if (kind === "quest") setModal("quest");
        else if (kind === "shop") setModal("shop");
        else if (kind === "exchange") setModal("exchange");
        else if (kind === "crater") setModal("crater");
      },
      onToast: showToast,
      onRemotePlayersUpdate: (players) => setRemotePlayers(players),
      onChatReceived: (fromName, text, alignment) => {
        setChatLog((prev) => [...prev.slice(-18), { fromName, text, alignment }]);
      },
    });
    engineRef.current = engine;

    // Auto-connect to co-op room so online multiplayer works immediately!
    const s = saveRef.current;
    if (s.alignment) {
      engine.mp.connect(roomCode, {
        name: s.name,
        alignment: s.alignment,
        level: s.level,
        islandId: s.currentIslandId,
        charId: s.eatenCharId,
        weaponId: s.equippedWeaponId,
        accessoryId: s.equippedAccessoryId,
        pvpEnabled: s.pvpEnabled,
        freeRoam: s.freeRoamUnlocked,
        x: 0,
        y: 2.2,
        z: 28,
        rotY: 0,
        inBoat: false,
        hp: 200,
        maxHp: 200,
        attackFlash: 0,
      });
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);

  // Pause movement/input when modal is open
  useEffect(() => {
    engineRef.current?.setPaused(modal !== "none");
  }, [modal]);

  // Keep 3D rig synced with eaten character, weapon, and accessory changes
  useEffect(() => {
    engineRef.current?.refreshPlayerLook();
  }, [save.eatenCharId, save.equippedWeaponId, save.equippedAccessoryId, save.level]);

  // Sound toggle
  useEffect(() => {
    audioRef.current.setEnabled(soundOn && started);
  }, [soundOn, started]);

  const startNewAdventure = (alignment: Alignment) => {
    const clean = playerNameInput.trim().slice(0, 20) || (alignment === "evil" ? "CurseUser" : "Sorcerer");
    const fresh = createDefaultSave(alignment, clean);
    setSave(fresh);
    persistPlayerSave(fresh);
    setStarted(true);
  };

  const continueAdventure = () => {
    if (!existingSave) return;
    setSave(existingSave);
    setStarted(true);
  };

  const activeIsland = getIslandById(snap.islandId || save.currentIslandId);
  const eatenChar = getCharacterById(save.eatenCharId);
  const equippedWeapon = getWeaponById(save.equippedWeaponId);
  const equippedAccessory = getAccessoryById(save.equippedAccessoryId);
  const alignment: Alignment = save.alignment || "good";
  const shopChars = useMemo(() => getShopCharacters(alignment), [alignment]);
  const spinCost = alignment === "evil" ? SPIN_COST_EVIL : SPIN_COST_GOOD;
  const xpNeeded = xpForLevel(save.level);
  const xpPct = save.level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((save.xp / xpNeeded) * 100));

  const buyCharacter = (ch: CharacterDef) => {
    if (ch.unplayableBoss) return;
    if (save.douglas < ch.price) {
      showToast(`Need ${formatDouglas(ch.price - save.douglas)} more Douglas!`, "warn");
      return;
    }
    audioRef.current.playDouglas();
    setSave((prev) => ({
      ...prev,
      douglas: prev.douglas - ch.price,
      satchelCharIds: [...prev.satchelCharIds, ch.id],
    }));
    showToast(`Bought ${ch.name}! Open Satchel or click EAT to gain its powers.`, "good");
  };

  const doSpin = () => {
    if (spinning) return;
    if (save.douglas < spinCost) {
      showToast(`Need ${formatDouglas(spinCost - save.douglas)} more Douglas to spin!`, "warn");
      return;
    }
    setSpinning(true);
    setSpinResult(null);
    setSave((prev) => ({ ...prev, douglas: prev.douglas - spinCost, totalSpins: prev.totalSpins + 1 }));

    const won = rollSpinCharacter(alignment);
    // Land wheel slice visually on won rarity
    const targetSectorAngle =
      won.rarity === "common" ? 75 : won.rarity === "rare" ? 210 : won.rarity === "mythic" ? 295 : 344;
    const nextAngle = wheelAngle + 360 * 5 + (360 - (wheelAngle % 360)) + targetSectorAngle;
    setWheelAngle(nextAngle);

    let tickCount = 0;
    const ticker = window.setInterval(() => {
      tickCount++;
      audioRef.current.playSpinTick();
      if (tickCount > 14) window.clearInterval(ticker);
    }, 155);

    window.setTimeout(() => {
      window.clearInterval(ticker);
      setSpinning(false);
      setSpinResult(won);
      audioRef.current.playSpinWin(won.rarity);
      setSave((prev) => ({
        ...prev,
        satchelCharIds: [...prev.satchelCharIds, won.id],
      }));
      showToast(`SPUN ${won.rarity.toUpperCase()}: ${won.name}! Eat it in your Satchel.`, "good");
    }, 2650);
  };

  const confirmEatCharacter = (charId: string) => {
    const ch = getCharacterById(charId);
    if (ch.unplayableBoss) return;
    audioRef.current.playEat();
    setSave((prev) => {
      const idx = prev.satchelCharIds.indexOf(charId);
      const nextSatchel = [...prev.satchelCharIds];
      if (idx >= 0) nextSatchel.splice(idx, 1);
      return {
        ...prev,
        eatenCharId: charId,
        satchelCharIds: nextSatchel,
      };
    });
    setPendingEatCharId(null);
    showToast(`Ate ${ch.name}! Old powers lost — new powers awakened!`, "good");
  };

  const donateCharacter = (charId: string, source: "satchel" | "active") => {
    const ch = getCharacterById(charId);
    const payout = getExchangePayout(ch);
    audioRef.current.playDouglas();
    setSave((prev) => {
      if (source === "satchel") {
        const idx = prev.satchelCharIds.indexOf(charId);
        if (idx < 0) return prev;
        const next = [...prev.satchelCharIds];
        next.splice(idx, 1);
        return { ...prev, douglas: prev.douglas + payout, satchelCharIds: next };
      }
      const starter = prev.alignment === "evil" ? "hazenoki" : "yuji";
      return { ...prev, douglas: prev.douglas + payout, eatenCharId: starter };
    });
    showToast(`Donated ${ch.name} for +${formatDouglas(payout)}!`, "good");
  };

  const takeQuest = (targetCount: 5 | 10) => {
    const mult = targetCount === 10 ? 2.35 : 1.0;
    const rewardDouglas = Math.round(activeIsland.npcRewardDouglas * targetCount * 0.9 * mult);
    const rewardXp = Math.round(activeIsland.npcRewardXp * targetCount * 0.85 * mult);
    setSave((prev) => ({
      ...prev,
      activeQuest: {
        islandId: activeIsland.id,
        targetCount,
        currentCount: 0,
        rewardDouglas,
        rewardXp,
        npcName: activeIsland.npcName,
      },
    }));
    setModal("none");
    showToast(`Quest accepted: Defeat ${targetCount} ${activeIsland.npcName}s!`, "info");
  };

  const buyWeapon = (wId: string) => {
    const w = WEAPONS.find((x) => x.id === wId);
    if (!w) return;
    if (save.ownedWeaponIds.includes(wId)) {
      setSave((prev) => ({ ...prev, equippedWeaponId: wId }));
      showToast(`Equipped ${w.name}.`, "info");
      return;
    }
    if (save.douglas < w.price) {
      showToast(`Need ${formatDouglas(w.price - save.douglas)} more Douglas!`, "warn");
      return;
    }
    audioRef.current.playDouglas();
    setSave((prev) => ({
      ...prev,
      douglas: prev.douglas - w.price,
      ownedWeaponIds: [...prev.ownedWeaponIds, wId],
      equippedWeaponId: wId,
    }));
    showToast(`Purchased & equipped ${w.name}!`, "good");
  };

  const buyAccessory = (aId: string) => {
    const a = ACCESSORIES.find((x) => x.id === aId);
    if (!a) return;
    if (save.ownedAccessoryIds.includes(aId)) {
      setSave((prev) => ({ ...prev, equippedAccessoryId: aId }));
      showToast(`Equipped ${a.name}.`, "info");
      return;
    }
    if (save.douglas < a.price) {
      showToast(`Need ${formatDouglas(a.price - save.douglas)} more Douglas!`, "warn");
      return;
    }
    audioRef.current.playDouglas();
    setSave((prev) => ({
      ...prev,
      douglas: prev.douglas - a.price,
      ownedAccessoryIds: [...prev.ownedAccessoryIds, aId],
      equippedAccessoryId: aId,
    }));
    showToast(`Purchased & equipped ${a.name}!`, "good");
  };

  const joinRoom = () => {
    const code = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "SEAS1";
    setRoomCode(code);
    engineRef.current?.mp.connect(code, {
      name: save.name,
      alignment,
      level: save.level,
      islandId: snap.islandId,
      charId: save.eatenCharId,
      weaponId: save.equippedWeaponId,
      accessoryId: save.equippedAccessoryId,
      pvpEnabled: save.pvpEnabled,
      freeRoam: save.freeRoamUnlocked,
      x: snap.x,
      y: snap.y,
      z: snap.z,
      rotY: 0,
      inBoat: snap.inBoat,
      hp: snap.hp,
      maxHp: snap.maxHp,
      attackFlash: 0,
    });
    showToast(`Joined Co-op Room ${code}!`, "good");
  };

  const copyInviteLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("dsroom", roomCode);
    void navigator.clipboard?.writeText(url.toString());
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 1800);
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    engineRef.current?.mp.sendChat(chatInput, save.name, alignment);
    setChatInput("");
  };

  // Start Screen
  if (!started) {
    return (
      <div className="min-h-screen w-full bg-[#061124] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden">
        {/* Stylized sunlit sea horizon backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 50% 25%, rgba(14,165,233,0.38) 0%, rgba(15,23,42,0.92) 56%, rgba(6,17,36,1) 100%)",
          }}
        />
        <div className="relative z-10 max-w-3xl w-full space-y-6">
          <div className="text-center space-y-2">
            <h1
              className="text-5xl sm:text-6xl font-bold tracking-tight text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              DOMAIN SEAS
            </h1>
            <p className="text-sm sm:text-base text-sky-200/90 max-w-xl mx-auto">
              Sail across 10 cursed islands, complete 5/10 NPC quests, spin &amp; eat rare characters,
              climb crater mountains for secret merchants, and defeat final boss Sukuna in online co-op.
            </p>
          </div>

          <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 shrink-0">
                Explorer Name
              </label>
              <input
                type="text"
                value={playerNameInput}
                maxLength={20}
                onChange={(e) => setPlayerNameInput(e.target.value)}
                placeholder="Enter your name"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedAlignment("good")}
                className={`text-left p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                  selectedAlignment === "good"
                    ? "border-sky-400 bg-sky-950/60"
                    : "border-slate-700 bg-slate-950/70 hover:border-slate-500"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-lg text-sky-300 flex items-center gap-2">
                    <Shield className="w-5 h-5" /> Good (Sorcerer)
                  </span>
                  <span className="text-[11px] font-mono text-sky-200">20 Characters</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Start with <strong>Yuji Itadori</strong>. Unlock Ino, Nobara, Nanami, Todo, Hakari, Maki,
                  Toji, Higuruma, Megumi, Gojo, and rarest Legendary <strong>Modulo Yuji</strong>.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedAlignment("evil")}
                className={`text-left p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                  selectedAlignment === "evil"
                    ? "border-purple-400 bg-purple-950/60"
                    : "border-slate-700 bg-slate-950/70 hover:border-slate-500"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-lg text-purple-300 flex items-center gap-2">
                    <Flame className="w-5 h-5" /> Evil (Curse User)
                  </span>
                  <span className="text-[11px] font-mono text-purple-200">9 Playable</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Start with <strong>Iori Hazenoki</strong>. Unlock Reggie Star, Dagon, Hanami, Toji, Jogo,
                  Mahito, Kashimo &amp; <strong>Kenjaku</strong>. Sukuna stays locked as Final Boss.
                </p>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => startNewAdventure(selectedAlignment)}
                className="flex-1 py-3 px-5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                Start New Voyage as {selectedAlignment === "good" ? "Good" : "Evil"}
              </button>
              {existingSave && (
                <button
                  type="button"
                  onClick={continueAdventure}
                  className="py-3 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  Continue ({existingSave.name} • Lv.{existingSave.level})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs text-slate-400">
              <span>Co-op Online Multiplayer · Optional PvP · Currency: Douglas (Ð)</span>
              <div className="flex items-center gap-3">
                {onOpenLegacyGojo && (
                  <button
                    type="button"
                    onClick={onOpenLegacyGojo}
                    className="hover:text-sky-300 underline cursor-pointer"
                  >
                    Gojo vs Sukuna Arena
                  </button>
                )}
                {onOpenCogCraft && (
                  <button
                    type="button"
                    onClick={onOpenCogCraft}
                    className="hover:text-emerald-300 underline cursor-pointer"
                  >
                    CogCraft Studio
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#061124] overflow-hidden select-none text-slate-100">
      {/* Fullscreen 3D WebGL Canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected 3D Floating Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-10">
        {snap.floaters.map((f) => (
          <div
            key={f.id}
            style={{
              left: `${f.screenX}px`,
              top: `${f.screenY}px`,
              color: f.color,
              opacity: f.life,
              transform: "translate(-50%, -50%)",
            }}
            className="absolute font-mono font-extrabold text-sm drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
          >
            {f.text}
          </div>
        ))}
      </div>

      {/* Top-Left Player Status HUD (No backdrop-blur over WebGL) */}
      <div className="fixed top-3 left-3 z-20 flex flex-col gap-2 max-w-[260px]">
        <div className="bg-slate-950/90 border border-slate-700/90 rounded-lg px-3 py-2.5 space-y-1.5 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              {save.freeRoamUnlocked && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
              <span className="font-bold text-sm truncate">{save.name}</span>
            </div>
            <span
              className={`text-[11px] font-bold uppercase tracking-wide ${
                alignment === "good" ? "text-sky-400" : "text-purple-400"
              }`}
            >
              {alignment}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-amber-300 font-bold">Lv. {save.level}</span>
            <span className="text-emerald-300 font-bold flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" /> {formatDouglas(save.douglas)}
            </span>
          </div>

          {/* HP Bar */}
          <div className="space-y-0.5">
            <div className="h-2.5 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-100"
                style={{ width: `${Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-300">
              <span>HP {snap.hp}/{snap.maxHp}</span>
              <span>XP {save.level >= MAX_LEVEL ? "MAX" : `${xpPct}%`}</span>
            </div>
          </div>

          {/* XP Bar */}
          <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
            <div className="h-full bg-sky-400 transition-[width] duration-150" style={{ width: `${xpPct}%` }} />
          </div>

          <div className="text-[11px] text-slate-300 truncate pt-0.5 border-t border-slate-800">
            Power: <strong style={{ color: RarityColors[eatenChar.rarity] }}>{eatenChar.name}</strong>
          </div>
        </div>

        {/* Active Quest Box */}
        {save.activeQuest && (
          <div className="bg-slate-950/90 border border-amber-500/70 rounded-lg px-3 py-2 text-xs shadow-lg">
            <div className="font-bold text-amber-300 flex items-center justify-between">
              <span>Active Quest</span>
              <span className="font-mono">
                {save.activeQuest.currentCount}/{save.activeQuest.targetCount}
              </span>
            </div>
            <div className="text-slate-200">
              Defeat {save.activeQuest.npcName}s on Island {save.activeQuest.islandId}
            </div>
            <div className="text-[10px] text-emerald-300 font-mono mt-0.5">
              +{formatDouglas(save.activeQuest.rewardDouglas)} · +{save.activeQuest.rewardXp} XP
            </div>
          </div>
        )}
      </div>

      {/* Top-Center Island Boss Health Bar */}
      {snap.bossActive && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-20 w-[min(90vw,420px)] bg-slate-950/92 border border-red-500/80 rounded-lg px-3.5 py-2 shadow-xl">
          <div className="flex items-center justify-between text-xs font-bold mb-1">
            <span className="text-red-300 truncate">
              {activeIsland.isFinalBoss ? "FINAL BOSS: " : "BOSS: "}
              {snap.bossName}
            </span>
            <span className="font-mono text-amber-300">Lv. {snap.bossLevel}</span>
          </div>
          <div className="h-3 bg-slate-800 rounded overflow-hidden">
            <div
              className="h-full bg-red-600 transition-[width] duration-100"
              style={{ width: `${Math.max(0, Math.min(100, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100))}%` }}
            />
          </div>
          <div className="text-right text-[10px] font-mono text-slate-300 mt-0.5">
            {snap.bossHp.toLocaleString()} / {snap.bossMaxHp.toLocaleString()}
            {save.level < snap.bossLevel && (
              <span className="ml-2 text-amber-300">Level up to {snap.bossLevel} for full damage!</span>
            )}
          </div>
        </div>
      )}

      {/* Top-Right Island Badge & Utility Bar */}
      <div className="fixed top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="bg-slate-950/90 border border-slate-700/90 rounded-lg px-3 py-1.5 flex items-center gap-2 text-xs shadow-lg">
          <Compass className="w-4 h-4 text-sky-400" />
          <span className="font-bold text-white">
            {activeIsland.id}/10 {activeIsland.name}
          </span>
          <span className="font-mono text-slate-400">Lv.{activeIsland.minLevel}–{activeIsland.bossLevel}</span>
          {save.freeRoamUnlocked && (
            <span className="text-amber-300 font-bold ml-1">FREE ROAM</span>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-1.5 max-w-[380px]">
          <button
            type="button"
            onClick={() => setModal("shop")}
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" /> Shop
          </button>
          <button
            type="button"
            onClick={() => setModal("spin")}
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-purple-500/70 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-purple-400" /> Spin
          </button>
          <button
            type="button"
            onClick={() => setModal("satchel")}
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Utensils className="w-3.5 h-3.5 text-emerald-400" /> Eat ({save.satchelCharIds.length})
          </button>
          <button
            type="button"
            onClick={() => setModal("map")}
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-sky-400" /> Islands
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.teleportToCraterTop()}
            title="Climb to this island's mountain crater rim"
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-amber-500/60 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Mountain className="w-3.5 h-3.5 text-amber-400" /> Crater
          </button>
          <button
            type="button"
            onClick={() => setModal("multiplayer")}
            className="px-2.5 py-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-sky-500/70 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-sky-400" /> Co-op ({remotePlayers.length + 1})
          </button>
          <button
            type="button"
            onClick={() => {
              setSave((prev) => {
                const next = !prev.pvpEnabled;
                showToast(next ? "PvP ENABLED (duels only vs PvP-ON players)" : "Co-op Mode (PvP OFF)", "info");
                return { ...prev, pvpEnabled: next };
              });
            }}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
              save.pvpEnabled
                ? "bg-red-950/95 border-red-500 text-red-200"
                : "bg-slate-950/92 border-slate-700 text-emerald-300"
            }`}
          >
            {save.pvpEnabled ? "PvP ON" : "Co-op"}
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="p-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-slate-700 cursor-pointer"
            aria-label="Toggle sound"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-slate-200" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
          <button
            type="button"
            onClick={() => setModal("menu")}
            className="p-1.5 rounded-md bg-slate-950/92 hover:bg-slate-800 border border-slate-700 cursor-pointer"
            aria-label="Menu"
          >
            <Menu className="w-4 h-4 text-slate-200" />
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg text-xs font-bold shadow-xl border ${
            toast.tone === "good"
              ? "bg-emerald-950/95 border-emerald-400 text-emerald-200"
              : toast.tone === "warn"
              ? "bg-red-950/95 border-red-400 text-red-200"
              : "bg-slate-950/95 border-sky-400 text-sky-200"
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Nearby Interact Prompt */}
      {snap.nearby && modal === "none" && (
        <button
          type="button"
          onClick={() => engineRef.current?.interactNearest()}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-xl cursor-pointer flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          {snap.nearby.label}
        </button>
      )}

      {/* Bottom Action Hotbar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap justify-center items-center gap-1.5 bg-slate-950/92 border border-slate-700 rounded-xl px-2.5 py-2 shadow-2xl max-w-[96vw]">
        {eatenChar.techniques.map((tech, idx) => {
          const cd = snap.cooldowns[idx] || 0;
          return (
            <button
              key={tech.id}
              type="button"
              onClick={() => engineRef.current?.triggerTechnique(idx as 0 | 1 | 2 | 3)}
              className="relative px-2.5 py-1.5 rounded-lg border text-left min-w-[78px] bg-slate-900 hover:bg-slate-800 cursor-pointer overflow-hidden"
              style={{ borderColor: cd > 0 ? "#475569" : tech.color }}
            >
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="font-bold text-white">[{tech.key}]</span>
                {cd > 0 && <span className="text-amber-300">{cd.toFixed(1)}s</span>}
              </div>
              <div className="text-[11px] font-semibold truncate" style={{ color: tech.color }}>
                {tech.name}
              </div>
            </button>
          );
        })}

        <div className="w-px h-8 bg-slate-700 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={() => engineRef.current?.triggerWeaponStrike()}
          className="px-2.5 py-1.5 rounded-lg border border-amber-500/70 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
        >
          <span className="font-mono text-amber-300">[E]</span>{" "}
          {equippedWeapon ? equippedWeapon.name.split(" ")[0] : "Strike"}
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.triggerDash()}
          className="px-2.5 py-1.5 rounded-lg border border-sky-500/70 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
        >
          <span className="font-mono text-sky-300">[Q]</span> Dash
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.toggleBoat()}
          className="px-2.5 py-1.5 rounded-lg border border-cyan-500/70 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Anchor className="w-3 h-3 text-cyan-300" />
          <span className="font-mono text-cyan-300">[B]</span> {snap.inBoat ? "Land" : "Boat"}
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.toggleFirstPerson()}
          className="px-2.5 py-1.5 rounded-lg border border-slate-600 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
        >
          <span className="font-mono text-slate-300">[-]</span> {snap.firstPerson ? "3rd" : "1st"}
        </button>
      </div>

      {/* Subtle Bottom-Left Control Hint */}
      <div className="fixed bottom-3 left-3 z-10 hidden lg:block text-[10px] font-mono text-slate-200/80 bg-slate-950/70 px-2.5 py-1 rounded border border-slate-800">
        WASD Move · Drag Camera · Space×2 Double Jump · Click/[F] Punch · [G] Talk
      </div>

      {/* ================= MODALS ================= */}
      {modal !== "none" && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-3xl max-h-[86vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <div className="flex items-center gap-2 font-bold text-base">
                {modal === "shop" && (
                  <>
                    <ShoppingBag className="w-5 h-5 text-amber-400" /> Character Shop ({alignment.toUpperCase()})
                  </>
                )}
                {modal === "spin" && (
                  <>
                    <RefreshCw className="w-5 h-5 text-purple-400" /> Cursed Spin Wheel
                  </>
                )}
                {modal === "satchel" && (
                  <>
                    <Utensils className="w-5 h-5 text-emerald-400" /> Satchel — Eat Character Power
                  </>
                )}
                {modal === "exchange" && (
                  <>
                    <Gift className="w-5 h-5 text-purple-400" /> Character Exchange Point
                  </>
                )}
                {modal === "quest" && (
                  <>
                    <Swords className="w-5 h-5 text-amber-400" /> Quest Giver — {activeIsland.name}
                  </>
                )}
                {modal === "crater" && (
                  <>
                    <Mountain className="w-5 h-5 text-amber-400" /> Secret Crater Merchant
                  </>
                )}
                {modal === "map" && (
                  <>
                    <MapIcon className="w-5 h-5 text-sky-400" /> Domain Seas — 10 Islands
                  </>
                )}
                {modal === "multiplayer" && (
                  <>
                    <Users className="w-5 h-5 text-sky-400" /> Online Co-op Lobby
                  </>
                )}
                {modal === "victory" && (
                  <>
                    <Crown className="w-5 h-5 text-amber-400" /> Sukuna Defeated — Free Roam Unlocked!
                  </>
                )}
                {modal === "menu" && (
                  <>
                    <Menu className="w-5 h-5 text-slate-300" /> Domain Seas Menu
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-emerald-300 font-bold">{formatDouglas(save.douglas)}</span>
                <button
                  type="button"
                  onClick={() => setModal("none")}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {/* SHOP */}
              {modal === "shop" && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <span>
                      Ordered cheapest → most expensive. Buying adds to your <strong>Satchel</strong> — eat it to gain powers!
                    </span>
                    <button
                      type="button"
                      onClick={() => setModal("spin")}
                      className="px-3 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
                    >
                      Try Spin Wheel ({formatDouglas(spinCost)})
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {shopChars.map((ch) => {
                      const canAfford = save.douglas >= ch.price;
                      return (
                        <div
                          key={ch.id}
                          className="p-3 rounded-lg border bg-slate-950/90 flex flex-col justify-between gap-2"
                          style={{ borderColor: ch.unplayableBoss ? "#7F1D1D" : RarityColors[ch.rarity] }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-white flex items-center gap-1.5">
                                {ch.unplayableBoss && <Lock className="w-3.5 h-3.5 text-red-400" />}
                                {ch.name}
                              </span>
                              <span
                                className="text-[10px] font-mono uppercase font-bold"
                                style={{ color: RarityColors[ch.rarity] }}
                              >
                                {ch.rarity}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">{ch.description}</p>
                            {!ch.unplayableBoss && (
                              <div className="text-[10px] font-mono text-slate-300 mt-1.5">
                                Power ×{ch.powerMult.toFixed(2)} · +{ch.hpBonus} HP
                              </div>
                            )}
                          </div>
                          {ch.unplayableBoss ? (
                            <div className="text-[11px] font-bold text-red-400 bg-red-950/50 border border-red-800/70 rounded px-2.5 py-1.5 text-center">
                              FINAL BOSS — CANNOT BE PLAYED
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => buyCharacter(ch)}
                              disabled={!canAfford}
                              className={`w-full py-1.5 rounded text-xs font-bold cursor-pointer ${
                                canAfford
                                  ? "bg-amber-400 hover:bg-amber-300 text-slate-950"
                                  : "bg-slate-800 text-slate-500 cursor-not-allowed"
                              }`}
                            >
                              {ch.price === 0 ? "Free Starter" : `Buy for ${formatDouglas(ch.price)}`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* SPIN WHEEL */}
              {modal === "spin" && (
                <div className="flex flex-col md:flex-row items-center gap-6 py-2">
                  <div className="relative w-60 h-60 shrink-0">
                    {/* Pointer */}
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-amber-300" />
                    <div
                      className="w-full h-full rounded-full border-4 border-slate-600 shadow-2xl"
                      style={{
                        transform: `rotate(${wheelAngle}deg)`,
                        transition: spinning ? "transform 2.6s cubic-bezier(0.15, 0.82, 0.2, 1)" : "none",
                        background:
                          "conic-gradient(#64748B 0deg 164deg, #0EA5E9 164deg 262deg, #A855F7 262deg 327deg, #FBBF24 327deg 360deg)",
                      }}
                    >
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="w-16 h-16 rounded-full bg-slate-950 border-2 border-white flex items-center justify-center text-[10px] font-bold text-center leading-tight">
                          SPIN
                          <br />
                          WHEEL
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 w-full">
                    <div className="text-sm text-slate-300">
                      Expensive {alignment === "good" ? "Good" : "Evil"} Vessel Spin! The final legendary (
                      <strong>{alignment === "good" ? "Modulo Yuji" : "Kenjaku"}</strong>) is extra rare inside Legendary.
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {SPIN_DISPLAY_LABELS.map((row) => (
                        <div
                          key={row.rarity}
                          className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between"
                        >
                          <span className="font-bold" style={{ color: RarityColors[row.rarity] }}>
                            {row.label}
                          </span>
                          <span className="font-mono text-slate-300">
                            {row.weight} wt ({row.pct})
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={doSpin}
                      disabled={spinning || save.douglas < spinCost}
                      className="w-full py-3 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-500 font-bold text-sm cursor-pointer"
                    >
                      {spinning ? "Spinning..." : `Spin Wheel — ${formatDouglas(spinCost)}`}
                    </button>

                    {spinResult && (
                      <div
                        className="p-3 rounded-lg bg-slate-950 border-2 flex items-center justify-between gap-3"
                        style={{ borderColor: RarityColors[spinResult.rarity] }}
                      >
                        <div>
                          <div
                            className="text-[10px] font-mono uppercase font-bold"
                            style={{ color: RarityColors[spinResult.rarity] }}
                          >
                            YOU ROLLED {spinResult.rarity}!
                          </div>
                          <div className="font-bold text-base text-white">{spinResult.name}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingEatCharId(spinResult.id)}
                          className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          Eat Now!
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SATCHEL / EAT POWERS */}
              {modal === "satchel" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                    Currently eaten: <strong style={{ color: RarityColors[eatenChar.rarity] }}>{eatenChar.name}</strong>.{" "}
                    <span className="text-amber-300">
                      Warning: eating a new character permanently replaces and loses your current power!
                    </span>
                  </div>
                  {save.satchelCharIds.length === 0 ? (
                    <div className="text-center py-8 text-sm text-slate-400">
                      Your satchel is empty. Buy a character from the Shop, Spin Wheel, or Crater Merchant!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {save.satchelCharIds.map((cId, idx) => {
                        const ch = getCharacterById(cId);
                        return (
                          <div
                            key={`${cId}-${idx}`}
                            className="p-3 rounded-lg bg-slate-950 border flex items-center justify-between gap-3"
                            style={{ borderColor: RarityColors[ch.rarity] }}
                          >
                            <div>
                              <div className="font-bold text-sm text-white">{ch.name}</div>
                              <div
                                className="text-[10px] font-mono uppercase"
                                style={{ color: RarityColors[ch.rarity] }}
                              >
                                {ch.rarity} · ×{ch.powerMult.toFixed(2)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPendingEatCharId(cId)}
                              className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Eat
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* CHARACTER EXCHANGE */}
              {modal === "exchange" && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300">
                    Donate characters at the <strong>Character Exchange Point</strong> to earn <strong>Douglas (Ð)</strong>!
                  </p>
                  <div className="p-3 rounded-lg bg-slate-950 border border-purple-500/60 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-mono text-purple-300 uppercase">Currently Eaten</div>
                      <div className="font-bold text-sm text-white">{eatenChar.name}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => donateCharacter(eatenChar.id, "active")}
                      className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer"
                    >
                      Donate (+{formatDouglas(getExchangePayout(eatenChar))})
                    </button>
                  </div>
                  {save.satchelCharIds.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-400 uppercase">From Satchel</div>
                      {save.satchelCharIds.map((cId, i) => {
                        const ch = getCharacterById(cId);
                        return (
                          <div
                            key={`${cId}-ex-${i}`}
                            className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between"
                          >
                            <span className="font-semibold text-sm">{ch.name}</span>
                            <button
                              type="button"
                              onClick={() => donateCharacter(cId, "satchel")}
                              className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Trade (+{formatDouglas(getExchangePayout(ch))})
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* QUEST GIVER */}
              {modal === "quest" && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300">
                    Defeat NPCs on <strong>{activeIsland.name}</strong> to level up toward{" "}
                    <strong>
                      {activeIsland.bossName} (Lv. {activeIsland.bossLevel})
                    </strong>
                    .
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => takeQuest(5)}
                      className="p-4 rounded-lg bg-slate-950 hover:bg-slate-800 border border-sky-500/70 text-left space-y-1 cursor-pointer"
                    >
                      <div className="font-bold text-sky-300 text-sm">Defeat 5 {activeIsland.npcName}s</div>
                      <div className="text-xs text-slate-400">Quick bounty for fast leveling.</div>
                      <div className="text-xs font-mono text-emerald-300 pt-1">
                        +{formatDouglas(Math.round(activeIsland.npcRewardDouglas * 4.5))} · +
                        {Math.round(activeIsland.npcRewardXp * 4.25)} XP
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => takeQuest(10)}
                      className="p-4 rounded-lg bg-slate-950 hover:bg-slate-800 border border-amber-500/80 text-left space-y-1 cursor-pointer"
                    >
                      <div className="font-bold text-amber-300 text-sm">Defeat 10 {activeIsland.npcName}s</div>
                      <div className="text-xs text-slate-400">Bonus payout! Best for spinning &amp; crater gear.</div>
                      <div className="text-xs font-mono text-emerald-300 pt-1">
                        +{formatDouglas(Math.round(activeIsland.npcRewardDouglas * 9 * 2.35))} · +
                        {Math.round(activeIsland.npcRewardXp * 8.5 * 2.35)} XP
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* CRATER SECRET MERCHANT */}
              {modal === "crater" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/60 text-xs text-amber-200">
                    Welcome to the secret <strong>Crater Chamber</strong> inside {activeIsland.name}&apos;s mountain!
                    Trade Douglas for rare <strong>Good characters</strong>, <strong>Weapons</strong>, and{" "}
                    <strong>3D Accessories</strong>.
                  </div>
                  <div className="flex gap-2">
                    {(["weapons", "accessories", "chars"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setCraterTab(tab)}
                        className={`px-3 py-1.5 rounded text-xs font-bold capitalize cursor-pointer ${
                          craterTab === tab ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {tab === "chars" ? "Good Characters" : tab}
                      </button>
                    ))}
                  </div>

                  {craterTab === "weapons" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {WEAPONS.map((w) => {
                        const owned = save.ownedWeaponIds.includes(w.id);
                        const equipped = save.equippedWeaponId === w.id;
                        return (
                          <div
                            key={w.id}
                            className="p-3 rounded-lg bg-slate-950 border flex items-center justify-between gap-2"
                            style={{ borderColor: RarityColors[w.rarity] }}
                          >
                            <div>
                              <div className="font-bold text-sm text-white">{w.name}</div>
                              <div className="text-[11px] font-mono text-amber-300">+{w.damageBonus} DMG</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => buyWeapon(w.id)}
                              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                                equipped
                                  ? "bg-emerald-600 text-white"
                                  : owned
                                  ? "bg-sky-500 text-slate-950"
                                  : "bg-amber-400 text-slate-950"
                              }`}
                            >
                              {equipped ? "Equipped" : owned ? "Equip" : formatDouglas(w.price)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {craterTab === "accessories" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ACCESSORIES.map((a) => {
                        const owned = save.ownedAccessoryIds.includes(a.id);
                        const equipped = save.equippedAccessoryId === a.id;
                        return (
                          <div
                            key={a.id}
                            className="p-3 rounded-lg bg-slate-950 border flex items-center justify-between gap-2"
                            style={{ borderColor: RarityColors[a.rarity] }}
                          >
                            <div>
                              <div className="font-bold text-sm text-white">{a.name}</div>
                              <div className="text-[11px] font-mono text-sky-300">
                                +{a.hpBonus} HP · +{a.speedBonus} SPD
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => buyAccessory(a.id)}
                              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                                equipped
                                  ? "bg-emerald-600 text-white"
                                  : owned
                                  ? "bg-sky-500 text-slate-950"
                                  : "bg-amber-400 text-slate-950"
                              }`}
                            >
                              {equipped ? "Equipped" : owned ? "Equip" : formatDouglas(a.price)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {craterTab === "chars" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {getShopCharacters("good")
                        .filter((c) => c.price > 0)
                        .slice(0, 10)
                        .map((ch) => (
                          <div
                            key={ch.id}
                            className="p-3 rounded-lg bg-slate-950 border flex items-center justify-between gap-2"
                            style={{ borderColor: RarityColors[ch.rarity] }}
                          >
                            <div>
                              <div className="font-bold text-sm text-white">{ch.name}</div>
                              <div className="text-[10px] font-mono uppercase" style={{ color: RarityColors[ch.rarity] }}>
                                {ch.rarity}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => buyCharacter(ch)}
                              className="px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                            >
                              {formatDouglas(ch.price)}
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* WORLD MAP / 10 ISLANDS */}
              {modal === "map" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ISLANDS.map((isl) => {
                    const unlocked = save.freeRoamUnlocked || isl.id <= save.unlockedIslandId;
                    const defeated = save.defeatedBossIds.includes(isl.id);
                    const isHere = snap.islandId === isl.id;
                    return (
                      <div
                        key={isl.id}
                        className={`p-3 rounded-lg border flex flex-col justify-between gap-2 ${
                          isHere
                            ? "bg-sky-950/50 border-sky-400"
                            : unlocked
                            ? "bg-slate-950 border-slate-700"
                            : "bg-slate-950/50 border-slate-800 opacity-75"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-white">
                              {isl.id}. {isl.name}
                            </span>
                            <span className="text-[10px] font-mono text-amber-300">
                              Lv.{isl.minLevel}–{isl.bossLevel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">{isl.subtitle}</div>
                          <div className="text-[11px] text-red-300 mt-1">
                            Boss: {isl.bossName} {defeated ? "✓ Defeated" : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            engineRef.current?.teleportToIsland(isl.id);
                            setModal("none");
                          }}
                          className={`w-full py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                            unlocked
                              ? "bg-sky-500 hover:bg-sky-400 text-slate-950"
                              : "bg-slate-800 text-slate-500 cursor-not-allowed"
                          }`}
                        >
                          {unlocked ? (
                            <>
                              <ArrowUpRight className="w-3.5 h-3.5" /> {isHere ? "Respawn Here" : "Sail / Travel"}
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> Beat Island {isl.id - 1} Boss
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MULTIPLAYER CO-OP */}
              {modal === "multiplayer" && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="Room code"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={joinRoom}
                      className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Join / Sync Room
                    </button>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copiedInvite ? "Copied!" : "Invite Link"}
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                    <span>
                      Mode:{" "}
                      <strong className={save.pvpEnabled ? "text-red-400" : "text-emerald-400"}>
                        {save.pvpEnabled ? "PvP Enabled (optional duels)" : "Co-op Exploration (safe)"}
                      </strong>
                    </span>
                    <span className="font-mono text-slate-300">Players online: {remotePlayers.length + 1}</span>
                  </div>

                  <div className="space-y-1.5 max-h-36 overflow-y-auto bg-slate-950 border border-slate-800 rounded-lg p-3">
                    {chatLog.length === 0 ? (
                      <div className="text-xs text-slate-500">Share the invite link to sail &amp; fight bosses together!</div>
                    ) : (
                      chatLog.map((c, i) => (
                        <div key={i} className="text-xs">
                          <span
                            className={`font-bold ${c.alignment === "evil" ? "text-purple-400" : "text-sky-400"}`}
                          >
                            {c.fromName}:
                          </span>{" "}
                          <span className="text-slate-200">{c.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={sendChat} className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message to room..."
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

              {/* VICTORY / FREE ROAM UNLOCK */}
              {modal === "victory" && (
                <div className="text-center space-y-4 py-4">
                  <Crown className="w-14 h-14 text-amber-400 mx-auto" />
                  <h2 className="text-2xl font-bold text-white">You Conquered Domain Seas!</h2>
                  <p className="text-sm text-slate-300 max-w-md mx-auto">
                    You defeated <strong>Ryomen Sukuna (Heian Form)</strong> on Malevolent Peak! Earned{" "}
                    <strong className="text-emerald-300">+250,000 Ð</strong> and unlocked{" "}
                    <strong>Free Roam Mode</strong> across all 10 islands.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModal("none")}
                    className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    Enter Free Roam!
                  </button>
                </div>
              )}

              {/* MENU */}
              {modal === "menu" && (
                <div className="space-y-3 text-sm">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1 text-xs text-slate-300">
                    <div>Weapon: <strong className="text-amber-300">{equippedWeapon?.name || "None"}</strong></div>
                    <div>Accessory: <strong className="text-sky-300">{equippedAccessory?.name || "None"}</strong></div>
                    <div>Bosses defeated: <strong>{save.defeatedBossIds.length} / 10</strong></div>
                    <div>Total Spins: <strong>{save.totalSpins}</strong></div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModal("exchange")}
                      className="py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer"
                    >
                      Open Character Exchange
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStarted(false);
                        setModal("none");
                      }}
                      className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Switch Faction / Title Screen
                    </button>
                    {onOpenLegacyGojo && (
                      <button
                        type="button"
                        onClick={onOpenLegacyGojo}
                        className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold text-xs cursor-pointer"
                      >
                        Gojo vs Sukuna Arena
                      </button>
                    )}
                    {onOpenCogCraft && (
                      <button
                        type="button"
                        onClick={onOpenCogCraft}
                        className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-xs cursor-pointer"
                      >
                        CogCraft Bot Studio
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EAT CONFIRMATION OVERLAY */}
      {pendingEatCharId && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500 rounded-xl p-5 max-w-sm w-full space-y-4 text-center shadow-2xl">
            <Utensils className="w-10 h-10 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">
                Eat {getCharacterById(pendingEatCharId).name}?
              </h3>
              <p className="text-xs text-slate-300">
                You will gain its powers and 4 techniques, but you will{" "}
                <strong className="text-red-400">lose {eatenChar.name}</strong>!
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingEatCharId(null)}
                className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirmEatCharacter(pendingEatCharId)}
                className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Eat &amp; Replace!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
