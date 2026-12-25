import type {InView} from '@/lib/mikro/recording/inView';
import type {ChannelNames, RecordedPosition} from '@/lib/mikro/recording/recordedGroups';
import type {ViewerLayer} from './model';
import {stepIndex, type Position} from './plan';

/**
 * What of a dataset the viewer shows right now, by its axes: orkestrator's rule
 * (scene/features/annotations/anchorVisibility.ts), for the phone's layers.
 *
 * Each drawn layer is one slab: z and t at the steppers, every other axis where
 * the lens (or the channel) pins it, an RGB layer three indices of its channel
 * axis. An axis not named here (x and y) is shown whole.
 */

export type Coverage = {
  /** Each axis read at fixed indices, and which. */
  fixed: ReadonlyMap<string, ReadonlySet<number>>;
};

export const layerCoverage = (layer: ViewerLayer, position: Position): Coverage => {
  const name = (axis: number) => layer.axisNames[axis];
  const fixed = new Map<string, Set<number>>();
  if (layer.z) fixed.set(name(layer.z.axis), new Set([stepIndex(layer.z, position.z)]));
  if (layer.t) fixed.set(name(layer.t.axis), new Set([stepIndex(layer.t, position.t)]));
  for (const [axis, index] of layer.pins) fixed.set(name(axis), new Set([index]));
  if (layer.paint.kind === 'rgb') fixed.set(name(layer.paint.channel), new Set(layer.paint.indices));
  return {fixed};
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
