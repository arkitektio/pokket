import { PRESS_SCALE, SPRING_PRESS, tapHaptic } from '@/lib/motion';
import * as React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A pressable that gives under the finger: it springs down to `PRESS_SCALE`
 * and back, on the UI thread. `haptic` adds a light tap as it is pressed.
 */
export function PressableScale({
  scaleTo = PRESS_SCALE,
  haptic = false,
  style,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, 'style'> & {
  scaleTo?: number;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      {...props}
      style={[style, animated]}
      onPressIn={(event) => {
        scale.set(withSpring(scaleTo, SPRING_PRESS));
        if (haptic) tapHaptic();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, SPRING_PRESS));
        onPressOut?.(event);
      }}
    />
  );
}
