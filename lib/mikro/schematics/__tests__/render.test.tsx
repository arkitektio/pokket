import {describe, expect, it, jest} from '@jest/globals';
import * as React from 'react';
import {Path, Text as SvgText} from 'react-native-svg';
import {act, create, type ReactTestInstance, type ReactTestRenderer} from 'react-test-renderer';

jest.mock('@/lib/mikro/recording/useRecording', () => ({ useRecordingAt: () => [], useDatasetRecording: () => ({ recorded: undefined, loading: false }) }));
jest.mock('@/lib/mikro/funcs', () => ({}));
jest.mock('sonner-native', () => ({toast: {info: jest.fn(), error: jest.fn(), success: jest.fn()}}));
jest.mock('expo-clipboard', () => ({setStringAsync: jest.fn(async () => true)}));
jest.mock('@rn-primitives/slot', () => {
  const {Pressable, Text, View} = jest.requireActual<typeof import('react-native')>('react-native');
  return {Pressable, Text, View};
});

/* eslint-disable import/first */
import {CT_SPIRAL, MR_DWI, RIG_VOLTAGE_CLAMP} from '../fixtures';
import {CtSchematic, RigSchematic} from '../HardwareSchematics';
import {brightfield, confocal, widefield} from '../lightpath/lightPath.fixtures';
import {fromGraph} from '../lightpath/lightPathModel';
import {LightPathSchematic} from '../lightpath/LightPathSchematic';
import {MrSchematic} from '../MrSchematic';
import {AnchorCard} from '@/lib/mikro/viewer/AnchorSheet';
import type {PanelAnchorFragment} from '@/lib/mikro/api/graphql';
/* eslint-enable import/first */

const draw = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  return renderer;
};

const svgText = (renderer: ReactTestRenderer) => renderer.root.findAllByType(SvgText).map(node => String(node.props.children));

/** The tap targets, once each (a Pressable renders through several components carrying its props). */
const targets = (renderer: ReactTestRenderer) => {
  const seen = new Map<string, ReactTestInstance>();
  for (const node of renderer.root.findAll(node => typeof node.props.onPress === 'function' && typeof node.props.accessibilityLabel === 'string')) {
    if (!seen.has(node.props.accessibilityLabel)) seen.set(node.props.accessibilityLabel, node);
  }
  return seen;
};

const textOf = (node: ReactTestInstance): string =>
  node.children.map(child => (typeof child === 'string' ? child : textOf(child))).join('');

describe('the light path drawing', () => {
  it.each([
    ['widefield', widefield],
    ['confocal', confocal],
    ['brightfield', brightfield],
  ])('labels every element of %s and gives each a tap target', async (_name, graph) => {
    const renderer = await draw(<LightPathSchematic path={fromGraph(graph)} />);
    const labels = svgText(renderer);
    for (const element of graph.elements) expect(labels.some(label => element.label.startsWith(label.replace('…', '')))).toBe(true);
    for (const element of graph.elements) expect(targets(renderer).has(element.label)).toBe(true);
  });

  it('draws in pixel units, so strokes stay thin whatever the scene size', async () => {
    const renderer = await draw(<LightPathSchematic path={fromGraph(confocal)} />);
    const widths = renderer.root.findAllByType(Path).map(node => node.props.strokeWidth as number | undefined);
    expect(widths.every(width => width === undefined || width <= 5)).toBe(true);
  });

  it("shows a tapped element's card under the picture", async () => {
    const renderer = await draw(<LightPathSchematic path={fromGraph(widefield)} />);
    const label = widefield.elements[0].label;
    const before = textOf(renderer.root);
    await act(async () => targets(renderer).get(label)!.props.onPress());
    // The card names the element and its kind ("Laser 488 · Laser").
    expect(textOf(renderer.root).length).toBeGreaterThan(before.length);
    expect(textOf(renderer.root)).toContain(label);
  });
});

describe('the hardware drawings', () => {
  it.each([
    ['rig', <RigSchematic key="rig" state={RIG_VOLTAGE_CLAMP} />],
    ['MR', <MrSchematic key="mr" state={MR_DWI} />],
    ['CT', <CtSchematic key="ct" state={CT_SPIRAL} />],
  ])('draws the %s with labels and names no unresolved colour', async (_name, element) => {
    const renderer = await draw(element);
    expect(svgText(renderer).length).toBeGreaterThan(0);
    const paints = renderer.root.findAllByType(Path).flatMap(node => [node.props.fill, node.props.stroke]);
    expect(paints.filter(paint => paint === 'energy' || paint === 'warm' || paint === 'cool' || paint === 'currentColor' || String(paint).startsWith('var('))).toEqual([]);
  });
});

describe("the Info sheet's anchor card", () => {
  it('draws the light path and the scanners an anchor carries', async () => {
    const instrument = {id: 'i', name: 'Stand', ref: 'stand'};
    const anchor = {
      id: 'a',
      coordinates: {},
      lightPath: {id: 'm', path: confocal, instrument, state: {elements: [], beams: []}},
      microscope: {id: 'm', instrument, state: {stage: null, focus: null, temperature: null, humidity: null, co2: null, devices: []}},
      rig: {id: 'r', instrument, state: {...RIG_VOLTAGE_CLAMP, devices: []}},
      mr: {id: 'mr', instrument, state: {...MR_DWI, devices: []}},
      ct: {id: 'ct', instrument, state: {...CT_SPIRAL, devices: []}},
      phasorCalibrations: [],
      phasorHistograms: [],
    } as unknown as PanelAnchorFragment;
    const renderer = await draw(<AnchorCard anchor={anchor} />);
    const text = textOf(renderer.root);
    expect(text).toContain('Light path');
    // A microscope state that only names its instrument is the light path's header.
    expect(text).not.toContain('Microscope');
    expect(svgText(renderer).length).toBeGreaterThan(confocal.elements.length);
  });
});
