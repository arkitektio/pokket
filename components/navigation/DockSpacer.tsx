import { useDockInset } from '@/lib/dock';
import * as React from 'react';
import { View } from 'react-native';

/** The room a scrolling page leaves at its end for the floating dock: put it last in the scroll. */
export function DockSpacer({ extra = 0 }: { extra?: number }) {
  const inset = useDockInset();
  return <View pointerEvents="none" style={{ height: inset + extra }} />;
}
