import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

type Module = { key: string; label: string; icon: string; status: string; navLinks: never[] };
const module = (key: string): Module => ({ key, label: key, icon: 'home', status: 'ready', navLinks: [] });

let mockModules: Module[] = [];
jest.mock('react-native-reanimated', () => {
  const { useRef, useState } = jest.requireActual<typeof import('react')>('react');
  const { ScrollView, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const value = (initial: unknown) => ({ value: initial, get: () => initial, set: () => undefined, modify: () => undefined });
  return {
    __esModule: true,
    default: { View, ScrollView },
    interpolate: () => 0,
    scrollTo: () => undefined,
    useAnimatedReaction: () => undefined,
    useAnimatedRef: () => useRef(null),
    useAnimatedScrollHandler: () => undefined,
    useAnimatedStyle: () => ({}),
    useSharedValue: (initial: unknown) => useState(() => value(initial))[0],
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/ui/pressable-scale', () => ({ PressableScale: () => null }));
jest.mock('@/lib/modules/useAvailableModules', () => ({ useAvailableModules: () => mockModules }));
jest.mock('expo-router', () => ({ useIsFocused: () => true, usePathname: () => '/' }));
jest.mock('@/lib/navigation', () => ({ showPage: jest.fn(), switchPlace: jest.fn() }));
jest.mock('@/components/modules/ModuleViews', () => ({ hasModuleView: () => true, isModuleList: () => false, ModuleList: () => null, ModuleView: () => null }));
jest.mock('@/components/navigation/SearchPill', () => ({ SearchPill: () => null }));
jest.mock('@/components/navigation/DockSpacer', () => ({ DockSpacer: () => null }));
jest.mock('@/components/ui/aurora', () => ({ Aurora: () => null }));
jest.mock('@/lib/app/App', () => ({ Guard: { Lok: () => null } }));
jest.mock('@/lib/lok/api/graphql', () => ({ useMeQuery: () => ({}), useMyOrganizationQuery: () => ({}) }));
jest.mock('@/lib/modules/registry', () => ({ NamedIcon: () => null }));
jest.mock('../moduleActions', () => ({ MODULE_ACTIONS: {} }));
jest.mock('@/lib/motion', () => ({ enterRise: () => undefined, selectHaptic: jest.fn() }));
jest.mock('@/lib/theme/BrandProvider', () => ({ useThemeColors: () => ({}) }));

/* eslint-disable @typescript-eslint/no-require-imports -- after the mocks, on purpose */
const { ModulePager } = require('../ModulePager') as typeof import('../ModulePager');
const { goToModule, useDockStore } = require('@/lib/dock') as typeof import('@/lib/dock');
/* eslint-enable @typescript-eslint/no-require-imports */

/** Which chip is drawn as the one on show. */
const selected = (tree: ReactTestRenderer) => {
  const tabs = tree.root.findAll((node) => node.props.accessibilityRole === 'tab' && node.props.accessibilityState?.selected);
  return tabs[0]?.findAll((node) => typeof node.props.children === 'string')[0]?.props.children;
};

const show = () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ModulePager />);
  });
  return tree;
};

describe('Home’s pager', () => {
  beforeEach(() => {
    mockModules = ['bank', 'mikro', 'tasks'].map(module);
    useDockStore.setState({ shownKey: 'mikro', moduleAsked: null });
  });

  it('stays on its module when one before it is turned off', () => {
    const tree = show();
    expect(selected(tree)).toBe('mikro');
    mockModules = ['mikro', 'tasks'].map(module);
    act(() => tree.update(<ModulePager />));
    expect(selected(tree)).toBe('mikro');
    expect(useDockStore.getState().shownKey).toBe('mikro');
  });

  it('goes to its first page when the module on show is turned off', () => {
    const tree = show();
    mockModules = ['bank', 'tasks'].map(module);
    act(() => tree.update(<ModulePager />));
    expect(selected(tree)).toBe('Home');
    expect(useDockStore.getState().shownKey).toBeNull();
  });

  it('goes to its first page when asked for a module that is off', () => {
    const tree = show();
    act(() => goToModule('mail'));
    expect(selected(tree)).toBe('Home');
    expect(useDockStore.getState().shownKey).toBeNull();
  });
});
