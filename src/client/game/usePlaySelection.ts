import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClientMessage, PublicState, Viewer } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import { boardUnits } from "../board/units";
import { pickBankIndex } from "./select";
import {
  autoSelectBankIndex,
  captureMessage,
  destinationInfo,
  playSelectionStart,
  reduceCellTap,
  selectableCells,
  type CaptureAsk,
  type CellSelection,
  type DestinationInfo,
} from "./play";

export interface PlaySelection {
  bankIndex: number | null;
  sel: CellSelection;
  ask: CaptureAsk | null;
  hint: string | null;
  canAct: boolean;
  selectable: Coord[];
  selected: string[] | null;
  destinations: DestinationInfo[];
  pick: (index: number) => void;
  onCellTap: (cell: Coord) => void;
  chooseCapture: (seat: Seat) => void;
  cancelAsk: () => void;
}

/** Bank + board selection for the acting player; every legal choice comes from `state.legal`. */
export function usePlaySelection(
  state: PublicState | null,
  you: Viewer | null,
  onSend: (message: ClientMessage) => void,
): PlaySelection {
  const [bankIndex, setBankIndex] = useState<number | null>(null);
  const [sel, setSel] = useState<CellSelection>(() => playSelectionStart(null));
  const [ask, setAsk] = useState<CaptureAsk | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const turn = state?.turn ?? null;
  const phase = state?.phase ?? "lobby";
  const bankKey = state?.players[turn ?? 0]?.rollBank.map((entry) => entry.value).join(",") ?? "";
  const legal = state?.legal ?? null;
  const bankValues = (turn !== null ? state?.players[turn]?.rollBank.map((entry) => entry.value) : []) ?? [];
  const canAct =
    phase === "playing" &&
    you?.role === "player" &&
    you.seat !== null &&
    turn === you.seat &&
    legal !== null &&
    !legal.mustMergeOrDecline;

  useEffect(() => {
    setBankIndex(null);
    setSel(playSelectionStart(null));
    setAsk(null);
    setHint(null);
  }, [turn, phase, bankKey]);

  useEffect(() => {
    if (!state || phase !== "playing") return;
    setBankIndex((current) => autoSelectBankIndex(legal, bankValues, current));
  }, [state, phase, legal, bankKey]); // bankKey captures value changes

  useEffect(() => {
    setSel((current) => (current.bankIndex === bankIndex ? current : playSelectionStart(bankIndex)));
    setAsk(null);
    setHint(null);
  }, [bankIndex]);

  const units = useMemo(() => (state === null ? [] : boardUnits(state)), [state]);
  const selectable = useMemo(
    () => (state !== null && canAct ? selectableCells(state, bankIndex) : []),
    [state, canAct, bankIndex],
  );
  const destinations = useMemo(
    () => (state !== null && canAct ? destinationInfo(state, bankIndex, sel.unit) : []),
    [state, canAct, bankIndex, sel.unit],
  );

  const pick = useCallback((index: number) => {
    setBankIndex((current) => pickBankIndex(current, index, legal));
    setHint(null);
  }, [legal]);

  const onCellTap = useCallback((cell: Coord) => {
    if (state === null || you === null) return;
    const result = reduceCellTap(sel, cell, state, you, units);
    setSel(result.sel);
    setHint(result.hint);
    setAsk(result.ask);
    if (result.send !== null) onSend(result.send);
  }, [state, you, sel, units, onSend]);

  const chooseCapture = useCallback((seat: Seat) => {
    if (ask !== null) onSend(captureMessage(ask, seat));
    setAsk(null);
  }, [ask, onSend]);

  const cancelAsk = useCallback(() => setAsk(null), []);

  return {
    bankIndex,
    sel,
    ask,
    hint,
    canAct,
    selectable,
    selected: sel.unit,
    destinations,
    pick,
    onCellTap,
    chooseCapture,
    cancelAsk,
  };
}
