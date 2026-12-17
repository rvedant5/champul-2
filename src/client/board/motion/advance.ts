import type { MotionJob } from "./plan";
import { clear, enqueue, finish, type QueueState } from "./queue";

export type MotionAction =
  | { type: "plan"; jobs: MotionJob[]; prevToken?: (id: string) => { zone: string; pos: number; unitId: string | null } | null }
  | { type: "done"; key: string }
  | { type: "reset" };

/** Pure queue step used by tests/hooks. */
export function advance(queue: QueueState, action: MotionAction): QueueState {
  if (action.type === "reset") return clear();
  if (action.type === "done") return finish(queue, action.key).queue;
  let q = queue;
  for (const job of action.jobs) q = enqueue(q, job, action.prevToken);
  return q;
}
