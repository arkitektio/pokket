import { PickerSheet } from '@/components/bank/PickerSheet';
import { DatePicker } from '@/components/ports/fields/DateField';
import { Text } from '@/components/ui/text';
import { inAnHour, isAhead, tomorrowMorning, whenLabel, type RunWhen } from '@/lib/rekuest/assign/when';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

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

/**
 * When the run starts, after orkestrator's plan dialog: now, or held back
 * until a time (a planned task, which reminds before it starts). A time
 * that has passed is no plan, so it is not offered.
 */
export function RunWhenRow({ when, onChange }: { when: RunWhen; onChange: (when: RunWhen) => void }) {
  const [picking, setPicking] = React.useState(false);
  const now = new Date();
  const later = when.kind === 'later' ? when.at : null;
  const preset = (at: Date) => later?.getTime() === at.getTime();
  const hour = inAnHour(now);
  const morning = tomorrowMorning(now);
  const custom = later && !preset(hour) && !preset(morning);

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-foreground">When</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="Now" chosen={when.kind === 'now'} onPress={() => onChange({ kind: 'now' })} />
        <Chip label="In an hour" chosen={preset(hour)} onPress={() => onChange({ kind: 'later', at: hour })} />
        <Chip label="Tomorrow 9:00" chosen={preset(morning)} onPress={() => onChange({ kind: 'later', at: morning })} />
        <Chip label={custom && later ? whenLabel(later, now) : 'Pick a time…'} chosen={!!custom} onPress={() => setPicking(true)} />
      </ScrollView>
      {later ? <Text className="text-xs text-muted-foreground">It is planned now and starts {whenLabel(later, now)}.</Text> : null}
      <PickerSheet visible={picking} title="Start at" onClose={() => setPicking(false)}>
        <DatePicker
          initial={later ?? hour}
          clearable={false}
          onDone={(at) => {
            setPicking(false);
            if (at && isAhead(at, new Date())) onChange({ kind: 'later', at });
          }}
        />
      </PickerSheet>
    </View>
  );
}
