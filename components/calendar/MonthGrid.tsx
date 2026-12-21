import { Text } from '@/components/ui/text';
import { WEEKDAY_SHORT, sameDay } from '@/lib/rekuest/calendar/scheduleTime';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/**
 * The month (or one week) as a grid of days, after orkestrator's MonthGrid:
 * Monday first, the neighbours' days faint, today ringed, the picked day
 * filled. A day says how much is on it as a number, not as dots; a tap picks
 * it, and the day's list below shows what is on it.
 */
export function MonthGrid({
  days,
  month,
  selected,
  counts,
  runs,
  onSelect,
}: {
  days: readonly Date[];
  /** The month on show: days outside it are faint. Null for a week. */
  month: Date | null;
  selected: Date;
  /** What is planned on each day, by `toDateString`. */
  counts: ReadonlyMap<string, number>;
  /** What people started each day, by `toDateString`; absent when runs are hidden. */
  runs?: ReadonlyMap<string, number>;
  onSelect: (day: Date) => void;
}) {
  const today = new Date();
  const weeks: Date[][] = [];
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7));

  return (
    <View className="px-2">
      <View className="flex-row">
        {WEEKDAY_SHORT.map((name) => (
          <Text key={name} className="flex-1 py-1 text-center text-[11px] font-medium uppercase text-muted-foreground">
            {name}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]!.toDateString()} className="flex-row">
          {week.map((day) => {
            const key = day.toDateString();
            const count = counts.get(key) ?? 0;
            const ran = runs?.get(key) ?? 0;
            const picked = sameDay(day, selected);
            const isToday = sameDay(day, today);
            const outside = month != null && day.getMonth() !== month.getMonth();
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: picked }}
                accessibilityLabel={`${day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${count ? `, ${count} planned` : ''}`}
                onPress={() => onSelect(day)}
                className="flex-1 items-center py-1"
              >
                <View
                  className={cn(
                    'h-9 w-9 items-center justify-center rounded-full',
                    picked ? 'bg-primary' : isToday ? 'border border-primary' : '',
                  )}
                >
                  <Text
                    className={cn(
                      'text-sm tabular-nums',
                      picked ? 'font-semibold text-primary-foreground' : outside ? 'text-muted-foreground/50' : 'text-foreground',
                      isToday && !picked && 'font-semibold text-primary',
                    )}
                  >
                    {day.getDate()}
                  </Text>
                </View>
                <Text
                  className={cn('h-4 text-[10px] tabular-nums', outside ? 'text-muted-foreground/50' : 'text-muted-foreground')}
                  numberOfLines={1}
                >
                  {count ? String(count) : ''}
                  {count && ran ? ' · ' : ''}
                  {ran ? `▸${ran}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
