import {AxisType, Blending, type ColorMap, type ViewerLayerFragment, type ViewerSceneFragment} from '@/lib/mikro/api/graphql';

/**
 * A scene's intensity and annotation layers, reduced to what a 2D plane needs.
 * An image's frame is the dataset's level-0 grid (a lens' slices only clip
 * it), placed by the x/y part of the server's `asAffine`, as orkestrator's
 * `composeLayerAffine`; an annotation's vertices go through its layer's
 * `asAffine` whole. World y points down; `worldToThree` is the one flip.
 */

/** wx = a·x + b·y + c, wy = d·x + e·y + f, from level-0 voxel indices (voxel centres). */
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
  /** The dataset's axis names; the indices below point into them. */
  axisNames: string[];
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
  /** World z of dataset z index k: scale·k + offset (null without a z, or a world without one). */
  zWorld: {scale: number; offset: number} | null;
  transfer: {lo: number | null; hi: number | null; gamma: number | null; colormap: ColorMap; color: number[] | null};
};

type Intensity = Extract<ViewerLayerFragment, {__typename: 'IntensityLayer'}>;
type Annotation = Extract<ViewerLayerFragment, {__typename: 'AnnotationLayer'}>;
export type Placement = NonNullable<Intensity['asAffine']>;
export type WorldAxes = {x: string; y: string; z: string | null};

/** An annotation layer: a collection's shapes, through the layer's placement. */
export type ViewerAnnotations = {
  id: string;
  name: string;
  order: number;
  opacity: number;
  collectionId: string;
  /** The collection's axes, in order; a vertex spans the ones its shape does not pin. */
  axes: string[];
  /** The collection's spatial axes (z when it has one). */
  x: string;
  y: string;
  z: string | null;
  placement: Placement;
  world: WorldAxes;
  clip: {axis: string; min?: number | null; max?: number | null}[];
};

export type SceneModel = {layers: ViewerLayer[]; annotations: ViewerAnnotations[]; skipped: {name: string; why: string}[]};

const spatialNames = (axes: readonly {name: string; type: AxisType}[] | undefined, names: readonly string[]): string[] => {
  const typed = names.filter(name => axes?.find(axis => axis.name === name)?.type === AxisType.Space);
  return typed.length >= 2 ? typed : names.slice(-2);
};

/** The x/y rows and columns of an M × (N+1) placement; an axis it does not name passes through. */
const reduceAffine = (placement: Placement, input: {x: string; y: string}, output: {x: string; y: string}): Affine2 => {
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

/** Output axis `name` of `placement` at the input `values`; an axis it does not constrain passes through. */
export const evalAxis = (placement: Placement, values: Record<string, number>, name: string): number => {
  const row = placement.matrix[placement.outputAxes.indexOf(name)];
  if (!row) return values[name] ?? 0;
  return placement.inputAxes.reduce((sum, axis, i) => sum + row[i] * (values[axis] ?? 0), row[row.length - 1]);
};

/** The scene's spatial world axes (x last), or null when it types none. */
const worldAxesOf = (scene: ViewerSceneFragment): WorldAxes | null => {
  const axes = scene.worldCoordinateSystem.axes;
  if (!axes.some(axis => axis.type === AxisType.Space)) return null;
  const names = spatialNames(axes, axes.map(axis => axis.name));
  return {x: names[names.length - 1], y: names[names.length - 2], z: names.length >= 3 ? names[names.length - 3] : null};
};

const pathStart = (layer: Intensity): string | undefined => {
  const first = layer.pathToWorld?.[0];
  if (!first) return undefined;
  return first.inverted ? first.transformation.output.id : first.transformation.input.id;
};

const normalize = (layer: Intensity, scene: ViewerSceneFragment): ViewerLayer | string => {
  const placement = layer.asAffine;
  if (!placement) return layer.pathToWorld ? 'its placement does not condense' : 'it is not placed in this space';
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

  // World axes: the scene's spatial ones, else the lens' own names.
  const world = worldAxesOf(scene) ?? {x: xName, y: yName, z: zName};
  let [a, b, c, d, e, f] = reduceAffine(placement, {x: xName, y: yName}, world);
  // A path starting at the lens reads lens voxels: undo the crop.
  const lensFrame = pathStart(layer) === lens.coordinateSystem.id;
  if (lensFrame) {
    [a, b, d, e] = [a / sx.step, b / sy.step, d / sx.step, e / sy.step];
    c -= a * sx.start + b * sy.start;
    f -= d * sx.start + e * sy.start;
  }

  // Where the plane sits in world z, taken at the window's centre.
  const z = stepped(zName);
  let zWorld: ViewerLayer['zWorld'] = null;
  const worldZ = world.z;
  if (z && zName && worldZ && placement.outputAxes.includes(worldZ)) {
    const input = (index: number, slice: {start: number; step: number}) => (lensFrame ? (index - slice.start) / slice.step : index);
    const at = (k: number) =>
      evalAxis(
        placement,
        {[xName]: input((window.x0 + window.x1) / 2, sx), [yName]: input((window.y0 + window.y1) / 2, sy), [zName]: input(k, z)},
        worldZ,
      );
    zWorld = {scale: at(1) - at(0), offset: at(0)};
  }

  const anchor = lens.activeAnchors.find(entry => entry.valueHistogram)?.valueHistogram;
  return {
    id: layer.id,
    name: layer.name ?? lens.name ?? 'Layer',
    order: layer.order,
    opacity: layer.opacity,
    blending: layer.blending,
    axisNames: names,
    x,
    y,
    z,
    t: stepped(tName),
    pins,
    window,
    levels,
    toWorld: [a, b, c, d, e, f],
    zWorld,
    transfer: {
      lo: layer.climMin ?? anchor?.min ?? null,
      hi: layer.climMax ?? anchor?.max ?? null,
      gamma: layer.gamma ?? null,
      colormap: layer.intensityColormap,
      color: layer.color ?? null,
    },
  };
};

const normalizeAnnotations = (layer: Annotation, scene: ViewerSceneFragment): ViewerAnnotations | string => {
  if (!layer.asAffine) return layer.pathToWorld ? 'its placement does not condense' : 'it is not placed in this space';
  const collection = layer.annotationCollection;
  const axes = collection.coordinateSystem.axes.map(axis => axis.name);
  const spatial = spatialNames(collection.coordinateSystem.axes, axes);
  const x = spatial[spatial.length - 1];
  const y = spatial[spatial.length - 2];
  const z = spatial.length >= 3 ? spatial[spatial.length - 3] : null;
  // A placement over other names would collapse every vertex onto its translation.
  if (!layer.asAffine.inputAxes.includes(x) || !layer.asAffine.inputAxes.includes(y)) return `its placement does not read ${y}/${x}`;
  return {
    id: layer.id,
    name: layer.name ?? 'Annotations',
    order: layer.order,
    opacity: layer.opacity,
    collectionId: collection.id,
    axes,
    x,
    y,
    z,
    placement: layer.asAffine,
    world: worldAxesOf(scene) ?? {x, y, z},
    clip: layer.clip,
  };
};

export const sceneModel = (scene: ViewerSceneFragment): SceneModel => {
  const layers: ViewerLayer[] = [];
  const annotations: ViewerAnnotations[] = [];
  const skipped: SceneModel['skipped'] = [];
  for (const layer of [...scene.layers].sort((p, q) => p.order - q.order)) {
    if (!layer.visible) continue;
    const name = layer.name ?? layer.kind.toLowerCase();
    if (layer.__typename === 'IntensityLayer') {
      const normalized = normalize(layer, scene);
      if (typeof normalized === 'string') skipped.push({name, why: normalized});
      else layers.push(normalized);
    } else if (layer.__typename === 'AnnotationLayer') {
      const normalized = normalizeAnnotations(layer, scene);
      if (typeof normalized === 'string') skipped.push({name, why: normalized});
      else annotations.push(normalized);
    } else {
      skipped.push({name, why: 'the phone draws intensity and annotation layers only'});
    }
  }
  return {layers, annotations, skipped};
};

/** World (y down) to three (y up): the one place the axis flips. */
export const worldToThree = (wx: number, wy: number): [number, number] => [wx, -wy];

/** Where `point` (level-0 voxel indices) lands in the world. */
export const apply = ([a, b, c, d, e, f]: Affine2, x: number, y: number): [number, number] => [a * x + b * y + c, d * x + e * y + f];

export const invert = ([a, b, c, d, e, f]: Affine2): Affine2 | null => {
  const det = a * e - b * d;
  if (!det) return null;
  return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det];
};
