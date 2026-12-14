import {apply, invert, type ViewerLayer, type ViewerLevel} from './model';

/** What the camera shows: world centre, screen points per world unit, the canvas in points. */
export type View = {cx: number; cy: number; zoom: number; width: number; height: number};

/** Where the steppers stand, in lens positions. */
export type Position = {z: number; t: number};

/** One tile: a region of one level, and where it sits in level-0 voxels. */
export type TileSpec = {
  key: string;
  layer: ViewerLayer;
  level: ViewerLevel;
  /** Dataset indices of the level, an index or a [start, stop) range per axis. */
  selection: (number | [number, number])[];
  /** Level voxels, [x0, x1) × [y0, y1). */
  region: {x0: number; x1: number; y0: number; y1: number};
};

/** Target tile edge in level voxels; a whole number of chunks. */
const TILE = 256;
/** Pick levels for one voxel per screen point, not per pixel: a phone's budget. */
const LOD_BIAS = 1;

/** The dataset index a stepper position lands on. */
export const stepIndex = (stepped: ViewerLayer['z'], position: number) =>
  stepped ? stepped.start + Math.min(Math.max(0, position), stepped.count - 1) * stepped.step : 0;

const tileEdge = (chunk: number) => Math.max(1, Math.ceil(TILE / Math.max(1, chunk))) * Math.max(1, chunk);

/** The level whose voxels are closest to (not finer than needed for) one screen point. */
export const chooseLevel = (layer: ViewerLayer, zoom: number): ViewerLevel => {
  const [a, b, , d, e] = layer.toWorld;
  const voxel = Math.sqrt(Math.abs(a * e - b * d)) || 1;
  const perPoint = LOD_BIAS / Math.max(1e-9, zoom * voxel);
  let best = layer.levels[0];
  for (const level of layer.levels) {
    if (Math.max(level.fx, level.fy) <= Math.max(1, perPoint) && level.level > best.level) best = level;
  }
  return best;
};

const visibleWindow = (layer: ViewerLayer, view: View) => {
  const inverse = invert(layer.toWorld);
  if (!inverse) return null;
  const hw = view.width / 2 / view.zoom;
  const hh = view.height / 2 / view.zoom;
  const corners = [
    apply(inverse, view.cx - hw, view.cy - hh),
    apply(inverse, view.cx + hw, view.cy - hh),
    apply(inverse, view.cx - hw, view.cy + hh),
    apply(inverse, view.cx + hw, view.cy + hh),
  ];
  const w = layer.window;
  const x0 = Math.max(w.x0, Math.min(...corners.map(p => p[0])));
  const x1 = Math.min(w.x1, Math.max(...corners.map(p => p[0])));
  const y0 = Math.max(w.y0, Math.min(...corners.map(p => p[1])));
  const y1 = Math.min(w.y1, Math.max(...corners.map(p => p[1])));
  return x1 > x0 && y1 > y0 ? {x0, x1, y0, y1} : null;
};

/** Tile (tx, ty) of `level`, clipped to the lens window. */
export const tileAt = (layer: ViewerLayer, level: ViewerLevel, position: Position, tx: number, ty: number): TileSpec => {
  const ex = tileEdge(level.chunks[layer.x]);
  const ey = tileEdge(level.chunks[layer.y]);
  const w = layer.window;
  const region = {
    x0: Math.max(tx * ex, Math.floor(w.x0 / level.fx)),
    x1: Math.min((tx + 1) * ex, Math.ceil(w.x1 / level.fx), level.shape[layer.x]),
    y0: Math.max(ty * ey, Math.floor(w.y0 / level.fy)),
    y1: Math.min((ty + 1) * ey, Math.ceil(w.y1 / level.fy), level.shape[layer.y]),
  };
  const z = layer.z ? Math.min(level.shape[layer.z.axis] - 1, Math.floor(stepIndex(layer.z, position.z) / level.fz)) : 0;
  const t = layer.t ? stepIndex(layer.t, position.t) : 0;
  const selection = level.shape.map((_, axis): number | [number, number] => {
    if (axis === layer.x) return [region.x0, region.x1];
    if (axis === layer.y) return [region.y0, region.y1];
    if (layer.z && axis === layer.z.axis) return z;
    if (layer.t && axis === layer.t.axis) return t;
    // An RGB layer reads its three primaries in one go.
    if (layer.paint.kind === 'rgb' && axis === layer.paint.channel) {
      const {indices} = layer.paint;
      return [Math.min(...indices), Math.max(...indices) + 1];
    }
    return layer.pins.get(axis) ?? 0;
  });
  return {key: `${layer.id}|${level.level}|${z}|${t}|${tx}|${ty}`, layer, level, selection, region};
};

/** The tiles of `layer` on screen, nearest the centre first. */
export const visibleTiles = (layer: ViewerLayer, view: View, position: Position): TileSpec[] => {
  const window = visibleWindow(layer, view);
  if (!window) return [];
  const level = chooseLevel(layer, view.zoom);
  const ex = tileEdge(level.chunks[layer.x]);
  const ey = tileEdge(level.chunks[layer.y]);
  const tx0 = Math.floor(window.x0 / level.fx / ex);
  const tx1 = Math.ceil(window.x1 / level.fx / ex);
  const ty0 = Math.floor(window.y0 / level.fy / ey);
  const ty1 = Math.ceil(window.y1 / level.fy / ey);
  const cx = (tx0 + tx1) / 2;
  const cy = (ty0 + ty1) / 2;
  const tiles: TileSpec[] = [];
  for (let ty = ty0; ty < ty1; ty++) {
    for (let tx = tx0; tx < tx1; tx++) {
      const tile = tileAt(layer, level, position, tx, ty);
      if (tile.region.x1 > tile.region.x0 && tile.region.y1 > tile.region.y0) tiles.push(tile);
    }
  }
  return tiles.sort((p, q) => {
    const dp = Math.abs(p.region.x0 / ex - cx) + Math.abs(p.region.y0 / ey - cy);
    const dq = Math.abs(q.region.x0 / ex - cx) + Math.abs(q.region.y0 / ey - cy);
    return dp - dq;
  });
};

/** The coarser tiles that could stand in for `tile` while it loads, finest first. */
export const fallbacks = (tile: TileSpec, position: Position): TileSpec[] => {
  const {layer, level, region} = tile;
  const mx = ((region.x0 + region.x1) / 2) * level.fx;
  const my = ((region.y0 + region.y1) / 2) * level.fy;
  return layer.levels
    .filter(coarse => coarse.level > level.level)
    .map(coarse =>
      tileAt(
        layer,
        coarse,
        position,
        Math.floor(mx / coarse.fx / tileEdge(coarse.chunks[layer.x])),
        Math.floor(my / coarse.fy / tileEdge(coarse.chunks[layer.y])),
      ),
    );
};

/** The world box every layer's window spans, to fit the camera. */
export const sceneBounds = (layers: ViewerLayer[]) => {
  const points = layers.flatMap(layer => {
    const w = layer.window;
    return [
      apply(layer.toWorld, w.x0, w.y0),
      apply(layer.toWorld, w.x1, w.y0),
      apply(layer.toWorld, w.x0, w.y1),
      apply(layer.toWorld, w.x1, w.y1),
    ];
  });
  if (!points.length) return null;
  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);
  return {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys)};
};
