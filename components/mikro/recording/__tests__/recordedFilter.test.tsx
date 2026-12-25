import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/lib/mikro/funcs', () => ({}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@rn-primitives/slot', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Pressable, Text, View };
});

/* eslint-disable import/first */
import { RecordedRows } from '@/components/mikro/recording/RecordedFilter';
import { readFilter, type RecordedSought } from '@/lib/mikro/recording/recordedSought';
/* eslint-enable import/first */

describe('the recorded filter', () => {
  it('adds a part, says what it was set to, and asks for it', async () => {
    let now: RecordedSought = [];
    function Host() {
      const [value, setValue] = React.useState<RecordedSought>([]);
      React.useEffect(() => {
        now = value;
      });
      return <RecordedRows value={value} onChange={setValue} />;
    }
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<Host />);
    });
    // Nothing asked yet: it opens on the parts there are.
    const laser = renderer.root.findAll((node) => node.props.title === 'Laser' && !!node.props.onPress)[0];
    await act(async () => laser.props.onPress());
    const wavelength = renderer.root.findAllByType(TextInput).find((input) => input.props.accessibilityLabel === 'Wavelength')!;
    await act(async () => wavelength.props.onChangeText('561'));
    expect(readFilter(now)).toEqual({ parts: [{ kind: 'LASER', wavelength: { min: '556 nm', max: '566 nm' } }] });
    const not = renderer.root.findAll((node) => node.props.label === 'Not used' && !!node.props.onPress)[0];
    await act(async () => not.props.onPress());
    expect(readFilter(now)).toEqual({ without: [{ kind: 'LASER', wavelength: { min: '556 nm', max: '566 nm' } }] });
    const drop = renderer.root.findAll((node) => node.props.accessibilityLabel === 'Drop Laser' && !!node.props.onPress)[0];
    await act(async () => drop.props.onPress());
    expect(readFilter(now)).toBeUndefined();
  });
});
