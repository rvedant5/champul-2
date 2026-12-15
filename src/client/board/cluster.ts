export interface ClusterPoint {
  x: number;
  y: number;
  scale: number;
}

const MAX_UNITS = 16;

function gridFor(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count <= 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  return { cols: 4, rows: 4 };
}

function scaleFor(count: number): number {
  if (count <= 1) return 1;
  if (count <= 2) return 0.8;
  if (count <= 4) return 0.65;
  if (count <= 9) return 0.5;
  return 0.4;
}

/** Cell-percent centre positions for stacked units; deterministic and collision-free. */
export function clusterLayout(count: number): ClusterPoint[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  const total = Math.min(Math.floor(count), MAX_UNITS);
  const { cols, rows } = gridFor(total);
  const scale = scaleFor(total);
  const points: ClusterPoint[] = [];

  for (let index = 0; index < total; index += 1) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    points.push({
      x: cols === 1 ? 50 : 20 + (col / (cols - 1)) * 60,
      y: rows === 1 ? 50 : 20 + (row / (rows - 1)) * 60,
      scale,
    });
  }

  return points;
}
