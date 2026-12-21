import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { DatePicker } from '@/components/ports/fields/DateField';
import { Text } from '@/components/ui/text';
import { usePlannableAgentsQuery } from '@/lib/rekuest/api/graphql';
import { whenLabel } from '@/lib/rekuest/assign/when';
import { REMIND_CHOICES, isPerson, plannable } from '@/lib/rekuest/calendar/items';
import { planRoute } from '@/lib/rekuest/calendar/planRoute';
import { MINUTE_MS } from '@/lib/rekuest/calendar/scheduleTime';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { cn } from '@/lib/utils';
import { AppWindow, CalendarClock, ChevronLeft, ChevronRight, User } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

type For = 'person' | 'app';

const LENGTHS = [15, 30, 60, 90, 120, 240];

const lengthLabel = (minutes: number) => (minutes < 60 ? `${minutes} min` : minutes % 60 ? `${(minutes / 60).toFixed(1)} h` : `${minutes / 60} h`);

const Chip = ({ label, chosen, onPress }: { label: string; chosen: boolean; onPress: () => void }) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ selected: chosen }}
    onPress={onPress}
    className={cn('rounded-full border px-3 py-1.5', chosen ? 'border-primary bg-primary' : 'border-border bg-background')}
  >
    <Text className={cn('text-sm', chosen ? 'text-primary-foreground' : 'text-foreground')}>{label}</Text>
  </Pressable>
);

const Label = ({ children }: { children: React.ReactNode }) => (
  <Text className="px-3 pb-1 pt-3 text-xs font-semibold uppercase text-muted-foreground">{children}</Text>
);

/**
 * Plan a task on the calendar, after orkestrator's PlanDialog: when and for
 * how long, then a task for a person or for an app, then which one, then
 * what of theirs. The implementation's page follows with the time filled
 * in, for the arguments; the task waits until its time.
 */
function PlanBody({
  start: initial,
  minutes: initialMinutes,
  agent: initialAgent,
  onClose,
}: {
  start: Date;
  minutes: number;
  agent?: string;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  const { data, loading } = usePlannableAgentsQuery({ fetchPolicy: 'cache-and-network' });
  const [start, setStart] = React.useState(initial);
  const [picking, setPicking] = React.useState(false);
  const [minutes, setMinutes] = React.useState(initialMinutes);
  const [remind, setRemind] = React.useState<number | null>(null);
  const [forWhom, setForWhom] = React.useState<For | null>(null);
  const [agent, setAgent] = React.useState<string | undefined>(initialAgent);
  const [filter, setFilter] = React.useState('');

  // A blocked agent takes no work, and one without actions has nothing to plan.
  const agents = React.useMemo(
    () => plannable(data).filter((candidate) => !candidate.blocked && candidate.implementations.length > 0),
    [data],
  );
  const chosen = agents.find((candidate) => candidate.id === agent);
  const side = forWhom ? agents.filter((candidate) => isPerson(candidate) === (forWhom === 'person')) : [];
  const needle = filter.trim().toLowerCase();
  const shown = needle ? side.filter((candidate) => `${candidate.name} ${candidate.user?.sub ?? ''}`.toLowerCase().includes(needle)) : side;
  // A plan waits for its time, so it cannot start in the past (a minute's grace for the time it took to pick).
  const passed = start.getTime() < new Date().getTime() - MINUTE_MS;

  if (picking)
    return (
      <DatePicker
        initial={start}
        clearable={false}
        onDone={(at) => {
          setPicking(false);
          if (at) setStart(at);
        }}
      />
    );

  const plan = (implementation: string) => {
    if (passed) return;
    onClose();
    showPage(planRoute(implementation, start, minutes, remind));
  };
  const back = () => {
    setFilter('');
    if (chosen) setAgent(undefined);
    else setForWhom(null);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
      <PickerRow
        leading={<CalendarClock size={20} color={passed ? colors.destructive : colors.primary} />}
        title={whenLabel(start, new Date())}
        detail={passed ? 'That time has passed: pick a later one.' : 'Tap to change when'}
        tone={passed ? 'destructive' : undefined}
        onPress={() => setPicking(true)}
      />
      <Label>How long</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
        {[...new Set([...LENGTHS, minutes])].sort((a, b) => a - b).map((length) => (
          <Chip key={length} label={lengthLabel(length)} chosen={length === minutes} onPress={() => setMinutes(length)} />
        ))}
      </ScrollView>
      <Label>Remind before</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
        {REMIND_CHOICES.map((choice) => (
          <Chip key={String(choice.value)} label={choice.label} chosen={choice.value === remind} onPress={() => setRemind(choice.value)} />
        ))}
      </ScrollView>

      {forWhom || chosen ? (
        <Pressable onPress={back} hitSlop={8} className="mt-3 flex-row items-center gap-1 px-3 py-1 active:opacity-70">
          <ChevronLeft size={16} color={colors.mutedForeground} />
          <Text className="text-sm text-muted-foreground">
            {chosen ? (isPerson(chosen) ? 'Other people' : 'Other apps') : 'A person or an app'}
          </Text>
        </Pressable>
      ) : null}

      <View className={cn(passed && 'opacity-50')} pointerEvents={passed ? 'none' : 'auto'}>
        {chosen ? (
          <>
            <Label>What should {chosen.name} do?</Label>
            {chosen.implementations.map((implementation) => (
              <PickerRow
                key={implementation.id}
                title={implementation.action.name}
                detail={implementation.action.description}
                leading={<ChevronRight size={18} color={colors.mutedForeground} />}
                onPress={() => plan(implementation.id)}
              />
            ))}
          </>
        ) : forWhom ? (
          <>
            <Label>{forWhom === 'person' ? 'Who?' : 'Which app?'}</Label>
            {side.length > 6 ? (
              <View className="px-3">
                <PickerSearch value={filter} onChangeText={setFilter} placeholder={forWhom === 'person' ? 'Find someone…' : 'Find an app…'} />
              </View>
            ) : null}
            {shown.map((candidate) => (
              <PickerRow
                key={candidate.id}
                leading={
                  isPerson(candidate) ? (
                    <User size={20} color={colors.primary} />
                  ) : (
                    <AppWindow size={20} color={candidate.active ? colors.primary : colors.mutedForeground} />
                  )
                }
                title={candidate.name}
                detail={`${candidate.implementations.length} ${candidate.implementations.length === 1 ? 'thing' : 'things'} to do${forWhom === 'app' && !candidate.active ? ' · offline now' : ''}`}
                onPress={() => {
                  setFilter('');
                  setAgent(candidate.id);
                }}
              />
            ))}
            {data && side.length === 0 ? (
              <Text className="px-3 py-2 text-sm text-muted-foreground">
                {forWhom === 'person' ? 'Nobody yet: people appear once they have opened their inbox.' : 'No app with actions is registered.'}
              </Text>
            ) : null}
            {!data && loading ? <Text className="px-3 py-2 text-sm text-muted-foreground">Loading…</Text> : null}
          </>
        ) : (
          <>
            <Label>For</Label>
            <PickerRow
              leading={<User size={20} color={colors.primary} />}
              title="A task for a person"
              detail="Someone in the lab does it: it lands in their inbox when it is due"
              onPress={() => setForWhom('person')}
            />
            <PickerRow
              leading={<AppWindow size={20} color={colors.primary} />}
              title="A task for an app"
              detail="An app runs it when it is due (it may be offline now)"
              onPress={() => setForWhom('app')}
            />
          </>
        )}
      </View>
    </ScrollView>
  );
}

/** The Plan sheet: its body starts afresh at each showing, from the picked time. */
export function PlanSheet({
  visible,
  start,
  minutes = 60,
  agent,
  onClose,
}: {
  visible: boolean;
  start: Date;
  minutes?: number;
  /** The one agent the filters name, if they name one. */
  agent?: string;
  onClose: () => void;
}) {
  return (
    <PickerSheet visible={visible} title="Plan" onClose={onClose}>
      <PlanBody start={start} minutes={minutes} agent={agent} onClose={onClose} />
    </PickerSheet>
  );
}
