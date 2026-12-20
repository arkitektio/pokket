import * as React from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import type { Box } from '@/lib/mikro/graph/phoneLayout';
import { SPRING_SLIDE } from '@/lib/motion';

const MIN_SCALE = 0.35;
const MAX_SCALE = 2;
/** How far under the top a centred tile stands. */
const FOCUS_TOP = 72;

/**
 * A picture larger than the screen, to move about: one finger pans, two
 * pinch. Everything in it is laid out beforehand, on the JS thread, inside
 * `bounds`; the gestures only move one transform. `focus` is the box brought
 * to the middle, near the top, whenever `focusKey` changes.
 */
export function GraphCanvas({
  bounds,
  focus,
  focusKey,
  children,
}: {
  bounds: Box;
  focus: Box | null;
  focusKey: string;
  children: React.ReactNode;
}) {
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const start = useSharedValue({ x: 0, y: 0, scale: 1 });

  React.useEffect(() => {
    if (!size) return;
    const target = focus ?? bounds;
    // Content coordinates start at the bounds' corner.
    const cx = target.x - bounds.x + target.width / 2;
    const cy = target.y - bounds.y;
    x.set(withSpring(size.width / 2 - cx * scale.get(), SPRING_SLIDE));
    y.set(withSpring(FOCUS_TOP - cy * scale.get(), SPRING_SLIDE));
    // Only when the focus moves, not on every new picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, focusKey]);

  const pan = Gesture.Pan()
    .minDistance(6)
    .averageTouches(true)
    .onStart(() => {
      start.set({ x: x.get(), y: y.get(), scale: scale.get() });
    })
    .onUpdate((event) => {
      const from = start.get();
      x.set(from.x + event.translationX);
      y.set(from.y + event.translationY);
    });

  const pinch = Gesture.Pinch()
    .onStart(() => {
      start.set({ x: x.get(), y: y.get(), scale: scale.get() });
    })
    .onUpdate((event) => {
      const from = start.get();
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, from.scale * event.scale));
      // The point under the fingers stays under them.
      const ratio = next / from.scale;
      scale.set(next);
      x.set(event.focalX - (event.focalX - from.x) * ratio);
      y.set(event.focalY - (event.focalY - from.y) * ratio);
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((had) => (had && had.width === width && had.height === height ? had : { width, height }));
  };

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pan, pinch)}>
      <View className="flex-1 overflow-hidden" onLayout={onLayout} collapsable={false}>
        <Animated.View
          style={[{ position: 'absolute', left: 0, top: 0, width: bounds.width, height: bounds.height, transformOrigin: 'left top' }, style]}
        >
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
