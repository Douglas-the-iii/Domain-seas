# Domain Seas

A 3D browser-based action RPG inspired by *Blox Fruits* and jujutsu battles, built with **React**, **TypeScript**, **Three.js**, **Express**, and **WebSockets**. Choose **Good** or **Evil**, complete **5/10 NPC quests**, earn **Douglas (Ð)**, spin and eat characters, climb crater mountains to reach secret merchants, sail across **10 islands**, defeat final boss **Ryomen Sukuna (Heian Form)** to unlock **Free Roam**, and explore together in **online co-op multiplayer** (with optional PvP).

Also includes the standalone **Gojo vs Sukuna Arena** mode.

---

## Key Features

- **Good & Evil Alignment Select**: Start as a **Good Sorcerer** (`Yuji Itadori`) or an **Evil Curse User** (`Iori Hazenoki`), each with its own shop roster and spin pool.
- **Playable Character Rosters** *(ordered cheapest → most expensive)*:
  - **Good (20 characters)**: Yuji Itadori, Takuma Ino, Mai Zenin, Momo Nishimiya, Toge Inumaki, Panda, Nobara Kugisaki, Kento Nanami, Aoi Todo, Masamichi Yaga, Fumihiko Takaba, Mechamaru, Utahime Iori, Hiromi Higuruma, Megumi Fushiguro, Kinji Hakari, Maki Zenin, Toji Fushiguro, Modulo Yuji, and rarest Legendary **Satoru Gojo** (`500,000 Ð`).
  - **Evil (9 playable characters)**: Iori Hazenoki, Reggie Star, Dagon, Hanami, Toji Fushiguro, Jogo, Mahito, Hajime Kashimo, and Kenjaku.
  - **Unplayable Final Boss**: **Ryomen Sukuna** / **Heian Era Sukuna** cannot be bought, spun, or played — defeat him on Island 10 to unlock Free Roam.
- **Spin Wheel & Eat System**:
  - Spin costs **1,500 Ð** on both Good and Evil pools.
  - Tier weights: **50 Common (45.5%) · 30 Rare (27.3%) · 20 Mythic (18.2%) · 10 Legendary (9.1%)**.
  - **Satoru Gojo** is the rarest character in the game (ultra-rare inside Legendary).
  - Obtained characters go into your **Satchel** — **eat** a character to gain its 4 techniques and 3D appearance (eating a new character replaces and loses your current one).
- **Character Exchange Point**: Donate your active or satchel characters on any island to trade them for **Douglas (Ð)**.
- **10 Level-Gated Islands**:
  1. Tokyo Dock (Lv. 1–10) — *Finger Bearer*
  2. Yasohachi Bridge (Lv. 10–20) — *Eso & Kechizu*
  3. Kyoto Courtyard (Lv. 20–30) — *Hanami*
  4. Cursed High School (Lv. 30–40) — *Mahito (Echo)*
  5. Shibuya Crossing (Lv. 40–50) — *Dagon*
  6. Dagon's Atoll (Lv. 50–60) — *Jogo*
  7. Sendai Colony (Lv. 60–70) — *Ryu Ishigori*
  8. Star Tomb (Lv. 70–80) — *Kenjaku*
  9. Shinjuku Ruins (Lv. 80–90) — *Mahoraga*
  10. Malevolent Peak (Lv. 90–100) — *Ryomen Sukuna (Heian Form)*
- **Mountain Craters & Secret Merchants**: Every island features a climbable mountain with a hollowed glowing crater pit at the summit. Jump inside to meet the **Crater Merchant** who trades Douglas for **Weapons**, **3D Accessories** (visible on your character), and rare **Good characters**.
- **Neutral NPCs & Quest Giver**: Island NPCs and bosses stay peaceful and patrol calmly until you attack them first (their aura turns red when provoked, and they de-aggro if you move away). Talk to the straw-hat **Quest Giver NPC** near each harbor to accept **5 NPC** or **10 NPC** bounty quests.
- **Ocean Travel**: Spawn your 3D sailboat at any dock (`B`) to sail between islands, or fast-travel to unlocked islands from the world map.
- **Online Co-op Multiplayer + Optional PvP**:
  - Real-time WebSocket rooms (`/ws/domain-seas`) sync player positions, islands, eaten characters, weapons, accessories, sailboats, boss damage, and chat.
  - Safe co-op by default — PvP damage only applies when **both** players enable PvP.
  - Shareable room invite links (`?dsroom=CODE`).
- **3D WebGL Engine (`src/domainSeas/engine.ts`)**:
  - Procedural PBR textures (terrain grain & bump maps, wood planks, stone masonry).
  - Atmospheric gradient sky dome shader with sun glow and drifting clouds.
  - Custom GLSL ocean shader with analytical wave normals, Fresnel sky reflections, specular glints, and foam crests.
  - Contact shadows, floating island biome particles, stone lanterns, and Domain Expansion domes.
  - Zero-allocation scratch math and software-WebGL fallback guard.

---

## Controls

### Domain Seas
| Key | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Move / Sail boat |
| Mouse Drag | Orbit camera |
| Mouse Wheel | Zoom camera |
| `Space` (×2) | Jump / Double Jump (climb mountains) |
| `1` `2` `3` `4` | Cast eaten character's 4 techniques |
| Left Click / `F` | Melee strike |
| `E` | Weapon heavy strike |
| `Q` / `Shift` | Dash |
| `G` | Talk to nearby NPC / Open Shop, Exchange, or Crater Merchant |
| `B` | Board / Dock sailboat |
| `-` | Toggle 1st-person / 3rd-person camera |

### Gojo vs Sukuna Arena
- `1`–`6`: Techniques · `7`–`0`: Emotes · `-`: 1st/3rd Person · `=`: Skip to Boss / Rematch · Playable **Gojo** or **Sukuna** + online 1v1 PvP room (`/ws/battle`).

---

## Local Development

```bash
npm install
npm run dev
```

The Express + Vite + WebSocket server runs on `http://localhost:3000`.

### Build & Type-Check
```bash
npm run lint
npm run build
npm start
```

---

## Project Structure

```
server.ts                     # Express + WebSocket servers (/ws/domain-seas & /ws/battle)
src/
  App.tsx                     # Mode switcher (Domain Seas / Gojo vs Sukuna Arena)
  domainSeas/
    DomainSeasGame.tsx        # Game UI, HUD, faction select, shop, spin wheel, modals
    engine.ts                 # Three.js engine, physics, combat, neutral/provoked NPC AI
    worldBuilder.ts           # Sky dome, clouds, GLSL ocean, 10 crater islands, PBR textures, rigs
    data.ts                   # Good/Evil rosters, spin weights, 10 islands, weapons, accessories
    multiplayer.ts            # WebSocket co-op client
    audio.ts                  # Procedural Web Audio synthesizer
    types.ts                  # Shared TypeScript interfaces
  roblox/
    GojoChaseScene.tsx        # Gojo vs Sukuna 3D chase & boss duel arena
    characters.ts             # Character & domain dome builders
    city.ts                   # Scrolling city & shrine landmarks
    textures.ts               # Procedural canvas textures
    multiplayer.ts            # WebSocket 1v1 arena client
    audio.ts                  # Procedural arena sound effects
```

---

## Persistence

Player progress (alignment, level, XP, **Douglas**, eaten character, satchel, weapons, accessories, unlocked islands, and defeated bosses) saves automatically in browser `localStorage`. Multiplayer rooms run live in memory on the Express WebSocket server.
