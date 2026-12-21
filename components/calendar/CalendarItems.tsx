import { StructureDisplay } from '@/components/structures/StructureDisplay';
import { Text } from '@/components/ui/text';
import { AgentKind, type CalendarTaskFragment } from '@/lib/rekuest/api/graphql';
import { ANSWER_TEXT, type CalendarItem, type Look, clashes, lookOf, subjectOf } from '@/lib/rekuest/calendar/items';
import { clockOf, rangeText } from '@/lib/rekuest/calendar/scheduleTime';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { cn } from '@/lib/utils';
import { AlertTriangle, Check, Clock, MapPinned, PauseCircle } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** Who does it: a person by their lok name, an app by its agent's. */
export function Doer({
  agent,
  className,
}: {
  agent: { name: string; kind: AgentKind; user?: { sub: string } | null } | null | undefined;
  className?: string;
}) {
  if (!agent) return null;
  return agent.kind === AgentKind.Human && agent.user?.sub ? (
    <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="inline" className={cn('text-xs text-muted-foreground', className)} />
  ) : (
    <Text numberOfLines={1} className={cn('text-xs text-muted-foreground', className)}>
      {agent.name}
    </Text>
  );
}

const LOOK_CLASS: Record<Look, string> = {
  planned: 'border-primary bg-primary/10',
  running: 'border-sky-500 bg-sky-500/10',
  held: 'border-amber-500 bg-amber-500/10',
  done: 'border-muted-foreground/40 bg-muted/60',
  dropped: 'border-muted-foreground/40 bg-muted/40',
};

const LOOK_LABEL: Record<Look, string> = {
  planned: 'Planned',
  running: 'Due',
  held: 'Held',
  done: 'Done',
  dropped: 'Dropped',
};

const AMBER = '#f59e0b';

function Title({ task }: { task: CalendarTaskFragment }) {
  const colors = useThemeColors();
  const subject = subjectOf(task);
  const look = lookOf(task);
  const muted = look === 'done' || look === 'dropped';
  return (
    <View className="flex-row items-center gap-1.5">
      {look === 'done' ? <Check size={14} color={colors.mutedForeground} /> : null}
      {look === 'held' ? <PauseCircle size={14} color={AMBER} /> : null}
      <Text
        numberOfLines={1}
        className={cn('shrink text-sm font-medium', muted ? 'text-muted-foreground' : 'text-foreground', look === 'dropped' && 'line-through')}
      >
        {task.action.name}
      </Text>
      {subject ? (
        <View className="shrink flex-row items-center">
          <Text className="text-sm text-muted-foreground"> · </Text>
          <StructureDisplay identifier={subject.identifier} id={subject.object} variant="inline" className="shrink text-sm text-muted-foreground" />
        </View>
      ) : null}
      <View className="ml-auto flex-row items-center gap-1">
        {task.overdue ? <Clock size={14} color={colors.destructive} accessibilityLabel="Past its time and not started" /> : null}
        {task.splitAcrossRooms ? <MapPinned size={14} color={AMBER} accessibilityLabel="What it uses is in more than one room" /> : null}
        {clashes(task) ? <AlertTriangle size={14} color={AMBER} accessibilityLabel="Something it books is booked by another task then" /> : null}
      </View>
    </View>
  );
}

/**
 * One task on the picked day, after orkestrator's TaskBlock: its time down
 * the side, then what, who, and what it books. Tinted by how it stands
 * (planned in the brand, due in blue, held in amber, done faint); a tap
 * opens its task.
 */
export function TaskCard({ item, part }: { item: CalendarItem; part: { from: number; to: number } }) {
  const { task } = item;
  const look = lookOf(task);
  // Across midnight, the day's own part of it.
  const whole = part.from > 0 || part.to < 24 * 60;
  return (
    <Pressable
      onPress={() => showDetail(`/tasks/${task.id}`)}
      accessibilityLabel={`${task.action.name}, ${LOOK_LABEL[look]}, ${rangeText(item.span.start, item.span.end)}`}
      className="flex-row gap-3 px-4 py-1.5 active:opacity-70"
    >
      <View className="w-12 pt-2">
        <Text className="font-mono text-xs tabular-nums text-foreground">{whole ? clockOf(part.from) : 'All day'}</Text>
        {whole ? <Text className="font-mono text-xs tabular-nums text-muted-foreground">{clockOf(part.to)}</Text> : null}
      </View>
      <View className={cn('flex-1 gap-0.5 rounded-lg border-l-4 px-3 py-2', LOOK_CLASS[look])}>
        <Title task={task} />
        <View className="flex-row items-center gap-1.5">
          <Text className="text-xs text-muted-foreground">{LOOK_LABEL[look]}</Text>
          {task.agent ? <Text className="text-xs text-muted-foreground">·</Text> : null}
          <Doer agent={task.agent} className="shrink" />
        </View>
        {task.bookings.map((booking) => (
          <View key={booking.id} className="flex-row items-center">
            <StructureDisplay identifier={booking.identifier} id={booking.object} variant="inline" className="shrink text-xs text-muted-foreground" />
            {booking.answer && ANSWER_TEXT[booking.answer] ? (
              <Text className="text-xs italic text-muted-foreground"> · {ANSWER_TEXT[booking.answer]}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </Pressable>
  );
}
