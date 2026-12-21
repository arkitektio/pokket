import { LokList, LokScreen, Pill } from '@/components/lok/parts';
import { reportLine } from '@/components/lok/reports';
import { MikroRow } from '@/components/mikro/MikroRow';
import { useDockFilters } from '@/lib/dock';
import { BugReportsDocument, type ListBugReportFragment } from '@/lib/lok/api/graphql';
import { useLocalSearchParams } from 'expo-router';
import { Bug, CheckCircle2 } from 'lucide-react-native';
import * as React from 'react';

const STATES = [
  { key: 'open', label: 'Open' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'all', label: 'All' },
] as const;

/** What people reported from inside an app, open ones first; `?reporter=` narrows to one person's. */
export default function BugReportsScreen() {
  const { reporter } = useLocalSearchParams<{ reporter?: string }>();
  const [state, setState] = React.useState<(typeof STATES)[number]['key']>('open');
  useDockFilters([{ kind: 'one', key: 'state', label: 'State', options: [...STATES], value: state, onChange: (key) => setState(key as typeof state) }]);
  return (
    <LokScreen>
      <LokList<ListBugReportFragment>
        key={state}
        document={BugReportsDocument}
        field="bugReports"
        filters={{ ...(state === 'all' ? {} : { resolved: state === 'resolved' }), ...(reporter ? { reporter } : {}) }}
        placeholder="Search reports…"
        renderItem={(report) => (
          <MikroRow
            href={`/team/bugreports/${report.id}`}
            icon={report.isResolved ? CheckCircle2 : Bug}
            title={report.title || 'Untitled report'}
            detail={reportLine(report)}
            trailing={report.isResolved ? <Pill tone="good" label="Resolved" /> : undefined}
          />
        )}
        what="bug reports"
        empty={{ title: 'No reports', description: state === 'open' ? 'Nothing open: nobody reported a problem that is still waiting.' : 'No bug reports here.' }}
      />
    </LokScreen>
  );
}
