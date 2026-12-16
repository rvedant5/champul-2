import { useEffect, useState } from "react";
import type { PublicState } from "../../shared/room/protocol";
import { autoSelectBankIndex } from "./play";
import { pickBankIndex } from "./select";

/** Bank selection for the playing turn; clears on turn/bank changes, auto-picks single usable value. */
export function usePlaySelection(state: PublicState | null) {
  const [bankIndex, setBankIndex] = useState<number | null>(null);
  const turn = state?.turn ?? null;
  const phase = state?.phase ?? "lobby";
  const bankKey = state?.players[turn ?? 0]?.rollBank.map((e) => e.value).join(",") ?? "";
  const legal = state?.legal ?? null;
  const bankValues = (turn !== null ? state?.players[turn]?.rollBank.map((e) => e.value) : []) ?? [];

  useEffect(() => { setBankIndex(null); }, [turn, phase, bankKey]);

  useEffect(() => {
    if (!state || phase !== "playing") return;
    setBankIndex((cur) => autoSelectBankIndex(legal, bankValues, cur));
  }, [state, phase, legal, bankKey]); // bankKey captures value changes

  const pick = (index: number) => {
    setBankIndex((cur) => pickBankIndex(cur, index, legal));
  };

  return { bankIndex, setBankIndex, pick };
}
