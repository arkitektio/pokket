import type {ApolloClient} from '@apollo/client';
import * as THREE from 'three';
import {Blending} from '@/lib/mikro/api/graphql';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {buildLut, labelRgba, LUT_SIZE} from './colormaps';
import {apply, worldToThree, type ViewerLayer} from './model';
import {fallbacks, visibleTiles, type Position, type TileSpec, type View} from './plan';
import {holdChunkCache, openArray, readRegion} from './zarr';

/**
 * The tiles of a 2D view: loaded a few at a time (decoding runs on the JS
 * thread), coloured on the CPU (a colormap, RGB primaries or hashed label
 * ids), drawn as one quad each. A tile still loading
 * is covered by the finest coarser tile already there, clipped to its rect,
 * so no layer ever overlaps itself (additive blending would double it).
 */

const CONCURRENCY = 4;
/** Texture bytes kept for tiles off screen. */
const BUDGET_BYTES = 96 * 1024 * 1024;

type Tile = {
  state: 'loading' | 'ready' | 'failed';
  texture?: THREE.DataTexture;
  bytes: number;
  used: number;
};

type Draw = {key: string; target: TileSpec; source: TileSpec};

const DTYPE_RANGE: Record<string, [number, number]> = {
  uint8: [0, 255],
  int8: [-128, 127],
  uint16: [0, 65535],
  int16: [-32768, 32767],
  uint32: [0, 4294967295],
  int32: [-2147483648, 2147483647],
};

const BLENDING: Record<Blending, THREE.Blending> = {
  [Blending.Additive]: THREE.AdditiveBlending,
  [Blending.Multiplicative]: THREE.MultiplyBlending,
  [Blending.Normal]: THREE.NormalBlending,
};

type Chunk = Awaited<ReturnType<typeof readRegion>>;

const valueRange = (chunk: Chunk): [number, number] => {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < chunk.data.length; i++) {
    const v = Number(chunk.data[i]);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return Number.isFinite(lo) && hi > lo ? [lo, hi] : [0, 1];
};

/** Where x, y (and an RGB layer's channel) sit among a chunk's dims: the ranged axes, in order. */
type Dims = {x: number; y: number; c: number};

const dimsOf = (spec: TileSpec): Dims => {
  const ranged = spec.selection.flatMap((s, axis) => (Array.isArray(s) ? [axis] : []));
  const {layer} = spec;
  return {x: ranged.indexOf(layer.x), y: ranged.indexOf(layer.y), c: layer.paint.kind === 'rgb' ? ranged.indexOf(layer.paint.channel) : -1};
};

/** Visits every texel, rows of y: `write(texel, offset)` with the chunk offset of (x, y). */
const eachTexel = (chunk: Chunk, dims: Dims, write: (texel: number, offset: number) => void) => {
  const [h, w, sy, sx] = [chunk.shape[dims.y], chunk.shape[dims.x], chunk.stride[dims.y], chunk.stride[dims.x]];
  for (let y = 0; y < h; y++) {
    const row = y * sy;
    const target = y * w;
    for (let x = 0; x < w; x++) write(target + x, row + x * sx);
  }
};

/** int64 data arrives as BigInt arrays: read every value as a number. */
const reader = (data: Chunk['data']) => (typeof data[0] === 'bigint' ? (i: number) => Number(data[i]) : (i: number) => data[i] as number);

const colorRamp = (chunk: Chunk, dims: Dims, lut: Uint32Array, lo: number, hi: number): Uint32Array => {
  const out = new Uint32Array(chunk.shape[dims.x] * chunk.shape[dims.y]);
  const scale = (LUT_SIZE - 1) / (hi - lo || 1);
  const value = reader(chunk.data);
  const last = LUT_SIZE - 1;
  eachTexel(chunk, dims, (texel, offset) => {
    const k = (value(offset) - lo) * scale;
    out[texel] = lut[k > 0 ? (k < last ? k | 0 : last) : 0];
  });
  return out;
};

const colorRgb = (chunk: Chunk, dims: Dims, indices: number[], lo: number, hi: number, gains: number[]): Uint32Array => {
  const out = new Uint32Array(chunk.shape[dims.x] * chunk.shape[dims.y]);
  const base = Math.min(...indices);
  const [r, g, b] = indices.map(i => (i - base) * chunk.stride[dims.c]);
  const scale = 255 / (hi - lo || 1);
  const value = reader(chunk.data);
  const byte = (v: number, gain: number) => {
    const k = (v - lo) * scale * gain;
    return k > 0 ? (k < 255 ? k | 0 : 255) : 0;
  };
  eachTexel(chunk, dims, (texel, offset) => {
    out[texel] =
      (byte(value(offset + r), gains[0]) | (byte(value(offset + g), gains[1]) << 8) | (byte(value(offset + b), gains[2]) << 16) | (255 << 24)) >>> 0;
  });
  return out;
};

/**
 * Ids hashed to hues. With `outline` (texels), only texels within that many of
 * another id along x or y are kept: the boundaries, as orkestrator's contour.
 * A tile edge counts as the same id, so seams draw no line.
 */
const colorLabel = (chunk: Chunk, dims: Dims, seed: number, background: number, outline: number): Uint32Array => {
  const [w, h, sx, sy] = [chunk.shape[dims.x], chunk.shape[dims.y], chunk.stride[dims.x], chunk.stride[dims.y]];
  const out = new Uint32Array(w * h);
  const value = reader(chunk.data);
  const edge = (texel: number, offset: number, id: number) => {
    const x = texel % w;
    const y = (texel - x) / w;
    for (let k = 1; k <= outline; k++) {
      if (x >= k && value(offset - k * sx) !== id) return true;
      if (x + k < w && value(offset + k * sx) !== id) return true;
      if (y >= k && value(offset - k * sy) !== id) return true;
      if (y + k < h && value(offset + k * sy) !== id) return true;
    }
    return false;
  };
  // Ids repeat across a mask: hash each once.
  const colours = new Map<number, number>();
  eachTexel(chunk, dims, (texel, offset) => {
    const id = value(offset);
    if (id === background) return; // stays 0: clear
    if (outline && !edge(texel, offset, id)) return;
    let rgba = colours.get(id);
    if (rgba === undefined) {
      rgba = labelRgba(id, seed);
      colours.set(id, rgba);
    }
    out[texel] = rgba;
  });
  return out;
};

/** A tile's cache key: its place, and how it is coloured where that can change. */
const keyOf = (spec: TileSpec) => {
  const {paint} = spec.layer;
  return paint.kind === 'label' && paint.outline ? `${spec.key}#o${paint.outline}` : spec.key;
};

/** Level-0 voxel rect of a tile. */
const rectOf = ({region, level}: TileSpec) => ({
  x0: region.x0 * level.fx,
  x1: region.x1 * level.fx,
  y0: region.y0 * level.fy,
  y1: region.y1 * level.fy,
});

export class TileStage {
  readonly group = new THREE.Group();
  private readonly tiles = new Map<string, Tile>();
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly luts = new Map<string, Uint32Array>();
  private readonly ranges = new Map<string, [number, number]>();
  private readonly failures = new Map<string, string>();
  private wanted: TileSpec[] = [];
  private drawn = new Set<string>();
  private inFlight = 0;
  private bytes = 0;
  private disposed = false;
  private last: {layers: ViewerLayer[]; view: View; position: Position} | null = null;
  private readonly releaseChunks = holdChunkCache();
  private readonly listeners = new Set<(failures: ReadonlyMap<string, string>) => void>();
  /** Whether any tile ever arrived. */
  drewAny = false;

  constructor(
    private readonly client: ApolloClient<any>,
    private readonly datalayer: DatalayerEndpoint,
  ) {}

  /** Called when a tile arrives or a layer fails; returns how to stop. */
  listen(listener: (failures: ReadonlyMap<string, string>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(layers: ViewerLayer[], view: View, position: Position) {
    if (this.disposed) return;
    this.last = {layers, view, position};
    const draws: Draw[] = [];
    const perLayer: TileSpec[][] = [];
    const overview: TileSpec[] = [];
    for (const layer of layers) {
      const visible = visibleTiles(layer, view, position);
      perLayer.push(visible);
      for (const target of visible) {
        const chain = fallbacks(target, position);
        const coarsest = chain[chain.length - 1];
        if (coarsest && !overview.some(tile => keyOf(tile) === keyOf(coarsest))) overview.push(coarsest);
        if (this.tiles.get(keyOf(target))?.state === 'ready') {
          draws.push({key: keyOf(target), target, source: target});
          continue;
        }
        const source = chain.find(tile => this.tiles.get(keyOf(tile))?.state === 'ready');
        if (source) draws.push({key: `${keyOf(target)}<${keyOf(source)}`, target, source});
      }
    }
    // Layers take turns, so every channel starts arriving at once; the overview comes first.
    const interleaved: TileSpec[] = [...overview];
    for (let i = 0; perLayer.some(list => i < list.length); i++) {
      for (const list of perLayer) if (i < list.length) interleaved.push(list[i]);
    }
    this.wanted = interleaved;
    this.reconcile(draws, layers);
    this.pump();
  }

  dispose() {
    this.disposed = true;
    for (const mesh of this.meshes.values()) this.disposeMesh(mesh);
    this.meshes.clear();
    for (const tile of this.tiles.values()) tile.texture?.dispose();
    this.tiles.clear();
    this.releaseChunks();
  }

  private reconcile(draws: Draw[], layers: ViewerLayer[]) {
    const now = Date.now();
    const keep = new Set<string>();
    this.drawn = new Set<string>();
    for (const draw of draws) {
      keep.add(draw.key);
      this.drawn.add(keyOf(draw.source));
      const tile = this.tiles.get(keyOf(draw.source))!;
      tile.used = now;
      const kept = this.meshes.get(draw.key);
      if (kept) {
        // A look's opacity changes without a new tile.
        (kept.material as THREE.MeshBasicMaterial).opacity = draw.target.layer.opacity;
        kept.renderOrder = layers.indexOf(draw.target.layer);
      } else {
        const mesh = this.mesh(draw, tile.texture!, layers.indexOf(draw.target.layer));
        this.meshes.set(draw.key, mesh);
        this.group.add(mesh);
      }
    }
    for (const [key, mesh] of this.meshes) {
      if (keep.has(key)) continue;
      this.group.remove(mesh);
      this.disposeMesh(mesh);
      this.meshes.delete(key);
    }
  }

  private mesh({target, source}: Draw, texture: THREE.Texture, order: number): THREE.Mesh {
    const s = rectOf(source);
    const t = rectOf(target);
    // The target's rect inside the source tile: a stand-in shows only that part.
    const x0 = Math.max(t.x0, s.x0);
    const x1 = Math.min(t.x1, s.x1);
    const y0 = Math.max(t.y0, s.y0);
    const y1 = Math.min(t.y1, s.y1);
    const u = (x: number) => (x - s.x0) / (s.x1 - s.x0);
    const v = (y: number) => (y - s.y0) / (s.y1 - s.y0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([u(x0), v(y0), u(x1), v(y0), u(x0), v(y1), u(x1), v(y1)], 2));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);

    const layer = target.layer;
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: layer.opacity,
      blending: BLENDING[layer.blending] ?? THREE.AdditiveBlending,
      premultipliedAlpha: layer.blending === Blending.Multiplicative,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    // Unit square → level-0 rect → world (y down) → three (y up).
    // Unit square → rect corners in three. Voxel k is centred on index k, so its quad starts half a voxel before.
    const corner = (x: number, y: number) => worldToThree(...apply(layer.toWorld, x - 0.5, y - 0.5));
    const [ox, oy] = corner(x0, y0);
    const [ux, uy] = corner(x1, y0);
    const [vx, vy] = corner(x0, y1);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.set(ux - ox, vx - ox, 0, ox, uy - oy, vy - oy, 0, oy, 0, 0, 1, 0, 0, 0, 0, 1);
    mesh.matrixWorldNeedsUpdate = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return mesh;
  }

  private disposeMesh(mesh: THREE.Mesh) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }

  private pump() {
    while (!this.disposed && this.inFlight < CONCURRENCY) {
      const next = this.wanted.find(spec => !this.tiles.has(keyOf(spec)));
      if (!next) return;
      void this.load(next);
    }
  }

  private lut(layer: ViewerLayer & {paint: {kind: 'ramp'}}) {
    let lut = this.luts.get(layer.id);
    if (!lut) {
      const {colormap, color, gamma, invert} = layer.paint;
      lut = buildLut(colormap, color, gamma, invert);
      this.luts.set(layer.id, lut);
    }
    return lut;
  }

  /** The window a layer is coloured through: its own, else its dtype's, else its first tile's. */
  private range(layer: ViewerLayer, lo: number | null, hi: number | null, dtype: string, chunk: Chunk): [number, number] {
    const known = this.ranges.get(layer.id);
    if (known) return known;
    const fallback = DTYPE_RANGE[dtype] ?? valueRange(chunk);
    const range: [number, number] = [lo ?? fallback[0], hi ?? fallback[1]];
    this.ranges.set(layer.id, range);
    return range;
  }

  private async load(spec: TileSpec) {
    const tile: Tile = {state: 'loading', bytes: 0, used: Date.now()};
    this.tiles.set(keyOf(spec), tile);
    this.inFlight += 1;
    try {
      const array = await openArray(spec.level.storeKey, this.client, this.datalayer);
      const chunk = await readRegion(array, spec.selection);
      if (this.disposed) return;
      const {layer} = spec;
      const {paint} = layer;
      const dims = dimsOf(spec);
      let texels: Uint32Array;
      if (paint.kind === 'label') {
        // Outline width is in level-0 voxels; a coarser level draws it at least a texel wide.
        const outline = paint.outline ? Math.max(1, Math.round(paint.outline / spec.level.fx)) : 0;
        texels = colorLabel(chunk, dims, paint.seed, paint.background, outline);
      }
      else {
        const [lo, hi] = this.range(layer, paint.lo, paint.hi, array.dtype, chunk);
        texels =
          paint.kind === 'rgb'
            ? colorRgb(chunk, dims, paint.indices, lo, hi, paint.gains)
            : colorRamp(chunk, dims, this.lut(layer as ViewerLayer & {paint: typeof paint}), lo, hi);
      }
      const rgba = new Uint8Array(texels.buffer);
      const [h, w] = [chunk.shape[dims.y], chunk.shape[dims.x]];
      const texture = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.magFilter = THREE.NearestFilter;
      // A mask's clear background must not bleed into its edges.
      texture.minFilter = paint.kind === 'label' ? THREE.NearestFilter : THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      tile.texture = texture;
      tile.bytes = rgba.byteLength;
      tile.state = 'ready';
      this.drewAny = true;
      this.bytes += tile.bytes;
      this.evict();
    } catch (error) {
      tile.state = 'failed';
      if (!this.failures.has(spec.layer.id)) {
        this.failures.set(spec.layer.id, error instanceof Error ? error.message : String(error));
      }
    } finally {
      this.inFlight -= 1;
      if (!this.disposed && this.last) {
        this.update(this.last.layers, this.last.view, this.last.position);
        for (const listener of this.listeners) listener(this.failures);
      }
    }
  }

  /** Drop the least recently drawn tiles nothing shows, down to the budget. */
  private evict() {
    if (this.bytes <= BUDGET_BYTES) return;
    const wanted = new Set(this.wanted.map(keyOf));
    const idle = [...this.tiles.entries()]
      .filter(([key, tile]) => tile.state === 'ready' && !this.drawn.has(key) && !wanted.has(key))
      .sort((p, q) => p[1].used - q[1].used);
    for (const [key, tile] of idle) {
      if (this.bytes <= BUDGET_BYTES) return;
      tile.texture?.dispose();
      this.bytes -= tile.bytes;
      this.tiles.delete(key);
    }
  }
}
