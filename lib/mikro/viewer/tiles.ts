import type {ApolloClient} from '@apollo/client';
import * as THREE from 'three';
import {Blending} from '@/lib/mikro/api/graphql';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {buildLut, LUT_SIZE} from './colormaps';
import {apply, worldToThree, type ViewerLayer} from './model';
import {fallbacks, visibleTiles, type Position, type TileSpec, type View} from './plan';
import {holdChunkCache, openArray, readRegion} from './zarr';

/**
 * The tiles of a 2D view: loaded a few at a time (decoding runs on the JS
 * thread), coloured on the CPU, drawn as one quad each. A tile still loading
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

/** RGBA rows of y; `xDim` says which of the chunk's two dims is x. */
const colorize = (chunk: Chunk, xDim: number, lut: Uint32Array, lo: number, hi: number): Uint8Array => {
  const yDim = 1 - xDim;
  const [h, w, sy, sx] = [chunk.shape[yDim], chunk.shape[xDim], chunk.stride[yDim], chunk.stride[xDim]];
  const out = new Uint32Array(w * h);
  const scale = (LUT_SIZE - 1) / (hi - lo || 1);
  const data = chunk.data;
  const big = typeof data[0] === 'bigint';
  const last = LUT_SIZE - 1;
  for (let y = 0; y < h; y++) {
    const row = y * sy;
    const target = y * w;
    for (let x = 0; x < w; x++) {
      const raw = data[row + x * sx];
      const k = ((big ? Number(raw) : (raw as number)) - lo) * scale;
      out[target + x] = lut[k > 0 ? (k < last ? k | 0 : last) : 0];
    }
  }
  return new Uint8Array(out.buffer);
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
        if (coarsest && !overview.some(tile => tile.key === coarsest.key)) overview.push(coarsest);
        if (this.tiles.get(target.key)?.state === 'ready') {
          draws.push({key: target.key, target, source: target});
          continue;
        }
        const source = chain.find(tile => this.tiles.get(tile.key)?.state === 'ready');
        if (source) draws.push({key: `${target.key}<${source.key}`, target, source});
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
      this.drawn.add(draw.source.key);
      const tile = this.tiles.get(draw.source.key)!;
      tile.used = now;
      if (!this.meshes.has(draw.key)) {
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
      const next = this.wanted.find(spec => !this.tiles.has(spec.key));
      if (!next) return;
      void this.load(next);
    }
  }

  private lut(layer: ViewerLayer) {
    let lut = this.luts.get(layer.id);
    if (!lut) {
      lut = buildLut(layer.transfer.colormap, layer.transfer.color, layer.transfer.gamma);
      this.luts.set(layer.id, lut);
    }
    return lut;
  }

  /** The window a layer is coloured through: its own, else its dtype's, else its first tile's. */
  private range(layer: ViewerLayer, dtype: string, chunk: Chunk): [number, number] {
    const known = this.ranges.get(layer.id);
    if (known) return known;
    const {lo, hi} = layer.transfer;
    const fallback = DTYPE_RANGE[dtype] ?? valueRange(chunk);
    const range: [number, number] = [lo ?? fallback[0], hi ?? fallback[1]];
    this.ranges.set(layer.id, range);
    return range;
  }

  private async load(spec: TileSpec) {
    const tile: Tile = {state: 'loading', bytes: 0, used: Date.now()};
    this.tiles.set(spec.key, tile);
    this.inFlight += 1;
    try {
      const array = await openArray(spec.level.storeKey, this.client, this.datalayer);
      const chunk = await readRegion(array, spec.selection);
      if (this.disposed) return;
      const [lo, hi] = this.range(spec.layer, array.dtype, chunk);
      const xDim = spec.layer.x < spec.layer.y ? 0 : 1;
      const rgba = colorize(chunk, xDim, this.lut(spec.layer), lo, hi);
      const [h, w] = [chunk.shape[1 - xDim], chunk.shape[xDim]];
      const texture = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.LinearFilter;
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
    const wanted = new Set(this.wanted.map(spec => spec.key));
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
