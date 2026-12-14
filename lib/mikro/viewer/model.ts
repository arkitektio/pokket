import {AxisType, Blending, type ColorMap, type ViewerLayerFragment, type ViewerSceneFragment} from '@/lib/mikro/api/graphql';

/**
 * A scene's intensity layers, reduced to what a 2D plane needs. The frame is
 * the dataset's level-0 grid (a lens' slices only clip it), placed by the
 * x/y part of the server's `asAffine`, as orkestrator's `composeLayerAffine`.
 */

/** wx = a·x + b·y + c, wy = d·x + e·y + f, from level-0 voxels. */
export type Affine2 = [number, number, number, number, number, number];

export type ViewerLevel = {
  level: number;
  storeKey: string;
  shape: number[];
  chunks: number[];
  /** Level-0 voxels per voxel of this level, along y and x. */
  fy: number;
  fx: number;
  fz: number;
};

/** A lens axis the viewer steps through: dataset index = start + position·step. */
export type Stepped = {axis: number; start: number; step: number; count: number};

export type ViewerLayer = {
  id: string;
  name: string;
  order: number;
  opacity: number;
  blending: Blending;
  /** Dataset axis indices. */
  x: number;
  y: number;
  z: Stepped | null;
  t: Stepped | null;
  /** Every other axis, pinned where the lens pins it. */
  pins: Map<number, number>;
  /** The lens window, in level-0 voxels: [x0, x1) × [y0, y1). */
  window: {x0: number; x1: number; y0: number; y1: number};
  levels: ViewerLevel[];
  toWorld: Affine2;
  transfer: {lo: number | null; hi: number | null; gamma: number | null; colormap: ColorMap; color: number[] | null};
};

export type SceneModel = {layers: ViewerLayer[]; skipped: {name: string; why: string}[]};

type Intensity = Extract<ViewerLayerFragment, {__typename: 'IntensityLayer'}>;

const spatialNames = (axes: readonly {name: string; type: AxisType}[] | undefined, names: readonly string[]): string[] => {
  const typed = names.filter(name => axes?.find(axis => axis.name === name)?.type === AxisType.Space);
  return typed.length >= 2 ? typed : names.slice(-2);
};

/** The x/y rows and columns of an M × (N+1) placement; an axis it does not name passes through. */
const reduceAffine = (
  placement: NonNullable<Intensity['asAffine']>,
  input: {x: string; y: string},
  output: {x: string; y: string},
): Affine2 => {
  const {matrix, inputAxes, outputAxes} = placement;
  const ix = inputAxes.indexOf(input.x);
  const iy = inputAxes.indexOf(input.y);
  const row = (name: string, identity: [number, number]): [number, number, number] => {
    const r = matrix[outputAxes.indexOf(name)];
    if (!r) return [...identity, 0];
    return [ix >= 0 ? r[ix] : 0, iy >= 0 ? r[iy] : 0, r[r.length - 1]];
  };
  return [...row(output.x, [1, 0]), ...row(output.y, [0, 1])] as Affine2;
};

const pathStart = (layer: Intensity): string | undefined => {
  const first = layer.pathToWorld?.[0];
  if (!first) return undefined;
  return first.inverted ? first.transformation.output.id : first.transformation.input.id;
};

const normalize = (layer: Intensity, scene: ViewerSceneFragment): ViewerLayer | string => {
  if (!layer.asAffine) return layer.pathToWorld ? 'its placement does not condense' : 'it is not placed in this space';
  const {lens} = layer;
  const {dataset} = lens;
  const names = dataset.axisNames;
  const typeOf = (name: string) => lens.coordinateSystem.axes.find(axis => axis.name === name)?.type;

  const spatial = spatialNames(lens.coordinateSystem.axes, names);
  const xName = spatial[spatial.length - 1];
  const yName = spatial[spatial.length - 2];
  const zName = spatial.length >= 3 ? spatial[spatial.length - 3] : null;
  const tName = names.find(name => typeOf(name) === AxisType.Time) ?? null;

  const sliceOf = (index: number) => {
    const slice = lens.slices.find(s => s.axis === names[index]);
    const start = slice?.start ?? 0;
    const step = slice?.step ?? 1;
    return {start, step, count: lens.shape[index] ?? 1};
  };
  const x = names.indexOf(xName);
  const y = names.indexOf(yName);
  const stepped = (name: string | null): Stepped | null => {
    if (name === null) return null;
    const axis = names.indexOf(name);
    return {axis, ...sliceOf(axis)};
  };
  const pins = new Map<number, number>();
  names.forEach((name, index) => {
    if (name !== xName && name !== yName && name !== zName && name !== tName) pins.set(index, sliceOf(index).start);
  });

  const sx = sliceOf(x);
  const sy = sliceOf(y);
  const window = {
    x0: sx.start,
    x1: Math.min(dataset.shape[x], sx.start + sx.count * sx.step),
    y0: sy.start,
    y1: Math.min(dataset.shape[y], sy.start + sy.count * sy.step),
  };

  const level0 = dataset.dataArrays.reduce((best, a) => (a.level < best.level ? a : best), dataset.dataArrays[0]);
  if (!level0) return 'its dataset has no arrays';
  const factor = (array: (typeof dataset.dataArrays)[number], index: number) =>
    array.relativeScale?.find(s => s.axis === names[index])?.factor ?? level0.shape[index] / Math.max(1, array.shape[index]);
  const levels = dataset.dataArrays
    .map(array => ({
      level: array.level,
      storeKey: array.store.key,
      shape: array.shape,
      chunks: array.chunkShape,
      fy: factor(array, y),
      fx: factor(array, x),
      fz: zName === null ? 1 : factor(array, names.indexOf(zName)),
    }))
    .sort((a, b) => a.level - b.level);

  // World axes: the scene's spatial pair, else the lens' own names.
  const worldNames = scene.worldCoordinateSystem.axes.map(axis => axis.name);
  const worldSpatial = scene.worldCoordinateSystem.axes.some(axis => axis.type === AxisType.Space)
    ? spatialNames(scene.worldCoordinateSystem.axes, worldNames)
    : [yName, xName];
  let [a, b, c, d, e, f] = reduceAffine(
    layer.asAffine,
    {x: xName, y: yName},
    {x: worldSpatial[worldSpatial.length - 1], y: worldSpatial[worldSpatial.length - 2]},
  );
  // A path starting at the lens reads lens voxels: undo the crop.
  if (pathStart(layer) === lens.coordinateSystem.id) {
    [a, b, d, e] = [a / sx.step, b / sy.step, d / sx.step, e / sy.step];
    c -= a * sx.start + b * sy.start;
    f -= d * sx.start + e * sy.start;
  }

  const anchor = lens.activeAnchors.find(entry => entry.valueHistogram)?.valueHistogram;
  return {
    id: layer.id,
    name: layer.name ?? lens.name ?? 'Layer',
    order: layer.order,
    opacity: layer.opacity,
    blending: layer.blending,
    x,
    y,
    z: stepped(zName),
    t: stepped(tName),
    pins,
    window,
    levels,
    toWorld: [a, b, c, d, e, f],
    transfer: {
      lo: layer.climMin ?? anchor?.min ?? null,
      hi: layer.climMax ?? anchor?.max ?? null,
      gamma: layer.gamma ?? null,
      colormap: layer.intensityColormap,
      color: layer.color ?? null,
    },
  };
};

export const sceneModel = (scene: ViewerSceneFragment): SceneModel => {
  const layers: ViewerLayer[] = [];
  const skipped: SceneModel['skipped'] = [];
  for (const layer of [...scene.layers].sort((p, q) => p.order - q.order)) {
    if (!layer.visible) continue;
    const name = layer.name ?? layer.kind.toLowerCase();
    if (layer.__typename !== 'IntensityLayer') {
      skipped.push({name, why: 'the phone draws intensity layers only'});
      continue;
    }
    const normalized = normalize(layer, scene);
    if (typeof normalized === 'string') skipped.push({name, why: normalized});
    else layers.push(normalized);
  }
  return {layers, skipped};
};

/** Where `point` (level-0 voxels) lands in the world. */
export const apply = ([a, b, c, d, e, f]: Affine2, x: number, y: number): [number, number] => [a * x + b * y + c, d * x + e * y + f];

export const invert = ([a, b, c, d, e, f]: Affine2): Affine2 | null => {
  const det = a * e - b * d;
  if (!det) return null;
  return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det];
};
