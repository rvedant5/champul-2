import { GOAL, HOME_OUTER_INDEX, INNER_ENTRY_INDEX, distanceToGoal, innerCoord, outerCoord } from "../board";
import type { Coord, Seat } from "../types";

export interface Destination {
  zone: "outer" | "inner" | "goal";
  pos: number;
  /** True when the unit circled the inner ring past the goal (last-unit overshoot). */
  loop: boolean;
}

export interface MoveInput {
  seat: Seat;
  zone: "home" | "outer" | "inner";
  pos: number;
  steps: number;
  gateUnlocked: boolean;
  /** Passed in by the caller: the moving unit is the player's last unit on the board. */
  isLastUnit: boolean;
}

interface RingNode {
  zone: "outer" | "inner";
  pos: number;
}

const wrap16 = (index: number): number => ((index % 16) + 16) % 16;
const wrap8 = (index: number): number => ((index % 8) + 8) % 8;

/** Step count of a roll: doubles use half the roll and only even rolls are legal. */
export function stepsFor(roll: number, isDouble: boolean): number | null {
  if (!isDouble) return roll;
  if (roll % 2 !== 0) return null;

  return roll / 2;
}

const moveInner = (
  seat: Seat,
  startPos: number,
  steps: number,
  isLastUnit: boolean,
): Destination | null => {
  const remaining = distanceToGoal(seat, startPos);

  if (steps < remaining) return { zone: "inner", pos: wrap8(startPos + steps), loop: false };
  if (steps === remaining) return { zone: "goal", pos: 0, loop: false };

  const overshoot = steps - remaining;
  if (overshoot % 8 === 0) return { zone: "goal", pos: 0, loop: false };
  if (isLastUnit) return { zone: "inner", pos: wrap8(startPos + steps), loop: true };

  return null;
};

const startNode = (input: MoveInput): RingNode => {
  if (input.zone === "inner") return { zone: "inner", pos: wrap8(input.pos) };
  if (input.zone === "home") return { zone: "outer", pos: HOME_OUTER_INDEX[input.seat] };

  return { zone: "outer", pos: wrap16(input.pos) };
};

/**
 * Where a unit lands after `steps` steps. `null` means the move is illegal.
 * Home counts as the seat's home square on the outer ring.
 */
export function computeDestination(input: MoveInput): Destination | null {
  if (!Number.isInteger(input.steps) || input.steps < 1) return null;

  if (input.zone === "home") {
    return { zone: "outer", pos: wrap16(HOME_OUTER_INDEX[input.seat] + input.steps), loop: false };
  }

  const node = startNode(input);
  if (node.zone === "inner") return moveInner(input.seat, node.pos, input.steps, input.isLastUnit);

  const relative = wrap16(node.pos - HOME_OUTER_INDEX[input.seat]);
  const afterGateway = relative + input.steps;

  if (input.gateUnlocked && afterGateway >= 16) {
    return moveInner(input.seat, INNER_ENTRY_INDEX[input.seat], afterGateway - 16, input.isLastUnit);
  }

  return { zone: "outer", pos: wrap16(node.pos + input.steps), loop: false };
}

const coordOf = (node: RingNode): Coord => (node.zone === "outer" ? outerCoord(node.pos) : innerCoord(node.pos));

const ringStep = (seat: Seat, node: RingNode, gateUnlocked: boolean): RingNode => {
  if (node.zone === "inner") return { zone: "inner", pos: wrap8(node.pos + 1) };

  const relative = wrap16(node.pos - HOME_OUTER_INDEX[seat]);
  if (gateUnlocked && relative === 15) return { zone: "inner", pos: INNER_ENTRY_INDEX[seat] };

  return { zone: "outer", pos: wrap16(node.pos + 1) };
};

/**
 * Every square of the move, start and destination included. Looped and
 * gateway squares are part of the list; the goal is only entered on the last step.
 */
export function buildPath(input: MoveInput): Coord[] {
  const destination = computeDestination(input);
  if (destination === null) return [];

  let node = startNode(input);
  const path: Coord[] = [coordOf(node)];

  // A move from home can never reach the gateway with a legal roll, so it
  // always travels the outer ring; the gate only matters once on the ring.
  const gateUnlocked = input.zone === "home" ? false : input.gateUnlocked;
  const ringSteps = destination.zone === "goal" ? input.steps - 1 : input.steps;
  for (let step = 0; step < ringSteps; step += 1) {
    node = ringStep(input.seat, node, gateUnlocked);
    path.push(coordOf(node));
  }

  if (destination.zone === "goal") path.push(GOAL);

  return path;
}
