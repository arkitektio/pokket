import type {InView} from '@/lib/mikro/recording/inView';
import type {ChannelNames, RecordedPosition} from '@/lib/mikro/recording/recordedGroups';
import type {ViewerLayer} from './model';
import {stepIndex, type Position} from './plan';

/**
 * Is a coordinate anchor about what the viewer shows right now? orkestrator's
 * rule (scene/features/annotations/anchorVisibility.ts), for the phone's layers.
 *
 * An anchor pins metadata to level-0 indices of its dataset, e.g. `{"c": 0,
 * "t": 5}`; an axis it leaves out it is global along. It is in view when every
 * axis it pins shows that index. Here each drawn layer is one slab: x and y
 * whole, z and t at the steppers, every other axis where the lens (or the
 * channel) pins it; an RGB layer reads three indices of its channel axis. A
 * lens drawn as several layers (an image's channels) is in view where any is.
 */

export type Coverage = {
  axisNames: readonly string[];
  whole: ReadonlySet<string>;
  /** Each axis read at fixed indices, and which. */
  fixed: ReadonlyMap<string, ReadonlySet<number>>;
};

export const layerCoverage = (layer: ViewerLayer, position: Position): Coverage => {
  const name = (axis: number) => layer.axisNames[axis];
  const whole = new Set([name(layer.x), name(layer.y)]);
  const fixed = new Map<string, Set<number>>();
  if (layer.z) fixed.set(name(layer.z.axis), new Set([stepIndex(layer.z, position.z)]));
  if (layer.t) fixed.set(name(layer.t.axis), new Set([stepIndex(layer.t, position.t)]));
  for (const [axis, index] of layer.pins) fixed.set(name(axis), new Set([index]));
  if (layer.paint.kind === 'rgb') fixed.set(name(layer.paint.channel), new Set(layer.paint.indices));
  return {axisNames: layer.axisNames, whole, fixed};
};

export type AnchorPin = {axis: string; value: number | null; met: boolean; current: string};

/** Each pin against one coverage. `coordinates` is unvalidated JSON: anything but an object pins nothing. */
export const pinsOf = (coordinates: unknown, coverage: Coverage): AnchorPin[] => {
  if (typeof coordinates !== 'object' || coordinates === null || Array.isArray(coordinates)) return [];
  const pins: AnchorPin[] = [];
  for (const [axis, raw] of Object.entries(coordinates as Record<string, unknown>)) {
    if (raw === null || raw === undefined) continue;
    const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
    if (!Number.isInteger(value)) {
      pins.push({axis, value: null, met: false, current: 'unreadable pin'});
      continue;
    }
    if (!coverage.axisNames.includes(axis)) pins.push({axis, value, met: false, current: 'no such axis'});
    else if (coverage.whole.has(axis)) pins.push({axis, value, met: true, current: 'all'});
    else {
      const shown = coverage.fixed.get(axis);
      pins.push({
        axis,
        value,
        met: shown?.has(value) ?? false,
        current: shown ? [...shown].sort((p, q) => p - q).join(', ') : 'unresolved',
      });
    }
  }
  return pins;
};

/** In view of any of the coverages; its pins as read against the first. */
export const inView = (coordinates: unknown, coverages: readonly Coverage[]): {satisfied: boolean; pins: AnchorPin[]} => {
  for (const coverage of coverages) {
    const pins = pinsOf(coordinates, coverage);
    if (pins.every(pin => pin.met)) return {satisfied: true, pins};
  }
  return {satisfied: false, pins: coverages[0] ? pinsOf(coordinates, coverages[0]) : []};
};

/** What an out-of-view anchor pins, e.g. `t 5 (showing 2)`. */
export const whyNot = (pins: readonly AnchorPin[]) =>
  pins
    .filter(pin => !pin.met)
    .map(pin => `${pin.axis} ${pin.value ?? '?'} (showing ${pin.current})`)
    .join(', ');

/** Split anchors into the ones about what is shown and the rest. */
export const partitionAnchors = <A extends {coordinates?: unknown}>(anchors: readonly A[], coverages: readonly Coverage[]) => {
  const active: A[] = [];
  const hidden: {anchor: A; why: string}[] = [];
  for (const anchor of anchors) {
    const match = inView(anchor.coordinates, coverages);
    if (match.satisfied) active.push(anchor);
    else hidden.push({anchor, why: whyNot(match.pins)});
  }
  return {active, hidden};
};

/** Every place of a dataset the layers show, one per channel; an axis shown whole is left open. */
export const recordingPlaces = (
  coverages: readonly Coverage[],
  named: {axis: string; names: ChannelNames} | null,
): RecordedPosition<null>[] => {
  const places = new Map<string, RecordedPosition<null>>();
  for (const {fixed} of coverages) {
    let positions: Record<string, number>[] = [{}];
    for (const [axis, indices] of fixed) positions = positions.flatMap(at => [...indices].map(index => ({...at, [axis]: index})));
    for (const at of positions) {
      const channel = named ? (at[named.axis] ?? null) : null;
      places.set(JSON.stringify(Object.entries(at).sort()), {
        reading: null,
        // Without names, what tells the layers of a lens apart is an axis called c.
        channel: channel ?? at.c ?? null,
        label: channel === null ? null : named?.names.get(channel),
        at,
      });
    }
  }
  return [...places.values()].sort((a, b) => (a.channel ?? 0) - (b.channel ?? 0));
};

/** The same as one thing looked at: along each axis every index some layer reads. */
export const recordingView = (coverages: readonly Coverage[]): InView => {
  const only = new Map<string, Set<number>>();
  for (const {fixed} of coverages) {
    for (const [axis, indices] of fixed) only.set(axis, new Set([...(only.get(axis) ?? []), ...indices]));
  }
  return Object.fromEntries([...only].map(([axis, indices]) => [axis, {only: [...indices].sort((a, b) => a - b)}]));
};
