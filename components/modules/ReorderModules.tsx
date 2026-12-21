import { Text } from "@/components/ui/text";
import { type AvailableModule } from "@/lib/modules/useAvailableModules";
import { canTurnOff, useModuleOrder } from "@/lib/modules/order";
import { NamedIcon } from "@/lib/modules/registry";
import { selectHaptic, SPRING_SLIDE, tapHaptic } from "@/lib/motion";
import { useThemeColors } from "@/lib/theme/BrandProvider";
import { GripVertical } from "lucide-react-native";
import * as React from "react";
import { Modal, Pressable, ScrollView, Switch, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ROW = 60;

type Positions = Record<string, number>;

const positionsOf = (keys: string[]): Positions =>
  Object.fromEntries(keys.map((key, index) => [key, index]));

/**
 * One module in the list: hold it, then drag it to its place. The others
 * make way as it passes them. Its switch turns it on or off (Home and
 * Settings stay on); one turned off is drawn faint.
 */
function Row({
  module,
  count,
  positions,
  active,
  onDrop,
}: {
  module: AvailableModule;
  count: number;
  positions: SharedValue<Positions>;
  active: SharedValue<string | null>;
  onDrop: (positions: Positions) => void;
}) {
  const colors = useThemeColors();
  const key = module.key;
  const setOn = useModuleOrder((state) => state.setOn);
  const top = useSharedValue((positions.value[key] ?? 0) * ROW);
  const start = useSharedValue(0);

  // Where the others are put, this one glides to; the one held follows the finger.
  useAnimatedReaction(
    () => positions.value[key],
    (index, previous) => {
      if (index === previous || index === undefined || active.value === key)
        return;
      top.set(withSpring(index * ROW, SPRING_SLIDE));
    },
  );

  const drag = Gesture.Pan()
    .activateAfterLongPress(220)
    .onStart(() => {
      active.set(key);
      start.set(top.value);
      runOnJS(tapHaptic)();
    })
    .onUpdate((event) => {
      const y = Math.min(
        Math.max(start.value + event.translationY, 0),
        (count - 1) * ROW,
      );
      top.set(y);
      const from = positions.value[key];
      const to = Math.round(y / ROW);
      if (to === from) return;
      const next: Positions = {};
      for (const other of Object.keys(positions.value)) {
        const at = positions.value[other];
        if (other === key) next[other] = to;
        else if (from < to && at > from && at <= to) next[other] = at - 1;
        else if (from > to && at >= to && at < from) next[other] = at + 1;
        else next[other] = at;
      }
      positions.set(next);
      runOnJS(selectHaptic)();
    })
    .onFinalize(() => {
      if (active.value !== key) return;
      top.set(withSpring(positions.value[key] * ROW, SPRING_SLIDE));
      active.set(null);
      runOnJS(onDrop)(positions.value);
    });

  const style = useAnimatedStyle(() => {
    const held = active.value === key;
    return {
      top: top.value,
      zIndex: held ? 10 : 0,
      transform: [{ scale: withTiming(held ? 1.03 : 1, { duration: 140 }) }],
      shadowOpacity: withTiming(held ? 0.35 : 0, { duration: 140 }),
      elevation: held ? 8 : 0,
    };
  });

  return (
    <GestureDetector gesture={drag}>
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            height: ROW,
            padding: 4,
            shadowColor: "#000",
            shadowRadius: 12,
          },
          style,
        ]}
      >
        <View className="flex-1 flex-row items-center gap-3 rounded-2xl border border-border bg-card px-3">
          <View
            className={`h-9 w-9 items-center justify-center rounded-xl bg-primary/10 ${module.on ? "" : "opacity-40"}`}
          >
            <NamedIcon name={module.icon} size={18} color={colors.primary} />
          </View>
          <Text
            numberOfLines={1}
            className={`flex-1 text-base ${module.on ? "text-foreground" : "text-muted-foreground"}`}
          >
            {module.label}
          </Text>
          {canTurnOff(key) ? (
            <Switch
              value={module.on}
              onValueChange={(on) => {
                selectHaptic();
                setOn(key, on);
              }}
              accessibilityLabel={`Show ${module.label} on Home`}
              trackColor={{ true: colors.primary, false: colors.muted }}
            />
          ) : null}
          <GripVertical size={20} color={colors.mutedForeground} />
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * From Settings: which modules there are, and in what order — on Home, in
 * its chips and among search's places. Switch one off to leave it out; hold
 * one and drag it to sort. Both are kept on the phone at once.
 */
export function ReorderModules({
  visible,
  modules,
  onClose,
}: {
  visible: boolean;
  modules: AvailableModule[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const setOrder = useModuleOrder((state) => state.setOrder);
  const reset = useModuleOrder((state) => state.reset);
  const keys = React.useMemo(() => modules.map((m) => m.key), [modules]);
  const positions = useSharedValue<Positions>(positionsOf(keys));
  const active = useSharedValue<string | null>(null);
  const [dragging, setDragging] = React.useState(false);

  // Opened afresh: from the order as it is.
  React.useEffect(() => {
    if (visible) positions.set(positionsOf(keys));
  }, [visible, keys, positions]);

  useAnimatedReaction(
    () => active.value !== null,
    (held, was) => {
      if (held !== was) runOnJS(setDragging)(held);
    },
  );

  const onDrop = React.useCallback(
    (dropped: Positions) => {
      const sorted = [...keys].sort(
        (a, b) => (dropped[a] ?? 0) - (dropped[b] ?? 0),
      );
      // Modules this organization does not have keep their place behind them.
      const stored = useModuleOrder.getState().order ?? [];
      setOrder([...sorted, ...stored.filter((key) => !sorted.includes(key))]);
    },
    [keys, setOrder],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable className="flex-1 bg-black/40" onPress={onClose} />
        <View
          style={{ paddingBottom: insets.bottom + 12, maxHeight: "80%" }}
          className="rounded-t-3xl border-t border-border bg-background"
        >
          <View className="items-center pb-1 pt-2.5">
            <View className="h-1 w-10 rounded-full bg-muted-foreground/30" />
          </View>
          <View className="flex-row items-center px-5 pb-2 pt-2">
            <View className="flex-1">
              <Text className="text-lg font-semibold text-foreground">
                Modules
              </Text>
              <Text className="text-sm text-muted-foreground">
                Switch one off to hide it. Hold one to drag it.
              </Text>
            </View>
            <Pressable
              onPress={reset}
              hitSlop={8}
              accessibilityRole="button"
              className="mr-4 active:opacity-60"
            >
              <Text className="text-sm text-muted-foreground">Reset</Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              className="rounded-full bg-primary px-4 py-1.5 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-primary-foreground">
                Done
              </Text>
            </Pressable>
          </View>
          <ScrollView
            scrollEnabled={!dragging}
            contentContainerClassName="px-3 pb-2"
          >
            <View style={{ height: modules.length * ROW }}>
              {modules.map((module) => (
                <Row
                  key={module.key}
                  module={module}
                  count={modules.length}
                  positions={positions}
                  active={active}
                  onDrop={onDrop}
                />
              ))}
            </View>
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
