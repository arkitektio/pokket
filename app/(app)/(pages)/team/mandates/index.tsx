import { LokList, LokScreen, Pill, relative } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { useDockFilters } from '@/lib/dock';
import { MandatesDocument, type ListMandateFragment } from '@/lib/lok/api/graphql';
import { KeyRound } from 'lucide-react-native';
import * as React from 'react';

const STATES = [
  { key: 'live', label: 'Standing' },
  { key: 'ended', label: 'Revoked or expired' },
  { key: 'all', label: 'All' },
] as const;

/** Who a mandate lets act, for whom: the app it was given to, and on what. */
export const mandateTitle = (mandate: ListMandateFragment): string => mandate.label || mandate.agentIdentifier || mandate.subject.identifier || 'Mandate';

/** The apps allowed to act as you (and, for an admin, as anyone), standing ones first. */
export default function MandatesScreen() {
  const [state, setState] = React.useState<(typeof STATES)[number]['key']>('live');
  useDockFilters([{ kind: 'one', key: 'state', label: 'State', options: [...STATES], value: state, onChange: (key) => setState(key as typeof state) }]);
  return (
    <LokScreen>
      <LokList<ListMandateFragment>
        key={state}
        document={MandatesDocument}
        field="mandates"
        filters={state === 'all' ? {} : { live: state === 'live' }}
        placeholder="Search mandates…"
        renderItem={(mandate) => (
          <MikroRow
            href={`/team/mandates/${mandate.id}`}
            icon={KeyRound}
            title={mandateTitle(mandate)}
            detail={[mandate.subject.identifier, mandate.grantor?.username, relative(mandate.createdAt)].filter(Boolean).join(' · ')}
            trailing={mandate.isLive ? <Pill tone="good" label="Standing" /> : <Pill label={mandate.revokedAt ? 'Revoked' : 'Expired'} />}
          />
        )}
        what="mandates"
        empty={{ title: 'No mandates', description: 'No app was allowed to act for anyone here yet.' }}
      />
    </LokScreen>
  );
}
