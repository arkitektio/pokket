import type {ApolloClient} from '@apollo/client';
import * as THREE from 'three';
import {
  AnnotationKind,
  GetViewerAnnotationsDocument,
  type GetViewerAnnotationsQuery,
  type GetViewerAnnotationsQueryVariables,
  type ViewerAnnotationFragment,
} from '@/lib/mikro/api/graphql';
import {evalAxis, worldToThree, type ViewerAnnotations, type ViewerLayer} from './model';
import {stepIndex, type Position} from './plan';

/**
 * An annotation layer's shapes as one batch of outlines (WebGPU lines are one
 * pixel wide; fills are not drawn). A shape shows when its pins match what the
 * image layers show and, if it has a z, when it crosses the plane, as in
 * orkestrator's flat view.
 */

const LIMIT = 2000;
const ROUND_SEGMENTS = 48;
/** Half a point marker's arms, in screen points. */
const CROSS_POINTS = 5;
/** orkestrator's DEFAULT_STROKE, #38bdf8. */
const DEFAULT_STROKE = [56, 189, 248];

type Values = Record<string, number>;

/** What the image layers show: the plane's world z, and the current indices per axis name. */
export type Showing = {plane: {z: number; half: number} | null; indices: Map<string, number[]>};

export const showing = (layers: ViewerLayer[], position: Position): Showing => {
  let plane: Showing['plane'] = null;
  const indices = new Map<string, number[]>();
  const add = (name: string, value: number) => indices.set(name, [...(indices.get(name) ?? []), value]);
  for (const layer of layers) {
    if (layer.z) {
      const k = stepIndex(layer.z, position.z);
      add(layer.axisNames[layer.z.axis], k);
      if (!plane && layer.zWorld) plane = {z: layer.zWorld.scale * k + layer.zWorld.offset, half: Math.abs(layer.zWorld.scale) / 2};
    }
    if (layer.t) add(layer.axisNames[layer.t.axis], stepIndex(layer.t, position.t));
    for (const [axis, value] of layer.pins) add(layer.axisNames[axis], value);
  }
  return {plane, indices};
};

/** A shape's vertices as axis → value, its pins included. Components cover the unpinned axes, else the trailing ones. */
const verticesOf = (model: ViewerAnnotations, shape: ViewerAnnotationFragment): Values[] => {
  const pinned = Object.fromEntries(shape.coordinates.map(c => [c.name, c.value]));
  const n = shape.vectors[0]?.length ?? 0;
  const spanned = model.axes.filter(axis => !(axis in pinned));
  const names = spanned.length === n ? spanned : model.axes.slice(-n);
  return shape.vectors.map(vector => {
    const values: Values = {...pinned};
    names.forEach((name, i) => (values[name] = vector[i]));
    return values;
  });
};

const span = (vertices: Values[], axis: string): [number, number] | null => {
  const values = vertices.map(v => v[axis]).filter(v => v !== undefined);
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
};

const isShown = (model: ViewerAnnotations, shape: ViewerAnnotationFragment, vertices: Values[], view: Showing): boolean => {
  // A pin no image layer can say anything about is met, as in orkestrator.
  for (const {name, value} of shape.coordinates) {
    if (name === model.z && view.plane) continue; // tested against the plane below
    const current = view.indices.get(name);
    if (current && !current.includes(value)) return false;
  }
  for (const window of model.clip) {
    const range = span(vertices, window.axis);
    if (!range) continue;
    if (window.min != null && range[1] < window.min) return false;
    if (window.max != null && range[0] > window.max) return false;
  }
  const {plane} = view;
  if (plane && model.z && model.world.z && vertices.some(v => model.z! in v)) {
    const zs = vertices.map(v => evalAxis(model.placement, v, model.world.z!));
    if (Math.max(...zs) < plane.z - plane.half || Math.min(...zs) > plane.z + plane.half) return false;
  }
  return true;
};

/** The outline of a shape in its collection's space: polylines, and points drawn as markers. */
const outline = (model: ViewerAnnotations, kind: AnnotationKind, vertices: Values[]) => {
  const lines: {points: Values[]; closed: boolean}[] = [];
  const markers: Values[] = [];
  const [a, b] = vertices;
  const centre = (): Values => {
    const out: Values = {};
    for (const key of Object.keys(a ?? {})) out[key] = vertices.reduce((sum, v) => sum + (v[key] ?? 0), 0) / vertices.length;
    return out;
  };
  const {x, y} = model;
  switch (kind) {
    case AnnotationKind.Point:
    case AnnotationKind.MultiPoint:
      markers.push(...vertices);
      break;
    case AnnotationKind.Line:
    case AnnotationKind.Path:
      lines.push({points: vertices, closed: false});
      break;
    case AnnotationKind.Polygon:
      lines.push({points: vertices, closed: true});
      break;
    case AnnotationKind.Rectangle:
    case AnnotationKind.Cube:
      if (a && b) {
        const c = centre();
        const at = (px: number, py: number) => ({...c, [x]: px, [y]: py});
        lines.push({points: [at(a[x], a[y]), at(b[x], a[y]), at(b[x], b[y]), at(a[x], b[y])], closed: true});
      }
      break;
    default:
      // Circle, ellipse, sphere, ellipsoid: the bounding box's ellipse.
      if (a && b) {
        const c = centre();
        const rx = Math.abs(b[x] - a[x]) / 2;
        const ry = Math.abs(b[y] - a[y]) / 2;
        const points = Array.from({length: ROUND_SEGMENTS}, (_, i) => {
          const angle = (i / ROUND_SEGMENTS) * 2 * Math.PI;
          return {...c, [x]: c[x] + rx * Math.cos(angle), [y]: c[y] + ry * Math.sin(angle)};
        });
        lines.push({points, closed: true});
      }
  }
  return {lines, markers};
};

export class AnnotationStage {
  readonly group = new THREE.Group();
  /** Why something is not drawn, if anything. */
  note: string | null = null;
  private shapes: ViewerAnnotationFragment[] | null = null;
  private readonly material: THREE.LineBasicMaterial;
  private lines: THREE.LineSegments | null = null;
  private built = '';
  private disposed = false;
  private started = false;

  constructor(
    readonly model: ViewerAnnotations,
    private readonly client: ApolloClient<any>,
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
  }

  /** Asks for the shapes on the first draw, so a hidden layer loads none. */
  private start() {
    if (this.started) return;
    this.started = true;
    this.client
      .query<GetViewerAnnotationsQuery, GetViewerAnnotationsQueryVariables>({
        query: GetViewerAnnotationsDocument,
        variables: {collection: this.model.collectionId, limit: LIMIT},
      })
      .then(
        ({data}) => {
          if (this.disposed) return;
          this.shapes = data.annotations;
          if (this.shapes.length >= LIMIT) this.note = `only the first ${LIMIT} shapes are drawn.`;
          this.onChange();
        },
        (error: Error) => {
          if (this.disposed) return;
          this.note = error.message;
          this.onChange();
        },
      );
  }

  /** The world box of every shape, once they are loaded. */
  bounds(): {x0: number; x1: number; y0: number; y1: number} | null {
    if (!this.shapes?.length) return null;
    const {placement, world} = this.model;
    const points = this.shapes.flatMap(shape => verticesOf(this.model, shape)).map(v => [evalAxis(placement, v, world.x), evalAxis(placement, v, world.y)]);
    if (!points.length) return null;
    const xs = points.map(p => p[0]);
    const ys = points.map(p => p[1]);
    return {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys)};
  }

  /** Rebuilds the outlines when the plane, the pins or the zoom (markers) changed. */
  update(view: Showing, zoom: number) {
    this.start();
    if (!this.shapes || this.disposed) return;
    const key = JSON.stringify([view.plane, [...view.indices], Math.round(Math.log2(zoom) * 4)]);
    if (key === this.built) return;
    this.built = key;

    const {placement, world} = this.model;
    const positions: number[] = [];
    const colors: number[] = [];
    const three = (v: Values) => worldToThree(evalAxis(placement, v, world.x), evalAxis(placement, v, world.y));
    for (const shape of this.shapes) {
      const vertices = verticesOf(this.model, shape);
      if (!vertices.length || !isShown(this.model, shape, vertices, view)) continue;
      const stroke = shape.strokeColor?.length ? shape.strokeColor : DEFAULT_STROKE;
      const rgb = [stroke[0] / 255, stroke[1] / 255, stroke[2] / 255];
      const segment = (p: [number, number], q: [number, number]) => {
        positions.push(p[0], p[1], 0, q[0], q[1], 0);
        colors.push(...rgb, ...rgb);
      };
      const {lines, markers} = outline(this.model, shape.kind, vertices);
      for (const {points, closed} of lines) {
        const placed = points.map(three);
        for (let i = 0; i + 1 < placed.length; i++) segment(placed[i], placed[i + 1]);
        if (closed && placed.length > 2) segment(placed[placed.length - 1], placed[0]);
      }
      const arm = CROSS_POINTS / zoom;
      for (const marker of markers) {
        const [px, py] = three(marker);
        segment([px - arm, py], [px + arm, py]);
        segment([px, py - arm], [px, py + arm]);
      }
    }

    if (this.lines) {
      this.group.remove(this.lines);
      this.lines.geometry.dispose();
      this.lines = null;
    }
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    // Colour bytes pass through unconverted, as the tiles' do.
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.lines = new THREE.LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 1000 + this.model.order;
    this.group.add(this.lines);
  }

  /** A look from the viewer's sheet: shown or not, and how opaque. */
  setLook(visible: boolean, opacity: number) {
    this.group.visible = visible;
    this.material.opacity = opacity;
  }

  dispose() {
    this.disposed = true;
    this.lines?.geometry.dispose();
    this.material.dispose();
  }
}
