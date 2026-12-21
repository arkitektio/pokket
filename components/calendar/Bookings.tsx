import { StructureDisplay } from '@/components/structures/StructureDisplay';
import { TaskStatusIcon } from '@/components/tasks/status';
import { Text } from '@/components/ui/text';
import {
  type CalendarRunFragment,
  MyBookingsDocument,
  useAnswerBookingMutation,
  useMyBookingsQuery,
} from '@/lib/rekuest/api/graphql';
import { rangeText, timeText } from '@/lib/rekuest/calendar/scheduleTime';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Check, Lock, Play, X } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { toast } from 'sonner-native';

/**
 * What others booked me for and I have not answered (orkestrator's
 * BookingRequests). An answer is advisory: only a booking that must be
 * confirmed (the lock) holds its task at its time unless I accept first.
 */
export function BookingRequests() {
  const colors = useThemeColors();
  const { data } = useMyBookingsQuery({ variables: { openOnly: true }, fetchPolicy: 'cache-and-network' });
  const [answer, { loading }] = useAnswerBookingMutation({ refetchQueries: [MyBookingsDocument] });
  const requested = (data?.myBookings ?? []).filter((booking) => booking.answer === 'REQUESTED');
  if (requested.length === 0) return null;

  const reply = (booking: string, accept: boolean) =>
    void answer({ variables: { input: { booking, accept } } }).catch((error: Error) =>
      toast.error(`${accept ? "Couldn't accept" : "Couldn't decline"}: ${error.message}`),
    );

  return (
    <View className="mx-4 mb-2 gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3">
      <Text className="text-xs font-medium text-muted-foreground">
        {requested.length === 1 ? 'Someone booked you' : `You are booked ${requested.length} times`}
      </Text>
      {requested.map((booking) => (
        <View key={booking.id} className="gap-1.5">
          <Pressable onPress={() => showDetail(`/tasks/${booking.task.id}`)} className="flex-row items-center gap-1.5 active:opacity-70">
            {booking.mustConfirm ? <Lock size={14} color="#d97706" accessibilityLabel="Held at its time unless you accept before" /> : null}
            <Text numberOfLines={1} className="shrink text-sm font-medium text-foreground">
              {booking.task.action.name}
            </Text>
            <Text className="text-xs tabular-nums text-muted-foreground">
              {new Date(booking.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}{' '}
              {rangeText(booking.start, booking.end)}
            </Text>
          </Pressable>
          <View className="flex-row items-center gap-2">
            {booking.task.caller?.user ? (
              <View className="shrink flex-row items-center">
                <Text className="text-xs text-muted-foreground">by </Text>
                <StructureDisplay identifier="@lok/user" id={booking.task.caller.user.sub} variant="inline" className="shrink text-xs text-muted-foreground" />
              </View>
            ) : null}
            <View className="ml-auto flex-row gap-2">
              <Pressable
                disabled={loading}
                onPress={() => reply(booking.id, false)}
                className="flex-row items-center gap-1 rounded-full border border-border px-3 py-1.5 active:bg-muted"
              >
                <X size={14} color={colors.foreground} />
                <Text className="text-xs font-medium text-foreground">Decline</Text>
              </Pressable>
              <Pressable
                disabled={loading}
                onPress={() => reply(booking.id, true)}
                className="flex-row items-center gap-1 rounded-full bg-primary px-3 py-1.5 active:opacity-80"
              >
                {loading ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Check size={14} color={colors.primaryForeground} />}
                <Text className="text-xs font-medium text-primary-foreground">Accept</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** What people started on the picked day (orkestrator's DayRuns popover, as a section): each opens its task. */
export function DayRuns({ runs }: { runs: readonly CalendarRunFragment[] | undefined }) {
  const colors = useThemeColors();
  if (!runs?.length) return null;
  return (
    <View className="mt-3">
      <View className="flex-row items-center gap-1.5 px-4 pb-1">
        <Play size={12} color={colors.mutedForeground} />
        <Text className="text-xs font-semibold uppercase text-muted-foreground">
          {runs.length} {runs.length === 1 ? 'run' : 'runs'} started
        </Text>
      </View>
      {runs.map((run) => (
        <Pressable
          key={run.id}
          onPress={() => showDetail(`/tasks/${run.id}`)}
          className="flex-row items-center gap-3 px-4 py-2 active:bg-muted"
        >
          <Text className="w-12 font-mono text-xs tabular-nums text-muted-foreground">{timeText(run.createdAt)}</Text>
          <TaskStatusIcon kind={run.latestEventKind} isDone={run.isDone} size={16} />
          <Text numberOfLines={1} className="flex-1 text-sm text-foreground">
            {run.action.name}
          </Text>
          {run.caller?.user.sub ? (
            <StructureDisplay identifier="@lok/user" id={run.caller.user.sub} variant="inline" className="max-w-[40%] text-xs text-muted-foreground" />
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
