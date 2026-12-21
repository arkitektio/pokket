import { DockSpacer } from '@/components/navigation/DockSpacer';
import { MessageCard } from '@/components/mail/MessageCard';
import { KuvertUnavailable, MailLoadingState } from '@/components/mail/states';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useGetThreadQuery } from '@/lib/kuvert/api/graphql';
import { markRead, setFlagged, trash, useKuvertClient } from '@/lib/kuvert/mailOps';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { Flag, MailMinus, Trash2 } from 'lucide-react-native';
import * as React from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { toast } from 'sonner-native';

function ThreadContent({ id }: { id: string }) {
  const colors = useThemeColors();
  const client = useKuvertClient();
  const { data, loading, error, refetch } = useGetThreadQuery({
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const thread = data?.thread;
  const [refreshing, setRefreshing] = React.useState(false);
  usePageTitle(thread?.subject || null);

  // Opening a conversation reads it — once per visit, as orkestrator's
  // `useMarkThreadRead`; "Mark unread" afterwards is not undone by a refetch.
  const markedRef = React.useRef(false);
  React.useEffect(() => {
    if (!thread || markedRef.current) return;
    markedRef.current = true;
    const unread = thread.messages.filter((m) => !m.isRead).map((m) => m.id);
    if (unread.length) void markRead(client, unread, true).catch(() => undefined);
  }, [thread, client]);

  const ids = thread?.messages.map((m) => m.id) ?? [];
  const newest = thread?.messages[thread.messages.length - 1];
  const flagged = !!thread?.messages.some((m) => m.isFlagged);
  usePageContext(
    thread
      ? {
          kind: 'Conversation',
          title: thread.subject || '(no subject)',
          actions: [
            {
              key: 'flag',
              label: flagged ? 'Unflag conversation' : 'Flag conversation',
              short: flagged ? 'Unflag' : 'Flag',
              icon: Flag,
              run: () => void setFlagged(client, newest ? [newest.id] : ids, !flagged).catch(() => undefined),
            },
            {
              key: 'unread',
              label: 'Mark unread',
              short: 'Unread',
              icon: MailMinus,
              disabled: !newest,
              run: () => {
                if (!newest) return;
                markRead(client, [newest.id], false).then(() => {
                  toast.success('Marked unread');
                  router.back();
                }, () => undefined);
              },
            },
            {
              key: 'trash',
              label: 'Move to Trash',
              short: 'Trash',
              icon: Trash2,
              destructive: true,
              run: () =>
                Alert.alert('Move this conversation to Trash?', undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Trash',
                    style: 'destructive',
                    onPress: () =>
                      void trash(client, ids).then(() => {
                        toast.success('Moved to Trash');
                        router.back();
                      }, () => undefined),
                  },
                ]),
            },
          ],
        }
      : null,
  );

  if (!thread) {
    if (loading) return <MailLoadingState message="Loading conversation…" />;
    return <Text className="p-4 text-sm text-destructive">{error?.message ?? 'Conversation not found.'}</Text>;
  }

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refetch();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        <View className="gap-3 px-4 py-4">
          <Text selectable className="text-xl font-bold text-foreground">
            {thread.subject || '(no subject)'}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {thread.account.name || thread.account.emailAddress} · {thread.messageCount} message
            {thread.messageCount === 1 ? '' : 's'}
          </Text>
          {thread.messages.map((message, index) => (
            <MessageCard
              key={message.id}
              message={message}
              initiallyOpen={index === thread.messages.length - 1 || !message.isRead}
            />
          ))}
        </View>
        <DockSpacer />
      </ScrollView>
    </>
  );
}

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<MailLoadingState message="Connecting…" />}>
        <Guard.Kuvert fallback={<KuvertUnavailable />}>
          <ThreadContent id={id} />
        </Guard.Kuvert>
      </Guard.Lok>
    </View>
  );
}
