import { Text } from '@/components/ui/text';
import { ListThreadFragment } from '@/lib/kuvert/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Link } from 'expo-router';
import { ActionSheet } from '@/components/navigation/ActionSheet';
import { tapHaptic } from '@/lib/motion';
import { Flag, Paperclip } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { formatMailDate } from './format';

/**
 * One conversation in a mail list — a port of orkestrator's `MailList` row:
 * unread dot, sender, count, date, attachment and flag, subject, snippet.
 * Hold it for read/unread and trash: no swiping, as sideways is how Home
 * goes from one module to the next.
 */
export function ThreadRow({
  thread,
  onTrash,
  onToggleRead,
}: {
  thread: ListThreadFragment;
  onTrash: (thread: ListThreadFragment) => void;
  onToggleRead: (thread: ListThreadFragment) => void;
}) {
  const colors = useThemeColors();
  const [menu, setMenu] = React.useState(false);
  const latest = thread.latestMessage;
  const sender =
    latest?.senderName || latest?.senderAddress || thread.participants[0]?.name || thread.participants[0]?.address || '(unknown)';
  const unread = thread.unreadCount > 0 || thread.unread;

  return (
    <>
      <Link href={`/mail/thread/${thread.id}`} asChild>
        <Pressable
          onLongPress={() => {
            tapHaptic();
            setMenu(true);
          }}
          delayLongPress={350}
          className="flex-row border-b border-border bg-background px-4 py-3 active:bg-muted"
        >
          <View className="w-4 items-center pt-1.5">
            {unread ? <View className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text
                numberOfLines={1}
                className={`flex-1 text-base ${unread ? 'font-semibold text-foreground' : 'text-foreground'}`}
              >
                {sender}
              </Text>
              {thread.messageCount > 1 ? (
                <Text className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                  {thread.messageCount}
                </Text>
              ) : null}
              {thread.hasAttachments ? <Paperclip size={13} color={colors.mutedForeground} /> : null}
              {thread.flagged ? <Flag size={13} color={colors.primary} fill={colors.primary} /> : null}
              <Text className="text-xs text-muted-foreground">{formatMailDate(thread.lastMessageAt)}</Text>
            </View>
            <Text numberOfLines={1} className={`text-sm ${unread ? 'font-medium text-foreground' : 'text-foreground'}`}>
              {thread.subject || '(no subject)'}
            </Text>
            {latest?.snippet ? (
              <Text numberOfLines={2} className="text-sm text-muted-foreground">
                {latest.snippet}
              </Text>
            ) : null}
          </View>
        </Pressable>
      </Link>
      <ActionSheet
        visible={menu}
        title={thread.subject || '(no subject)'}
        message={sender}
        onClose={() => setMenu(false)}
        options={[
          { label: unread ? 'Mark as read' : 'Mark as unread', onPress: () => onToggleRead(thread) },
          { label: 'Move to trash', destructive: true, onPress: () => onTrash(thread) },
        ]}
      />
    </>
  );
}
