import { DockSpacer } from '@/components/navigation/DockSpacer';
import { FormSheet, LokScreen, Pill, relative } from '@/components/lok/parts';
import { Fact, FactsCard, SectionTitle } from '@/components/mikro/Facts';
import { MikroMissing } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import {
  BugReportsDocument,
  useDeleteBugReportMutation,
  useDetailBugReportQuery,
  useResolveBugReportMutation,
  useUnresolveBugReportMutation,
} from '@/lib/lok/api/graphql';
import { useIsAdmin } from '@/lib/lok/roles';
import { usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, Copy, RotateCcw, Trash2, UserRound } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { toast } from 'sonner-native';

const pretty = (value: unknown) => {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return JSON.stringify(value, null, 2);
};

/** A block of the report's own words. */
function Words({ title, text, mono }: { title: string; text?: string | null; mono?: boolean }) {
  if (!text) return null;
  return (
    <>
      <SectionTitle title={title} />
      <Text selectable className={`px-4 text-sm leading-5 text-foreground ${mono ? 'font-mono text-xs' : ''}`}>
        {text}
      </Text>
    </>
  );
}

/**
 * One bug report, as orkestrator's page: what went wrong, what was expected,
 * where (app, version, device, route), its screenshot and diagnostics, and
 * whether it is resolved. Resolve it (with a note) from the dock.
 */
function Report({ id }: { id: string }) {
  const admin = useIsAdmin();
  const { width } = useWindowDimensions();
  const { data, loading, error } = useDetailBugReportQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const report = data?.bugReport;
  const [resolve] = useResolveBugReportMutation({ refetchQueries: [BugReportsDocument] });
  const [reopen] = useUnresolveBugReportMutation({ refetchQueries: [BugReportsDocument] });
  const [remove] = useDeleteBugReportMutation({ refetchQueries: [BugReportsDocument] });
  const [resolving, setResolving] = React.useState(false);
  usePageTitle(report?.title ?? null);

  useDockAction(
    report
      ? report.isResolved
        ? {
            label: 'Reopen',
            icon: RotateCcw,
            run: () =>
              void reopen({ variables: { input: { id } } }).then(
                () => toast.success('Reopened'),
                (e: Error) => toast.error(e.message),
              ),
          }
        : { label: 'Resolve', icon: CheckCircle2, run: () => setResolving(true) }
      : null,
  );
  const diagnostics = pretty(report?.diagnostics);
  usePageContext(
    report
      ? {
          kind: 'Bug report',
          title: report.title,
          actions: [
            ...(report.reporter ? [{ key: 'reporter', label: `From ${report.reporter.username}`, short: 'Reporter', icon: UserRound, route: `/team/members/${report.reporter.id}` }] : []),
            { key: 'copy', label: 'Copy diagnostics', short: 'Copy', icon: Copy, run: () => void Clipboard.setStringAsync(diagnostics).then(() => toast.success('Copied')) },
            ...(admin
              ? [
                  {
                    key: 'delete',
                    label: 'Delete report',
                    short: 'Delete',
                    icon: Trash2,
                    run: () =>
                      Alert.alert('Delete this report?', 'It is gone for everyone.', [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () =>
                            void remove({ variables: { input: { id } } }).then(
                              () => router.back(),
                              (e: Error) => toast.error(e.message),
                            ),
                        },
                      ]),
                  },
                ]
              : []),
          ],
        }
      : null,
  );

  if (!report) return <MikroMissing loading={loading} error={error} what="report" />;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View className="gap-2 px-4 pb-3 pt-4">
          <View className="flex-row gap-1.5">
            {report.isResolved ? <Pill tone="good" label="Resolved" /> : <Pill tone="bad" label="Open" />}
            {report.forwardedAt ? <Pill label="Forwarded" /> : null}
          </View>
          <Text selectable className="text-xl font-semibold text-foreground">
            {report.title || 'Untitled report'}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {[report.reporter?.username, relative(report.createdAt)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Words title="What happened" text={report.description} />
        <Words title="What was expected" text={report.expected} />
        {report.screenshot ? (
          <>
            <SectionTitle title="Screenshot" />
            <Image source={{ uri: report.screenshot }} style={{ width: width - 32, height: (width - 32) * 1.6, marginHorizontal: 16, borderRadius: 16 }} resizeMode="contain" />
          </>
        ) : null}
        <SectionTitle title="Where" />
        <FactsCard>
          <Fact label="App" value={report.release ? `${report.release.app.identifier} ${report.release.version}` : report.appVersion} />
          <Fact label="Client" value={report.client?.name} />
          <Fact label="Device" value={report.client?.node?.name} />
          <Fact label="Platform" value={report.platform} />
          <Fact label="Page" value={report.route} />
        </FactsCard>
        {report.isResolved ? (
          <FactsCard>
            <Fact label="Resolved" value={[report.resolvedBy?.username, relative(report.resolvedAt)].filter(Boolean).join(' · ')} />
            <Fact label="Note" value={report.resolutionNote} />
          </FactsCard>
        ) : null}
        {report.forwardedUrl ? (
          <FactsCard>
            <Fact label="Forwarded to" value={report.forwardedUrl} />
          </FactsCard>
        ) : null}
        <Words title="Diagnostics" text={diagnostics} mono />
        <DockSpacer />
      </ScrollView>
      <FormSheet
        visible={resolving}
        title="Resolve report"
        message="Closes it, with a note for whoever reads it next."
        fields={[{ key: 'note', label: 'Note', placeholder: 'Fixed in …', multiline: true }]}
        submitLabel="Resolve"
        onClose={() => setResolving(false)}
        onSubmit={async (values) => {
          await resolve({ variables: { input: { id, note: values.note || undefined } } });
          toast.success('Resolved');
        }}
      />
    </>
  );
}

export default function BugReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LokScreen>
      <Report id={id} />
    </LokScreen>
  );
}
