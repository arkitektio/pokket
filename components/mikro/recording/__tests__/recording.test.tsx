import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/lib/mikro/funcs', () => ({}));
jest.mock('sonner-native', () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@rn-primitives/slot', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Pressable, Text, View };
});
jest.mock('@/lib/mikro/recording/useRecording', () => {
  const { recordingAt } = jest.requireActual<typeof import('@/lib/mikro/recording/recordingAt')>('@/lib/mikro/recording/recordingAt');
  return { useRecordingAt: (dataset: never, positions: never[]) => positions.map((position) => recordingAt(dataset, position, new Map())) };
});

/* eslint-disable import/first */
import { FlameGraph } from '@/components/mikro/recording/FlameGraph';
import { Whole } from '@/components/mikro/recording/DatasetRecording';
import { RecordedBoxes } from '@/components/mikro/recording/RecordedBoxes';
import { CodeButton } from '@/components/mikro/recording/RecordingCode';
import { momentText } from '@/lib/mikro/recording/moment';
import * as fixtures from '@/lib/mikro/recording/recorded.fixtures';
import { groupRecorded, shownAt, wholePositions } from '@/lib/mikro/recording/recordedGroups';
import { boxesOf, channelsToPick, isAbout } from '@/lib/mikro/recording/oneChannel';
import { recordingAt, type RecordedLike } from '@/lib/mikro/recording/recordingAt';
/* eslint-enable import/first */

const draw = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  return renderer;
};

const textOf = (node: ReactTestInstance): string => node.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join('');

const pressed = async (renderer: ReactTestRenderer, text: string) => {
  const [target] = renderer.root.findAll((node) => typeof node.props.onPress === 'function' && textOf(node).includes(text));
  await act(async () => target.props.onPress());
};

const datasets = Object.entries(fixtures).filter(
  (entry): entry is [string, RecordedLike] => typeof entry[1] === 'object' && entry[1] !== null && 'recording' in entry[1] && 'shape' in entry[1],
);

describe('a recording on the phone', () => {
  it('has recordings to draw', () => expect(datasets.length).toBeGreaterThan(5));

  it.each(datasets)('shows %s, every colour resolved', async (_name, dataset) => {
    const renderer = await draw(<RecordedBoxes dataset={dataset} positions={wholePositions(dataset)} />);
    expect(textOf(renderer.root)).toContain('Recorded');
    const paints = renderer.root.findAll((node) => node.props.stroke !== undefined || node.props.fill !== undefined).flatMap((node) => [node.props.fill, node.props.stroke]);
    expect(paints.filter((paint) => ['energy', 'warm', 'cool', 'currentColor'].includes(paint) || String(paint).startsWith('var('))).toEqual([]);
    const places = renderer.root.findAll((node) => typeof node.props.x === 'string' && typeof node.props.width === 'string').map((node) => [node.props.x, node.props.width].join());
    expect(places.filter((place) => place.includes('NaN') || place.includes('Infinity'))).toEqual([]);
  });

  it('says from when to when a tapped line of the timing was on', async () => {
    const dataset = fixtures.STED as RecordedLike;
    const renderer = await draw(<RecordedBoxes dataset={dataset} positions={wholePositions(dataset)} />);
    const [line] = renderer.root.findAll((node) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'button' && typeof node.props.className === 'string' && node.props.className.includes('py-0.5'));
    const before = textOf(renderer.root);
    await act(async () => line.props.onPress());
    expect(textOf(renderer.root).slice(0)).not.toBe(before);
    expect(textOf(renderer.root)).toMatch(/\d \S+ to \d/);
  });

  it('reads as code', async () => {
    const renderer = await draw(<CodeButton dataset={fixtures.CONFOCAL as RecordedLike} />);
    await pressed(renderer, 'Show as code');
    expect(textOf(renderer.root)).toMatch(/hold|loop/);
  });

  it('says where the time went, and looks into a bar', async () => {
    const flame = datasets
      .flatMap(([, dataset]) => wholePositions(dataset).flatMap(({ at }) => shownAt(dataset, at, recordingAt(dataset, at))))
      .map(({ timing }) => timing?.flame())
      .find((one) => one?.bars.some(({ below }) => below.length > 0));
    expect(flame).toBeTruthy();
    const renderer = await draw(<FlameGraph flame={flame!} names={new Map()} />);
    expect(textOf(renderer.root)).toContain('Wider took longer');
    const outer = flame!.bars.find(({ below }) => below.length > 0)!;
    const [bar] = renderer.root.findAll((node) => typeof node.props.onPress === 'function' && String(node.props.accessibilityLabel).includes(' in all'));
    await act(async () => bar.props.onPress());
    expect(textOf(renderer.root)).not.toContain('Wider took longer');
    expect(outer.total).toBeGreaterThan(0);
  });

  it('gives a moment to the millisecond', () => expect(momentText(new Date(2026, 0, 2, 3, 4, 5, 6))).toBe('2026-01-02 03:04:05.006'));

  it('tells about one channel at a time, and once what all of them share', () => {
    const several = datasets.filter(([, dataset]) => channelsToPick(wholePositions(dataset), [], null).length > 1);
    expect(several.length).toBeGreaterThan(0);
    for (const [, dataset] of several) {
      const positions = wholePositions(dataset);
      const shown = positions.map(({ at }) => shownAt(dataset, at, recordingAt(dataset, at)));
      const groups = groupRecorded(positions, shown);
      for (const { index } of channelsToPick(positions, [], null)) {
        const { own, shared } = boxesOf(groups, positions, shown, index);
        const parts = [...own, ...shared].flatMap((group) => group.parts.map(({ id }) => id));
        // Every part the channel's readings have, none left out by the grouping.
        const all = positions.flatMap(({ channel }, place) => (channel === index ? shown[place].flatMap(({ answer }) => answer.parts.map(({ id }) => id)) : []));
        expect(new Set(all).difference(new Set(parts)).size).toBe(0);
        if (shown[positions.findIndex(({ channel }) => channel === index)].length === 1) expect(own.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('shows another channel when it is picked', async () => {
    const [, dataset] = datasets.find(([, one]) => {
      const positions = wholePositions(one);
      const groups = groupRecorded(positions, positions.map(({ at }) => shownAt(one, at, recordingAt(one, at))));
      return channelsToPick(positions, [], null).length > 1 && groups.filter(({ channels }) => channels.length === 1).length > 1;
    })!;
    const renderer = await draw(<Whole dataset={dataset} />);
    const before = textOf(renderer.root);
    const chips = renderer.root.findAll((node) => typeof node.props.onPress === 'function' && /^Channel \d+$/.test(textOf(node)));
    await act(async () => chips.at(-1)!.props.onPress());
    expect(textOf(renderer.root)).not.toBe(before);
    expect(textOf(renderer.root)).not.toContain('nobody said');
  });

  it('knows which channel an anchor is about', () => {
    expect(isAbout({ coordinates: { c: 1 } }, 'c', 1)).toBe(true);
    expect(isAbout({ coordinates: { c: 1 } }, 'c', 0)).toBe(false);
    expect(isAbout({ coordinates: { t: 4 } }, 'c', 0)).toBe(true);
    const named = { axis: 'c', names: new Map([[0, 'DAPI'], [1, 'GFP']]) };
    expect(channelsToPick([], [{ coordinates: { c: 1 } }, { coordinates: { c: 0 } }, { coordinates: {} }], named)).toEqual([
      { index: 0, label: 'DAPI' },
      { index: 1, label: 'GFP' },
    ]);
  });
});
