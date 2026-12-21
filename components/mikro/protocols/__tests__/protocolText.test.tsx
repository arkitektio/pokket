import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { shownTexts } from '@/components/blok/testing';
import { ProtocolText } from '../ProtocolText';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('sonner-native', () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));


const document = [
  { type: 'h1', title: true, children: [{ text: 'Slice a brain' }] },
  { type: 'p', listStyleType: 'decimal', indent: 1, children: [{ text: 'Take ' }, { type: 'role', role: 'brain', children: [{ text: '' }] }] },
  { type: 'p', listStyleType: 'decimal', indent: 1, children: [{ text: 'Cut at ' }, { type: 'parameter', parameter: 'thickness', children: [{ text: '' }] }] },
];

describe('ProtocolText', () => {
  it('reads the steps without the title, badges inline, numbered', async () => {
    const press = jest.fn();
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ProtocolText
          document={document}
          role={(key) => ({ label: key === 'brain' ? 'Brain 7' : key, done: true, onPress: press })}
          parameter={(key) => ({ label: key })}
        />,
      );
    });
    const texts = shownTexts(renderer.root).join('|');
    expect(texts).not.toContain('Slice a brain');
    expect(texts).toContain('1.');
    expect(texts).toContain('2.');
    expect(texts).toContain('Brain 7');
    expect(texts).toContain('#thickness');
    const badge = renderer.root.findAll((node) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'button');
    expect(badge.length).toBeGreaterThan(0);
    await act(async () => badge[0].props.onPress());
    expect(press).toHaveBeenCalled();
  });
});
