import { PagedFooter } from '@/components/ui/paged-footer';
import { PAGE, usePagedRows } from '@/lib/usePagedRows';
import { LinkMailboxSheet } from '@/components/mail/LinkMailboxSheet';
import { ThreadRow } from '@/components/mail/ThreadRow';
import { KuvertUnavailable, MailEmptyState, MailLoadingState } from '@/components/mail/states';
import { ModuleHome } from '@/components/navigation/ModuleHome';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { ListThreadFragment, useListThreadsQuery } from '@/lib/kuvert/api/graphql';
import { SMART_MAILBOXES, SmartMailbox } from '@/lib/kuvert/mailboxes';
import { markThreadRead, trashThread, useKuvertClient } from '@/lib/kuvert/mailOps';
import { useMailboxSyncs } from '@/lib/kuvert/useMailboxSyncs';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useDockFilters } from '@/lib/dock';
import * as React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { usePageTitle } from '@/lib/navigation';
import { Plus } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';
import { toast } from 'sonner-native';

/**
 * The one `mailboxSyncs` subscription. Lives on the list, which stays mounted
 * under a pushed conversation, so both refresh from it.
 */
function MailboxSyncs() {
  useMailboxSyncs();
  return null;
}

/** Add a mailbox from the phone: a Google or Microsoft sign-in (`LinkMailboxSheet`). */
function AddMailbox() {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  return (
    <View className="px-4">
      <Button variant="outline" size="sm" className="flex-row gap-2 self-start" onPress={() => setOpen(true)}>
        <Plus size={14} color={colors.foreground} />
        <Text>Add mailbox</Text>
      </Button>
      <LinkMailboxSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

function ThreadList({ mailbox }: { mailbox: SmartMailbox }) {
  const colors = useThemeColors();
  const client = useKuvertClient();

  const query = useListThreadsQuery({
    variables: { ...mailbox.variables, pagination: { limit: PAGE, offset: 0 } },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: false,
  });
  const { loading, error } = query;
  const paged = usePagedRows<ListThreadFragment>(query, 'threads');
  const threads = paged.rows;

  const onTrash = React.useCallback(
    (thread: ListThreadFragment) => {
      trashThread(client, thread.id).then(
        () => toast.success('Moved to Trash'),
        () => undefined,
      );
    },
    [client],
  );

  const onToggleRead = React.useCallback(
    (thread: ListThreadFragment) => {
      const unread = thread.unreadCount > 0 || thread.unread;
      void markThreadRead(client, thread.id, unread).catch(() => undefined);
    },
    [client],
  );

  return (
    <FlatList
      data={threads}
      keyExtractor={(t) => t.id}
      renderItem={({ item }) => <ThreadRow thread={item} onTrash={onTrash} onToggleRead={onToggleRead} />}
      refreshControl={<RefreshControl refreshing={paged.refreshing} onRefresh={() => void paged.onRefresh()} tintColor={colors.primary} />}
      onEndReached={paged.onEndReached}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <ModuleHome moduleKey="mail" className="pb-2" lead={<AddMailbox />}>
          <View className="gap-2">
            {error ? <Text className="px-4 text-sm text-destructive">Could not load mail: {error.message}</Text> : null}
          </View>
        </ModuleHome>
      }
      ListEmptyComponent={
        loading ? (
          <MailLoadingState message="Loading mail…" />
        ) : (
          <MailEmptyState title={mailbox.empty.title} description={mailbox.empty.description} />
        )
      }
      ListFooterComponent={<PagedFooter loadingMore={paged.loadingMore} moreFailed={paged.moreFailed} retry={paged.retry} />}
    />
  );
}

export default function MailScreen() {
  // The mailbox is in the URL, so the sidebar's links and the dock's filter name
  // the same page.
  const { box } = useLocalSearchParams<{ box?: string }>();
  const active = (SMART_MAILBOXES.find((m) => m.key === box)?.key ?? 'inbox') as SmartMailbox['key'];
  const setActive = (key: SmartMailbox['key']) => router.setParams({ box: key === 'inbox' ? undefined : key });
  const mailbox = SMART_MAILBOXES.find((m) => m.key === active) ?? SMART_MAILBOXES[0];
  usePageTitle(mailbox.key === 'inbox' ? 'Mail' : `Mail · ${mailbox.label}`);
  useDockFilters([{ kind: 'one', key: 'box', label: 'Mailbox', options: SMART_MAILBOXES.map(({ key, label }) => ({ key, label })), value: active, idle: 'inbox', onChange: (key) => setActive(key as SmartMailbox['key']) }]);

  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<MailLoadingState message="Connecting…" />}>
        <Guard.Kuvert fallback={<KuvertUnavailable />}>
          <MailboxSyncs />
          <ThreadList key={mailbox.key} mailbox={mailbox} />
        </Guard.Kuvert>
      </Guard.Lok>
    </View>
  );
}
