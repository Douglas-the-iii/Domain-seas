import { useState } from "react";
import { DomainSeasGame } from "./domainSeas/DomainSeasGame";
import { GojoChaseScene } from "./roblox/GojoChaseScene";

export default function App() {
  const [appMode, setAppMode] = useState<"domain-seas" | "roblox">("domain-seas");

  if (appMode === "roblox") {
    return <GojoChaseScene onBackToDomainSeas={() => setAppMode("domain-seas")} />;
  }

  return <DomainSeasGame onOpenLegacyGojo={() => setAppMode("roblox")} />;
}
