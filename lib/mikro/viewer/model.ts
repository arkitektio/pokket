import {
  AxisType,
  Blending,
  type ColorMap,
  type ViewerChannelLensFragment,
  type ViewerLayerFragment,
  type ViewerLensFragment,
  type ViewerSceneFragment,
} from '@/lib/mikro/api/graphql';
import {parseManifest, type Manifest, type SlotToWorld} from './fabriks';

/**
 * A scene's layers, reduced to what a 2D plane needs. Every lens-backed kind
 * (intensity, image, RGB, label) becomes tiled layers on the dataset's level-0
 * grid (a lens' slices only clip it), placed by the x/y part of the server's
 * `asAffine`, as orkestrator's `composeLayerAffine`; an image layer becomes one
 * per visible channel. Annotation vertices and mesh vertices go through their
 * layer's `asAffine` whole. World y points down; `worldToThree` is the one flip.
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

/** How a tile's values become colour. */
export type Paint =
  /** One channel through a colormap (intensity layers, image channels). */
  | {kind: 'ramp'; lo: number | null; hi: number | null; gamma: number | null; colormap: ColorMap | null; color: number[] | null; invert: boolean}
  /** Three channels of one axis as red, green, blue, through one window. */
  | {kind: 'rgb'; channel: number; indices: [number, number, number]; lo: number | null; hi: number | null; gains: [number, number, number]}
  /** Object ids hashed to hues, the background clear; `outline` voxels wide at object boundaries, or filled at 0. */
  | {kind: 'label'; seed: number; background: number; outline: number};

export type ViewerLayer = {
  /** Unique per drawn layer: an image layer's channels are `<layer>:<n>`. */
  id: string;
  /** The scene layer it is drawn for. */
  source: string;
  name: string;
  order: number;
  opacity: number;
  /** What `opacity` is besides the scene layer's own: a channel's or a mask's dimmer. */
  dim: number;
  blending: Blending;
  /** The lens it reads (its anchors say what was recorded where). */
  lensId: string;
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
  paint: Paint;
};

type Intensity = Extract<ViewerLayerFragment, {__typename: 'IntensityLayer'}>;
type Image = Extract<ViewerLayerFragment, {__typename: 'ImageLayer'}>;
type Rgb = Extract<ViewerLayerFragment, {__typename: 'RgbLayer'}>;
type Label = Extract<ViewerLayerFragment, {__typename: 'LabelLayer'}>;
type Annotation = Extract<ViewerLayerFragment, {__typename: 'AnnotationLayer'}>;
type Mesh = Extract<ViewerLayerFragment, {__typename: 'MeshLayer'}>;
export type Placement = NonNullable<Intensity['asAffine']>;
export type WorldAxes = {x: string; y: string; z: string | null};
type Slice = ViewerChannelLensFragment['slices'][number];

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

/** A mesh layer: a fabriks collection, cut by the current z plane. */
export type ViewerMesh = {
  id: string;
  name: string;
  order: number;
  opacity: number;
  storeKey: string;
  manifest: Manifest;
  /** Vertex slots (the store's `axes` order) to world x, y, z. */
  toWorld: SlotToWorld;
};

export type SceneModel = {
  layers: ViewerLayer[];
  annotations: ViewerAnnotations[];
  meshes: ViewerMesh[];
  /** Layers not drawn, and why (by scene layer id). */
  skipped: {id: string; name: string; why: string}[];
  /** Drawn, but not all of it: what was left out. */
  partial: {id: string; name: string; what: string}[];
};

/** The single-channel lenses image layers name, by id (`GetViewerChannelLenses`). */
export type ChannelLenses = ReadonlyMap<string, ViewerChannelLensFragment>;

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
export const worldAxesOf = (scene: ViewerSceneFragment): WorldAxes | null => {
  const axes = scene.worldCoordinateSystem.axes;
  if (!axes.some(axis => axis.type === AxisType.Space)) return null;
  const names = spatialNames(axes, axes.map(axis => axis.name));
  return {x: names[names.length - 1], y: names[names.length - 2], z: names.length >= 3 ? names[names.length - 3] : null};
};

type Placed = Pick<Intensity, 'asAffine' | 'pathToWorld'> & {lens: ViewerLensFragment};
type Base = Pick<ViewerLayer, 'id' | 'source' | 'name' | 'order' | 'opacity' | 'dim' | 'blending'>;
type Frame = Omit<ViewerLayer, keyof Base | 'paint'>;

const pathStart = (layer: Placed): string | undefined => {
  const first = layer.pathToWorld?.[0];
  if (!first) return undefined;
  return first.inverted ? first.transformation.output.id : first.transformation.input.id;
};

const unplaced = (layer: Placed) => (layer.pathToWorld ? 'its placement does not condense' : 'it is not placed in this space');

/**
 * Where a lens-backed layer's tiles come from and land. `pinned` are a channel
 * lens' slices: they pin the axes x, y, z and t leave free.
 */
const frameOf = (layer: Placed, scene: ViewerSceneFragment, pinned: readonly Slice[] = []): Frame | string => {
  const placement = layer.asAffine;
  if (!placement) return unplaced(layer);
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
    if (name === xName || name === yName || name === zName || name === tName) return;
    pins.set(index, pinned.find(s => s.axis === name)?.start ?? sliceOf(index).start);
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
  let zWorld: Frame['zWorld'] = null;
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

  return {lensId: lens.id, axisNames: names, x, y, z, t: stepped(tName), pins, window, levels, toWorld: [a, b, c, d, e, f], zWorld};
};

const baseOf = (layer: ViewerLayerFragment, name: string, suffix = ''): Base => ({
  id: layer.id + suffix,
  source: layer.id,
  name,
  order: layer.order,
  opacity: layer.opacity,
  dim: 1,
  blending: layer.blending,
});

const histogramRange = (lens: ViewerLensFragment) => lens.activeAnchors.find(entry => entry.valueHistogram)?.valueHistogram;

type Out = {layers: ViewerLayer[]; partial: SceneModel['partial']};

const intensityLayers = (layer: Intensity, scene: ViewerSceneFragment): Out | string => {
  const frame = frameOf(layer, scene);
  if (typeof frame === 'string') return frame;
  const anchor = histogramRange(layer.lens);
  const paint: Paint = {
    kind: 'ramp',
    lo: layer.climMin ?? anchor?.min ?? null,
    hi: layer.climMax ?? anchor?.max ?? null,
    gamma: layer.gamma ?? null,
    colormap: layer.intensityColormap,
    color: layer.color ?? null,
    invert: false,
  };
  return {layers: [{...baseOf(layer, layer.name ?? layer.lens.name ?? 'Layer'), ...frame, paint}], partial: []};
};

type RenderNode = {__typename: string; children?: RenderNode[] | null} & Record<string, unknown>;
type ChannelNode = Extract<NonNullable<Image['renderGraph']>['root']['children'][number], {__typename: 'ChannelSourceNode'}>;

/** The visible channel leaves of a render graph, with the blending above each. */
const channelLeaves = (root: RenderNode, blending: Blending, out: {node: ChannelNode; blending: Blending}[], dropped: Set<string>) => {
  if (root.__typename === 'ChannelSourceNode') {
    const node = root as unknown as ChannelNode;
    if (node.visible) out.push({node, blending});
    return;
  }
  if (root.__typename === 'PhasorNode') dropped.add('phasor channels');
  if (root.__typename === 'ProjectionNode') dropped.add('projections (the current plane is drawn)');
  const next = root.__typename === 'BlendNode' ? ((root.blending as Blending | undefined) ?? blending) : blending;
  for (const child of root.children ?? []) channelLeaves(child, next, out, dropped);
};

const imageLayers = (layer: Image, scene: ViewerSceneFragment, channels: ChannelLenses): Out | string => {
  if (!layer.renderGraph) return 'it has no render graph';
  const leaves: {node: ChannelNode; blending: Blending}[] = [];
  const dropped = new Set<string>();
  channelLeaves(layer.renderGraph.root as unknown as RenderNode, layer.blending, leaves, dropped);
  if (!leaves.length) return 'none of its channels is visible';
  const anchor = histogramRange(layer.lens);
  const name = layer.name ?? layer.lens.name ?? 'Image';
  const layers: ViewerLayer[] = [];
  for (const [n, {node, blending}] of leaves.entries()) {
    const channel = node.lens ? channels.get(node.lens) : null;
    if (node.lens && !channel) {
      dropped.add('a channel whose lens did not load');
      continue;
    }
    const frame = frameOf(layer, scene, channel?.slices ?? []);
    if (typeof frame === 'string') return frame;
    const {transfer} = node;
    if (transfer.stops?.length || (transfer.colorStops?.length ?? 0) >= 2) dropped.add('transfer curves (drawn as clim and gamma)');
    layers.push({
      ...baseOf(layer, `${name} · ${node.label ?? channel?.name ?? `channel ${n + 1}`}`, `:${n}`),
      opacity: layer.opacity * (transfer.opacity ?? 1),
      dim: transfer.opacity ?? 1,
      blending,
      ...frame,
      paint: {
        kind: 'ramp',
        lo: transfer.climMin ?? anchor?.min ?? null,
        hi: transfer.climMax ?? anchor?.max ?? null,
        gamma: transfer.gamma ?? null,
        // Null: a tint when the node has a colour, else Viridis (`buildLut`).
        colormap: transfer.colormap ?? null,
        color: transfer.color ?? null,
        invert: transfer.invert ?? false,
      },
    });
  }
  if (!layers.length) return 'none of its channels could be read';
  return {layers, partial: [...dropped].map(what => ({id: layer.id, name, what}))};
};

const rgbLayers = (layer: Rgb, scene: ViewerSceneFragment): Out | string => {
  const frame = frameOf(layer, scene);
  if (typeof frame === 'string') return frame;
  const primaries = [layer.redLens, layer.greenLens, layer.blueLens];
  // The channel axis is the one the three primaries pin differently (BGR storage exists).
  const startOn = (lens: ViewerChannelLensFragment, axis: string) => lens.slices.find(s => s.axis === axis)?.start ?? 0;
  const channelName = frame.axisNames.find(axis => new Set(primaries.map(lens => startOn(lens, axis))).size > 1);
  if (!channelName) return 'its red, green and blue lenses do not differ on any axis';
  const channel = frame.axisNames.indexOf(channelName);
  frame.pins.delete(channel);
  const [r, g, b] = primaries.map(lens => startOn(lens, channelName));
  const gains = (layer.whiteBalance?.length === 3 ? layer.whiteBalance : [1, 1, 1]) as [number, number, number];
  return {
    layers: [
      {
        ...baseOf(layer, layer.name ?? layer.lens.name ?? 'RGB'),
        ...frame,
        paint: {kind: 'rgb', channel, indices: [r, g, b], lo: layer.climMin ?? null, hi: layer.climMax ?? null, gains},
      },
    ],
    partial: [],
  };
};

const labelLayers = (layer: Label, scene: ViewerSceneFragment): Out | string => {
  const frame = frameOf(layer, scene);
  if (typeof frame === 'string') return frame;
  const render = layer.labelRender;
  const name = layer.name ?? layer.lens.name ?? 'Labels';
  const partial: Out['partial'] = [];
  if (render?.activeColorBy != null) partial.push({id: layer.id, name, what: 'table colours (ids are hashed to hues)'});
  return {
    layers: [
      {
        ...baseOf(layer, name),
        // Two dimmers, as orkestrator: the layer's and the mask's own.
        opacity: layer.opacity * (render?.opacity ?? 1),
        dim: render?.opacity ?? 1,
        // A mask is laid over what is under it, whatever the layer's blending says.
        blending: Blending.Normal,
        ...frame,
        paint: {
          kind: 'label',
          seed: render?.seed ?? 0,
          background: render?.background ?? 0,
          outline: render?.contour ? Math.max(1, Math.round(render.contourWidth ?? 1)) : 0,
        },
      },
    ],
    partial,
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

const normalizeMesh = (layer: Mesh, scene: ViewerSceneFragment): Out & {mesh?: ViewerMesh} | string => {
  const placement = layer.asAffine;
  if (!placement) return layer.pathToWorld ? 'its placement does not condense' : 'it is not placed in this space';
  const store = layer.collection?.store;
  if (!store) return 'it has no collection';
  // The store alone says which vertex slot is which axis; orkestrator refuses to guess too.
  const slots = store.axes;
  if (!slots || slots.length !== 3) return 'its store names no vertex slots';
  if (!slots.every(slot => placement.inputAxes.includes(slot))) return `its placement does not read ${slots.join('/')}`;
  const manifest = parseManifest(store);
  if (typeof manifest === 'string') return manifest;
  const named = (name: string, i: number) => (slots.includes(name) ? name : slots[i]);
  const world = worldAxesOf(scene) ?? {x: named('x', 0), y: named('y', 1), z: named('z', 2)};
  if (!world.z) return 'its scene has no z to cut it along';
  const row = (output: string): number[] => {
    const r = placement.matrix[placement.outputAxes.indexOf(output)];
    if (!r) return [...slots.map(slot => (slot === output ? 1 : 0)), 0];
    return [...slots.map(slot => r[placement.inputAxes.indexOf(slot)]), r[r.length - 1]];
  };
  const name = layer.name ?? 'Meshes';
  return {
    layers: [],
    partial: layer.clip.length ? [{id: layer.id, name, what: 'its lens window (the whole collection is cut)'}] : [],
    mesh: {
      id: layer.id,
      name,
      order: layer.order,
      opacity: layer.opacity,
      storeKey: store.key,
      manifest,
      toWorld: [row(world.x), row(world.y), row(world.z)],
    },
  };
};

/** The channel lens ids a scene's image layers name: load them before `sceneModel`. */
export const channelLensIds = (scene: ViewerSceneFragment): string[] => {
  const ids = new Set<string>();
  const walk = (node: RenderNode) => {
    if (node.__typename === 'ChannelSourceNode' && typeof node.lens === 'string') ids.add(node.lens);
    for (const child of node.children ?? []) walk(child);
  };
  for (const layer of scene.layers) {
    if (layer.__typename === 'ImageLayer' && layer.renderGraph) walk(layer.renderGraph.root as unknown as RenderNode);
  }
  return [...ids].sort();
};

export const sceneModel = (scene: ViewerSceneFragment, channels: ChannelLenses = new Map()): SceneModel => {
  const layers: ViewerLayer[] = [];
  const annotations: ViewerAnnotations[] = [];
  const meshes: ViewerMesh[] = [];
  const skipped: SceneModel['skipped'] = [];
  const partial: SceneModel['partial'] = [];
  for (const layer of [...scene.layers].sort((p, q) => p.order - q.order)) {
    const name = layer.name ?? layer.kind.toLowerCase();
    let out: Out | string;
    switch (layer.__typename) {
      case 'IntensityLayer':
        out = intensityLayers(layer, scene);
        break;
      case 'ImageLayer':
        out = imageLayers(layer, scene, channels);
        break;
      case 'RgbLayer':
        out = rgbLayers(layer, scene);
        break;
      case 'LabelLayer':
        out = labelLayers(layer, scene);
        break;
      case 'MeshLayer': {
        const normalized = normalizeMesh(layer, scene);
        if (typeof normalized !== 'string' && normalized.mesh) meshes.push(normalized.mesh);
        out = normalized;
        break;
      }
      case 'AnnotationLayer': {
        const normalized = normalizeAnnotations(layer, scene);
        if (typeof normalized === 'string') skipped.push({id: layer.id, name, why: normalized});
        else annotations.push(normalized);
        continue;
      }
      default:
        skipped.push({id: layer.id, name, why: 'the phone draws image, intensity, RGB, label, mesh and annotation layers'});
        continue;
    }
    if (typeof out === 'string') skipped.push({id: layer.id, name, why: out});
    else {
      layers.push(...out.layers);
      partial.push(...out.partial);
    }
  }
  return {layers, annotations, meshes, skipped, partial};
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
