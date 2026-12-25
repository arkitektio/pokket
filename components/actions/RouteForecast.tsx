import { Text } from '@/components/ui/text';
import { showDetail } from '@/lib/navigation';
import { useRouteForecastQuery, type RouteForecastQuery } from '@/lib/rekuest/api/graphql';
import type { Pin } from '@/lib/rekuest/assign/places';
import { useAssign } from '@/lib/rekuest/assign/useAssignAction';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { GraduationCap, Route as RouteIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

const POLL_MS = 10_000;

export type ForecastRoute = RouteForecastQuery['dependencyTree']['routes'][number];
type Teach = ForecastRoute['teach'][number];

/** What each route of a workflow will do under the picks, asked again while somebody teaches one. */
export const useRouteForecast = (implementation: { id: string } | undefined, dependencies: readonly unknown[], pins: Pin[] | undefined): readonly ForecastRoute[] => {
  // Routes are carried by who the workflow works with: none, and there is nothing to ask.
  const idle = !implementation || dependencies.length === 0;
  const { data } = useRouteForecastQuery({
    variables: { input: { implementation: implementation?.id ?? '', dependencies: pins ?? [] } },
    skip: idle,
    pollInterval: idle ? 0 : POLL_MS,
    fetchPolicy: 'network-only',
  });
  return idle ? [] : (data?.dependencyTree.routes ?? []);
};

/** Runs the mover's teaching action, which asks for the way; the route is known once that task is done. */
function TeachButton({ teach, onError }: { teach: Teach; onError: (message: string) => void }) {
  const colors = useThemeColors();
  const { run, assigning } = useAssign();
  const start = async () => {
    try {
      const task = await run(
        { implementation: teach.implementation },
        { [teach.port]: { from_slot: teach.fromSlot, to_slot: teach.toSlot, source: teach.source, target: teach.target } },
      );
      showDetail(`/tasks/${task.id}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Pressable
      onPress={() => void start()}
      disabled={assigning}
      accessibilityRole="button"
      className="flex-row items-center gap-1.5 self-start rounded-full border border-border px-3 py-1.5 active:opacity-60"
    >
      <GraduationCap size={14} color={colors.foreground} />
      <Text className="text-xs text-foreground">
        Teach {teach.source} → {teach.target}
      </Text>
    </Pressable>
  );
}

/**
 * The routes that cannot be used as things stand. A missing one (untaught, out
 * of date, out of reach) keeps the run from starting; a move along any other
 * waits until somebody sees to it.
 */
export function RouteForecast({ routes }: { routes: readonly ForecastRoute[] }) {
  const colors = useThemeColors();
  const [error, setError] = React.useState<string | null>(null);
  const unmet = routes.filter((route) => route.unmet.length > 0);
  if (unmet.length === 0) return null;
  return (
    <View className="gap-3 border-t border-border py-3">
      {unmet.map((route, index) => (
        // A workflow it calls may name a route the same.
        <View key={`${index}:${route.key}`} className="flex-row gap-2">
          <RouteIcon size={14} color={route.missing ? colors.destructive : colors.mutedForeground} style={{ marginTop: 2 }} />
          <View className="flex-1 gap-1.5">
            <Text className={`text-xs ${route.missing ? 'text-destructive' : 'text-foreground'}`}>
              {`${route.key} (${route.mover}: ${route.source} → ${route.target}${route.multi ? `, ${route.usable}/${route.total} usable` : ''}) ${route.missing ? 'is not set up' : 'will hold'}: ${route.unmet[0]}${route.unmet.length > 1 ? ` (+${route.unmet.length - 1} more)` : ''}`}
            </Text>
            {route.teach.map((teach) => (
              <TeachButton key={`${teach.mover}:${teach.fromSlot}:${teach.toSlot}`} teach={teach} onError={setError} />
            ))}
          </View>
        </View>
      ))}
      {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
    </View>
  );
}
