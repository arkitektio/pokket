import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import { AgentKind, useDependencyAgentsQuery, type DependencyAgentsQuery, type RunDependencyFragment } from '@/lib/rekuest/api/graphql';
import { automatic, togglePick, type Pin } from '@/lib/rekuest/assign/places';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { pickHint, pickLimits, withPin } from '@arkitektio/bsx/ports/dependencies/tree';
import { Box, ChevronRight, CircleSlash, Server, User, Zap } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

type Candidate = DependencyAgentsQuery['agents'][number];

const MARKS: Partial<Record<AgentKind, typeof Box>> = { [AgentKind.Thing]: Box, [AgentKind.Human]: User };

const detailOf = ({ kind, thing, app, connected }: Candidate): string => {
  if (kind === AgentKind.Thing) return thing?.label ? `thing · ${thing.label}` : 'thing';
  if (kind === AgentKind.Human) return 'person: does it by hand';
  return [app?.identifier, connected ? null : 'not connected'].filter(Boolean).join(' · ');
};

function Candidates({
  dependency,
  pins,
  onChange,
}: {
  dependency: RunDependencyFragment;
  pins: readonly Pin[];
  /** The new picks, whether that settles it, and who was touched. */
  onChange: (pins: Pin[], done: boolean, agent?: Candidate) => void;
}) {
  const colors = useThemeColors();
  const [search, setSearch] = React.useState('');
  const settled = React.useDeferredValue(search.trim());
  const { data, loading, error } = useDependencyAgentsQuery({ variables: { dependency: dependency.id, search: settled || undefined }, fetchPolicy: 'cache-and-network' });
  const pin = pins.find(({ key }) => key === dependency.key);
  const picked = pin?.mappedAgents.map(({ agent }) => agent) ?? [];
  const only = pickLimits(dependency).max === 1;
  const onlyApp = [dependency.appFilter, dependency.versionFilter].filter(Boolean).join(' ');
  const hint = [dependency.description, pickHint(dependency), onlyApp && `only ${onlyApp}`].filter(Boolean).join(' · ');
  return (
    <>
      <PickerSearch value={search} onChangeText={setSearch} placeholder={dependency.thing ? 'Search things' : 'Search apps and people'} />
      {hint ? <Text className="px-3 pb-2 text-xs text-muted-foreground">{hint}</Text> : null}
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        {dependency.autoResolvable || dependency.optional ? (
          <PickerRow
            leading={dependency.autoResolvable ? <Zap size={16} color={colors.mutedForeground} /> : <CircleSlash size={16} color={colors.mutedForeground} />}
            title={dependency.autoResolvable ? 'Automatic' : 'Nobody'}
            detail={dependency.autoResolvable ? 'Whoever fits when it runs' : 'It can run without'}
            selected={picked.length === 0}
            onPress={() => onChange(withPin(pins, dependency.key, automatic(dependency)), true)}
          />
        ) : null}
        {(data?.agents ?? []).map((agent) => {
          const Mark = MARKS[agent.kind] ?? Server;
          return (
            <PickerRow
              key={agent.id}
              leading={<Mark size={16} color={agent.connected || agent.kind === AgentKind.Thing ? colors.foreground : colors.mutedForeground} />}
              title={agent.name}
              detail={detailOf(agent)}
              selected={picked.includes(agent.id)}
              onPress={() => onChange(togglePick(pins, dependency, agent.id), only, agent)}
            />
          );
        })}
        {!data && loading ? <ActivityIndicator className="py-6" color={colors.primary} /> : null}
        {error ? <Text className="px-3 py-4 text-sm text-destructive">{error.message}</Text> : null}
        {data && data.agents.length === 0 ? <Text className="px-3 py-4 text-sm text-muted-foreground">Nobody here can do this.</Text> : null}
      </ScrollView>
    </>
  );
}

/**
 * Who a workflow works with, a row per place (orkestrator's "Runs with"): an
 * app, a thing or a person. Those rekuest may fill start out automatic, the
 * others wait for a pick.
 */
export function RunsWith({
  dependencies,
  pins,
  onChange,
}: {
  dependencies: readonly RunDependencyFragment[];
  pins: readonly Pin[];
  onChange: (pins: Pin[]) => void;
}) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState<string | null>(null);
  // What the picked ones are called: only ever read for ids picked here.
  const [names, setNames] = React.useState<Record<string, string>>({});
  const shown = dependencies.find(({ key }) => key === open);
  return (
    <>
      {dependencies.map((dependency) => {
        const picked = pins.find(({ key }) => key === dependency.key)?.mappedAgents ?? [];
        const waits = picked.length === 0 && !dependency.autoResolvable && !dependency.optional;
        const nobody = dependency.autoResolvable ? 'Automatic' : dependency.optional ? 'Nobody' : dependency.thing ? 'Pick a thing' : 'Pick who does it';
        return (
          <Pressable
            key={dependency.key}
            onPress={() => setOpen(dependency.key)}
            accessibilityRole="button"
            accessibilityLabel={`Change who is ${dependency.key}`}
            className="flex-row items-center justify-between gap-4 border-t border-border py-3 active:opacity-60"
          >
            <Text numberOfLines={1} className="shrink text-sm text-muted-foreground">
              {dependency.key}
            </Text>
            <View className="shrink flex-row items-center gap-1.5">
              <Text numberOfLines={1} className={`shrink text-right text-sm ${waits ? 'text-destructive' : 'text-primary'}`}>
                {picked.map(({ agent }) => names[agent] ?? agent).join(', ') || nobody}
              </Text>
              <ChevronRight size={16} color={colors.mutedForeground} />
            </View>
          </Pressable>
        );
      })}
      <PickerSheet visible={!!shown} title={shown?.key ?? ''} onClose={() => setOpen(null)}>
        {shown ? (
          <Candidates
            dependency={shown}
            pins={pins}
            onChange={(next, done, agent) => {
              if (agent) setNames((known) => ({ ...known, [agent.id]: agent.name }));
              onChange(next);
              if (done) setOpen(null);
            }}
          />
        ) : null}
      </PickerSheet>
    </>
  );
}
