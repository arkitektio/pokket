import { Text } from '@/components/ui/text';
import { BAR_END, BAR_MAX, useDockArrangement } from '@/lib/dockArrangement';
import { selectHaptic, SPRING_SLIDE, tapHaptic } from '@/lib/motion';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { GripVertical } from 'lucide-react-native';
import * as React from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DockEntry } from './PageActions';

const ROW = 56;

type Positions = Record<string, number>;

const positionsOf = (keys: string[]): Positions => Object.fromEntries(keys.map((key, index) => [key, index]));

/** The keys in the order the positions put them. */
const orderOf = (positions: Positions) => Object.keys(positions).sort((p, q) => positions[p] - positions[q]);

/**
 * One entry (or the line where the row ends): hold it, then drag it to its
 * place; the others make way as it passes them.
 */
function Item({
  id,
  count,
  positions,
  active,
  onDrop,
  children,
}: {
  id: string;
  count: number;
  positions: SharedValue<Positions>;
  active: SharedValue<string | null>;
  onDrop: (positions: Positions) => void;
  children: React.ReactNode;
}) {
  const top = useSharedValue((positions.get()[id] ?? 0) * ROW);
  const start = useSharedValue(0);

  useAnimatedReaction(
    () => positions.get()[id],
    (index, previous) => {
      if (index === previous || index === undefined || active.get() === id) return;
      top.set(withSpring(index * ROW, SPRING_SLIDE));
    },
  );

  const drag = Gesture.Pan()
    .activateAfterLongPress(200)
    .onStart(() => {
      active.set(id);
      start.set(top.get());
      runOnJS(tapHaptic)();
    })
    .onUpdate((event) => {
      const y = Math.min(Math.max(start.get() + event.translationY, 0), (count - 1) * ROW);
      top.set(y);
      const now = positions.get();
      const from = now[id];
      const to = Math.round(y / ROW);
      if (to === from) return;
      const next: Positions = {};
      for (const other of Object.keys(now)) {
        const at = now[other];
        if (other === id) next[other] = to;
        else if (from < to && at > from && at <= to) next[other] = at - 1;
        else if (from > to && at >= to && at < from) next[other] = at + 1;
        else next[other] = at;
      }
      positions.set(next);
      runOnJS(selectHaptic)();
    })
    .onFinalize(() => {
      if (active.get() !== id) return;
      top.set(withSpring(positions.get()[id] * ROW, SPRING_SLIDE));
      active.set(null);
      runOnJS(onDrop)(positions.get());
    });

  const style = useAnimatedStyle(() => {
    const held = active.get() === id;
    return {
      top: top.get(),
      zIndex: held ? 10 : 0,
      transform: [{ scale: withTiming(held ? 1.03 : 1, { duration: 140 }) }],
      shadowOpacity: withTiming(held ? 0.35 : 0, { duration: 140 }),
      elevation: held ? 8 : 0,
    };
  });

  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, height: ROW, padding: 3, shadowColor: '#000', shadowRadius: 12 }, style]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Arrange the dock for this kind of page (every thread, every task, not just
 * this one): hold an action and drag it above the line to put it in the row
 * beside Back (up to three), or below it into the tray, in the order you want.
 * `withBar` false: a page whose row is search, where only the tray's order is yours.
 */
export function ArrangeDock({
  visible,
  kind,
  entries,
  rowCount,
  withBar,
  onClose,
}: {
  visible: boolean;
  kind: string;
  entries: DockEntry[];
  rowCount: number;
  withBar: boolean;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const setArrangement = useDockArrangement((state) => state.setArrangement);
  const keys = React.useMemo(() => {
    const own = entries.map((entry) => entry.key);
    return withBar ? [...own.slice(0, rowCount), BAR_END, ...own.slice(rowCount)] : own;
  }, [entries, rowCount, withBar]);
  const positions = useSharedValue<Positions>(positionsOf(keys));
  const active = useSharedValue<string | null>(null);
  const [dragging, setDragging] = React.useState(false);

  // Opened afresh: from the dock as it is.
  React.useEffect(() => {
    if (visible) positions.set(positionsOf(keys));
  }, [visible, keys, positions]);

  useAnimatedReaction(
    () => active.get() !== null,
    (held, was) => {
      if (held !== was) runOnJS(setDragging)(held);
    },
  );

  const onDrop = React.useCallback(
    (dropped: Positions) => {
      let order = orderOf(dropped);
      const end = order.indexOf(BAR_END);
      // The row has room for three: what is dropped beyond goes to the top of the tray.
      if (end > BAR_MAX) order = [...order.slice(0, BAR_MAX), BAR_END, ...order.slice(BAR_MAX, end), ...order.slice(end + 1)];
      if (end > BAR_MAX) positions.set(positionsOf(order));
      // What other objects of this kind offer and this one does not keeps its place behind.
      const stored = useDockArrangement.getState().byKind[kind] ?? [];
      setArrangement(kind, [...order, ...stored.filter((key) => !order.includes(key))]);
    },
    [kind, positions, setArrangement],
  );

  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable className="flex-1 bg-black/40" onPress={onClose} />
        <View style={{ paddingBottom: insets.bottom + 12, maxHeight: '80%' }} className="rounded-t-3xl border-t border-border bg-background">
          <View className="items-center pb-1 pt-2.5">
            <View className="h-1 w-10 rounded-full bg-muted-foreground/30" />
          </View>
          <View className="flex-row items-center px-5 pb-2 pt-2">
            <View className="flex-1">
              <Text className="text-lg font-semibold text-foreground">Arrange the dock</Text>
              <Text className="text-sm text-muted-foreground">
                {withBar ? 'For every page like this one. Hold an action, drag it above the line to put it in the bar.' : 'For every page like this one. Hold an action, drag it to its place.'}
              </Text>
            </View>
          </View>
          <View className="flex-row justify-end gap-4 px-5 pb-2">
            <Pressable
              onPress={() => {
                setArrangement(kind, null);
                onClose();
              }}
              hitSlop={8}
              accessibilityRole="button"
              className="justify-center active:opacity-60"
            >
              <Text className="text-sm text-muted-foreground">Reset</Text>
            </Pressable>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" className="rounded-full bg-primary px-4 py-1.5 active:opacity-80">
              <Text className="text-sm font-semibold text-primary-foreground">Done</Text>
            </Pressable>
          </View>
          <ScrollView scrollEnabled={!dragging} contentContainerClassName="px-3 pb-2">
            {withBar ? <Text className="px-2 pb-1 text-xs font-semibold uppercase text-muted-foreground">In the bar · up to {BAR_MAX}</Text> : null}
            <View style={{ height: keys.length * ROW }}>
              {keys.map((key) => {
                if (key === BAR_END) {
                  return (
                    <Item key={key} id={key} count={keys.length} positions={positions} active={active} onDrop={onDrop}>
                      <View className="flex-1 flex-row items-center gap-2 px-2">
                        <View className="h-px flex-1 bg-border" />
                        <Text className="text-xs font-semibold uppercase text-muted-foreground">In the tray</Text>
                        <View className="h-px flex-1 bg-border" />
                      </View>
                    </Item>
                  );
                }
                const entry = byKey.get(key);
                if (!entry) return null;
                return (
                  <Item key={key} id={key} count={keys.length} positions={positions} active={active} onDrop={onDrop}>
                    <View className="flex-1 flex-row items-center gap-3 rounded-2xl border border-border bg-card px-3">
                      <View className={`h-8 w-8 items-center justify-center rounded-full ${entry.primary ? 'bg-primary' : 'bg-primary/10'}`}>
                        {entry.icon
                          ? React.createElement(entry.icon, {
                              size: 16,
                              color: entry.primary ? colors.primaryForeground : entry.destructive ? colors.destructive : colors.primary,
                            })
                          : null}
                      </View>
                      <Text numberOfLines={1} className={`flex-1 text-base ${entry.destructive ? 'text-destructive' : 'text-foreground'}`}>
                        {entry.label}
                      </Text>
                      <GripVertical size={20} color={colors.mutedForeground} />
                    </View>
                  </Item>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
