import type {ApolloClient} from '@apollo/client';
import * as THREE from 'three';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {FabriksReader, type CellRow, type DecodedCell} from './fabriks';
import {worldToThree, type ViewerMesh} from './model';
import type {View} from './plan';

/**
 * A mesh layer in 2D: each object's outline where the current z plane cuts
 * it, one-pixel lines coloured per object as orkestrator's default palette.
 * Cells are chosen from the catalog like orkestrator's planner (coarsest
 * first, finer while the screen error is visible and the budget allows), only
 * those crossing the plane and the view; a cell still loading is stood in for
 * by its nearest loaded ancestor (its outline doubles a child's until that
 * child loads). Each cell's section is kept per z: a rebuild cuts new cells only.
 */

/** A cell is fine enough when its error is this many screen points or less. */
const ERROR_POINTS = 1.5;
/** Indices a plan may hold: every one is cut in interpreted JS on a z step. */
const INDEX_BUDGET = 600_000;
const CELL_BUDGET_BYTES = 64 * 1024 * 1024;
const CONCURRENCY = 2;

type Cell = CellRow & {key: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; error: number};

const keyOf = (level: number, cell: number) => `${level}:${cell}`;

/** orkestrator's instance hue ("hues": s 0.62, v 0.95), by object ordinal. */
const objectRgb = (ordinal: number): [number, number, number] => {
  const f = Math.fround;
  const scaled = f(f(ordinal) * f(0.6180339887498949));
  const hue = f(scaled - Math.floor(scaled));
  return [1, 2 / 3, 1 / 3].map(offset => {
    const shifted = hue + offset;
    const ramp = Math.min(1, Math.max(0, Math.abs((shifted - Math.floor(shifted)) * 6 - 3) - 1));
    return (1 + (ramp - 1) * 0.62) * 0.95;
  }) as [number, number, number];
};

export class MeshStage {
  readonly group = new THREE.Group();
  note: string | null = null;
  private readonly reader: FabriksReader;
  private cells: Map<string, Cell> | null = null;
  private roots: Cell[] = [];
  private readonly decoded = new Map<string, DecodedCell>();
  private decodedBytes = 0;
  private readonly loading = new Set<string>();
  /** Cells whose read failed: not asked for again. */
  private readonly failed = new Set<string>();
  private readonly sections = new Map<string, {z: number; positions: Float32Array; colors: Float32Array}>();
  private planned: Cell[] = [];
  private inFlight = 0;
  private readonly material: THREE.LineBasicMaterial;
  private lines: THREE.LineSegments | null = null;
  private built = '';
  private plane: {z: number} | null = null;
  private disposed = false;
  private started = false;

  constructor(
    readonly model: ViewerMesh,
    client: ApolloClient<any>,
    datalayer: DatalayerEndpoint,
    private readonly onChange: () => void,
  ) {
    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: model.opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.reader = new FabriksReader(model.storeKey, model.manifest, client, datalayer);
  }

  /** Reads the catalog on the first draw, so a hidden layer loads nothing. */
  private start() {
    if (this.started) return;
    this.started = true;
    this.reader.cells().then(
      rows => {
        if (this.disposed) return;
        this.index(rows);
        this.onChange();
      },
      (error: Error) => this.fail(error),
    );
  }

  private fail(error: Error) {
    if (this.disposed) return;
    this.note = error.message;
    this.onChange();
  }

  /** Catalog boxes into the world, once. */
  private index(rows: CellRow[]) {
    const [rx, ry, rz] = this.model.toWorld;
    // Voxel lodError to world: the matrix's largest axis scale.
    const scale = Math.max(...[0, 1, 2].map(c => Math.hypot(rx[c], ry[c], rz[c])));
    const cells = new Map<string, Cell>();
    for (const row of rows) {
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(k => {
        const s = [0, 1, 2].map(i => ((k >> i) & 1 ? row.max[i] : row.min[i]));
        return [rx, ry, rz].map(r => r[0] * s[0] + r[1] * s[1] + r[2] * s[2] + r[3]);
      });
      const range = (i: number) => [Math.min(...corners.map(c => c[i])), Math.max(...corners.map(c => c[i]))];
      const [x0, x1] = range(0);
      const [y0, y1] = range(1);
      const [z0, z1] = range(2);
      const key = keyOf(row.level, row.cell);
      cells.set(key, {...row, key, x0, x1, y0, y1, z0, z1, error: row.lodError * scale});
    }
    const levels = [...new Set(rows.map(row => row.level))];
    const declared = this.model.manifest.levels - 1;
    const root = levels.includes(declared) ? declared : Math.max(...levels);
    this.cells = cells;
    this.roots = [...cells.values()].filter(cell => cell.level === root);
  }

  /** The world box of the collection, once its catalog is in. */
  bounds(): {x0: number; x1: number; y0: number; y1: number} | null {
    if (!this.roots.length) return null;
    return {
      x0: Math.min(...this.roots.map(c => c.x0)),
      x1: Math.max(...this.roots.map(c => c.x1)),
      y0: Math.min(...this.roots.map(c => c.y0)),
      y1: Math.max(...this.roots.map(c => c.y1)),
    };
  }

  update(view: View, plane: {z: number} | null) {
    this.start();
    if (this.disposed || !this.cells) return;
    if (!plane) {
      this.note = 'not drawn without a z stack to cut it along';
      this.clear();
      return;
    }
    this.plane = plane;
    this.plan(view, plane.z);
    this.pump();
    this.rebuild();
  }

  private plan(view: View, z: number) {
    const hw = view.width / 2 / view.zoom;
    const hh = view.height / 2 / view.zoom;
    const crosses = (cell: Cell) =>
      cell.z0 <= z && z <= cell.z1 && cell.x1 >= view.cx - hw && cell.x0 <= view.cx + hw && cell.y1 >= view.cy - hh && cell.y0 <= view.cy + hh;
    let frontier = this.roots.filter(crosses);
    let budget = frontier.reduce((sum, cell) => sum + cell.indexCount, 0);
    const planned: Cell[] = [];
    // Refine level by level; a cell whose children would break the budget stays coarse.
    while (frontier.length) {
      const next: Cell[] = [];
      for (const cell of frontier.sort((p, q) => q.error - p.error)) {
        const children = [0, 1, 2, 3, 4, 5, 6, 7]
          .filter(octant => cell.childMask & (1 << octant))
          .map(octant => this.cells!.get(keyOf(cell.level - 1, cell.cell * 8 + octant)));
        const fine = cell.error * view.zoom <= ERROR_POINTS || cell.level === 0 || !children.length || children.some(c => !c);
        const crossing = (children as Cell[]).filter(crosses);
        const cost = crossing.reduce((sum, c) => sum + c.indexCount, 0) - cell.indexCount;
        if (fine || budget + cost > INDEX_BUDGET) {
          planned.push(cell);
          continue;
        }
        budget += cost;
        next.push(...crossing);
      }
      frontier = next;
    }
    this.planned = planned;
  }

  private pump() {
    while (this.inFlight < CONCURRENCY) {
      const missing = this.planned.find(cell => !this.decoded.has(cell.key) && !this.loading.has(cell.key) && !this.failed.has(cell.key));
      if (!missing) return;
      // One read serves every planned cell in the same row group.
      const group = this.planned.filter(
        cell => cell.level === missing.level && cell.part === missing.part && cell.rowGroup === missing.rowGroup && !this.decoded.has(cell.key),
      );
      for (const cell of group) this.loading.add(cell.key);
      this.inFlight += 1;
      this.reader
        .readGroup(missing.level, missing.part, missing.rowGroup, new Set(group.map(cell => cell.cell)), this.model.toWorld)
        .then(
          cells => {
            for (const [cell, decoded] of cells) this.keep(keyOf(missing.level, cell), decoded);
          },
          (error: Error) => {
            this.note = error.message;
            for (const cell of group) this.failed.add(cell.key);
          },
        )
        .finally(() => {
          this.inFlight -= 1;
          if (this.disposed) return;
          for (const cell of group) this.loading.delete(cell.key);
          this.onChange();
        });
    }
  }

  private keep(key: string, cell: DecodedCell) {
    this.decoded.set(key, cell);
    this.decodedBytes += cell.bytes;
    const planned = new Set(this.planned.map(c => c.key));
    for (const [old, other] of this.decoded) {
      if (this.decodedBytes <= CELL_BUDGET_BYTES) break;
      if (planned.has(old)) continue;
      this.decoded.delete(old);
      this.sections.delete(old);
      this.decodedBytes -= other.bytes;
    }
  }

  /** The loaded cell to draw for `cell`: itself, else its nearest loaded ancestor. */
  private standIn(cell: Cell): string | null {
    let {level, cell: code} = cell;
    const top = this.roots[0]?.level ?? level;
    while (level <= top) {
      const key = keyOf(level, code);
      if (this.decoded.has(key)) return key;
      level += 1;
      code = Math.floor(code / 8);
    }
    return null;
  }

  private rebuild() {
    const plane = this.plane;
    if (!plane) return;
    const draw = [...new Set(this.planned.map(cell => this.standIn(cell)).filter((key): key is string => key !== null))].sort();
    const key = `${plane.z}|${draw.join(',')}`;
    if (key === this.built) return;
    this.built = key;

    const parts = draw.map(cellKey => this.section(cellKey, plane.z));
    const total = parts.reduce((sum, part) => sum + part.positions.length, 0);
    const positions = new Float32Array(total);
    const colors = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      positions.set(part.positions, offset);
      colors.set(part.colors, offset);
      offset += part.positions.length;
    }

    this.removeLines();
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.lines = new THREE.LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 900 + this.model.order;
    this.group.add(this.lines);
  }

  /** One cell's outline at `z`, cut once and kept. */
  private section(cellKey: string, z: number) {
    const kept = this.sections.get(cellKey);
    if (kept && kept.z === z) return kept;
    const {world, indices, ordinals} = this.decoded.get(cellKey)!;
    // At most one segment (two points) per triangle.
    const positions = new Float32Array((indices.length / 3) * 6);
    const colors = new Float32Array(positions.length);
    const palette = new Map<number, [number, number, number]>();
    let n = 0;
    const cut = (p: number, q: number, dp: number, dq: number) => {
      if (dp > 0 === dq > 0) return;
      const t = dp / (dp - dq);
      const [tx, ty] = worldToThree(world[p * 3] + t * (world[q * 3] - world[p * 3]), world[p * 3 + 1] + t * (world[q * 3 + 1] - world[p * 3 + 1]));
      positions[n] = tx;
      positions[n + 1] = ty;
      positions[n + 2] = 0;
      n += 3;
    };
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = indices[i];
      const b = indices[i + 1];
      const c = indices[i + 2];
      const da = world[a * 3 + 2] - z;
      const db = world[b * 3 + 2] - z;
      const dc = world[c * 3 + 2] - z;
      if ((da > 0 && db > 0 && dc > 0) || (da <= 0 && db <= 0 && dc <= 0)) continue;
      // The two edges that change side meet the plane: one segment.
      const start = n;
      cut(a, b, da, db);
      cut(b, c, db, dc);
      cut(c, a, dc, da);
      if (n - start !== 6) {
        n = start;
        continue;
      }
      const ordinal = ordinals[a];
      let rgb = palette.get(ordinal);
      if (!rgb) {
        rgb = objectRgb(ordinal);
        palette.set(ordinal, rgb);
      }
      colors.set(rgb, start);
      colors.set(rgb, start + 3);
    }
    const section = {z, positions: positions.subarray(0, n), colors: colors.subarray(0, n)};
    this.sections.set(cellKey, section);
    return section;
  }

  private removeLines() {
    if (!this.lines) return;
    this.group.remove(this.lines);
    this.lines.geometry.dispose();
    this.lines = null;
  }

  /** Nothing drawn; the next rebuild starts over. */
  private clear() {
    this.removeLines();
    this.built = '';
  }

  /** A look from the viewer's sheet: shown or not, and how opaque. */
  setLook(visible: boolean, opacity: number) {
    this.group.visible = visible;
    this.material.opacity = opacity;
  }

  dispose() {
    this.disposed = true;
    this.clear();
    this.material.dispose();
    this.decoded.clear();
    this.sections.clear();
  }
}
