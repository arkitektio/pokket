import { formatMailDate } from '@/components/mail/format';
import { Guard } from '@/lib/app/App';
import { useBankPaletteSearchQuery } from '@/lib/bank/api/graphql';
import { formatDay, formatIban, formatMoney } from '@/lib/bank/format';
import { useKuvertPaletteSearchQuery } from '@/lib/kuvert/api/graphql';
import { useGetEntitiesQuery, useGetEntityKindsQuery, useMikroSearchQuery } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { kindIcon } from '@/lib/mikro/knowledge';
import { entityLine } from '@/components/mikro/knowledge/KnowledgeCards';
import { useActionSearchQuery } from '@/lib/rekuest/api/graphql';
import { actionRoute } from '@/lib/rekuest/assign/runOrAsk';
import { describeArrayDataset, describeFile, describeFolder, describeLens } from '@/components/mikro/rows';
import { ActivityIndicator, View } from 'react-native';
import { CreditCard, Mail, Play, Receipt, Store, Tag } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { SearchItem, SearchRow, SearchSectionHeader } from './SearchRow';

/** A few rows per kind, as orkestrator's palette (`PER_TYPE_LIMIT`). */
const PER_TYPE_LIMIT = 5;

export type EntityPick = {
  identifier: string;
  id: string;
  label: string;
  description?: string;
  route: string;
};

type Props = { term: string; onPick: (pick: EntityPick) => void };

const toItem = (pick: EntityPick, icon: SearchItem['icon'], onPick: Props['onPick']): SearchItem => ({
  key: `entity:${pick.identifier}:${pick.id}`,
  title: pick.label,
  description: pick.description,
  icon,
  onSelect: () => onPick(pick),
});

function Group({ title, items, loading }: { title: string; items: SearchItem[]; loading: boolean }) {
  const colors = useThemeColors();
  if (items.length === 0 && !loading) return null;
  return (
    <View>
      <SearchSectionHeader title={title} />
      {items.length === 0 ? (
        <ActivityIndicator className="py-3" color={colors.mutedForeground} />
      ) : (
        items.map((item) => <SearchRow key={item.key} item={item} />)
      )}
    </View>
  );
}

/** Mail hits: messages by substring and meaning, opened as their conversation. */
function MailHits({ term, onPick }: Props) {
  const { data, loading } = useKuvertPaletteSearchQuery({
    variables: { search: term, limit: PER_TYPE_LIMIT },
    fetchPolicy: 'cache-first',
  });
  // A message opens as its conversation; one without a thread has nowhere to go.
  const items = (data?.messages ?? []).flatMap((m) =>
    !m.thread ? [] : toItem(
      {
        identifier: '@kuvert/message',
        id: m.id,
        label: m.subject || '(no subject)',
        description: [m.senderName || m.senderAddress, formatMailDate(m.date)].filter(Boolean).join(' · '),
        route: `/mail/thread/${m.thread.id}`,
      },
      Mail,
      onPick,
    ),
  );
  return <Group title="Mail" items={items} loading={loading} />;
}

/** Finance hits, in orkestrator's order: transactions, accounts, merchants, categories. */
function BankHits({ term, onPick }: Props) {
  const { data, loading } = useBankPaletteSearchQuery({
    variables: { search: term, limit: PER_TYPE_LIMIT },
    fetchPolicy: 'cache-first',
  });
  const filtered = (key: string, id: string, label: string) =>
    `/bank?${key}=${encodeURIComponent(id)}&filterLabel=${encodeURIComponent(label)}`;
  const items: SearchItem[] = [
    ...(data?.transactions ?? []).map((t) =>
      toItem(
        {
          identifier: '@bank/transaction',
          id: t.id,
          label: t.counterparty || t.remittance || 'Transaction',
          description: [formatMoney(t.amount, t.currency, { signed: true }), formatDay(t.bookingDate)].join(' · '),
          route: `/bank/transaction/${t.id}`,
        },
        Receipt,
        onPick,
      ),
    ),
    ...(data?.bankAccounts ?? []).map((a) => {
      const label = a.name || formatIban(a.iban) || 'Account';
      return toItem(
        {
          identifier: '@bank/account',
          id: a.id,
          label,
          description: a.iban ? formatIban(a.iban) : a.currency,
          route: filtered('account', a.id, label),
        },
        CreditCard,
        onPick,
      );
    }),
    ...(data?.merchants ?? []).map((m) =>
      toItem(
        {
          identifier: '@bank/merchant',
          id: m.id,
          label: m.name,
          description: m.description || 'Merchant',
          route: filtered('merchant', m.id, m.name),
        },
        Store,
        onPick,
      ),
    ),
    ...(data?.categories ?? []).map((c) =>
      toItem(
        {
          identifier: '@bank/category',
          id: c.id,
          label: c.name,
          description: c.description || 'Category',
          route: filtered('category', c.id, c.name),
        },
        Tag,
        onPick,
      ),
    ),
  ];
  return <Group title="Finances" items={items} loading={loading} />;
}

/** Mikro hits, in orkestrator's order: datasets, lenses, folders, files. */
function MikroHits({ term, onPick }: Props) {
  const { data, loading } = useMikroSearchQuery({
    variables: { search: term, limit: PER_TYPE_LIMIT },
    fetchPolicy: 'cache-first',
  });
  const hit = (identifier: string, id: string, row: { href: string; icon: SearchItem['icon']; title: string; detail?: string }) =>
    toItem({ identifier, id, label: row.title, description: row.detail, route: row.href }, row.icon, onPick);
  const items: SearchItem[] = [
    ...(data?.arrayDatasets ?? []).map((d) => hit('@mikro/arraydataset', d.id, describeArrayDataset(d))),
    ...(data?.lenses ?? []).map((l) => hit('@mikro/lens', l.id, describeLens(l))),
    ...(data?.folders ?? []).map((f) => hit('@mikro/folder', f.id, describeFolder(f))),
    ...(data?.files ?? []).map((f) => hit('@mikro/file', f.id, describeFile(f))),
  ];
  return <Group title="Mikro" items={items} loading={loading} />;
}

/** Actions to run: rekuest ranks them by name, then by meaning. */
function ActionHits({ term, onPick }: Props) {
  const { data, loading } = useActionSearchQuery({
    variables: { search: term, limit: PER_TYPE_LIMIT },
    fetchPolicy: 'cache-first',
  });
  const items = (data?.actions ?? []).map((action) =>
    toItem(
      {
        identifier: '@rekuest/action',
        id: action.id,
        label: action.name,
        description: action.description || action.app.identifier,
        route: actionRoute(action.id),
      },
      Play,
      onPick,
    ),
  );
  return <Group title="Actions" items={items} loading={loading} />;
}

/** Knowledge hits: the things recorded, then the kinds of thing. */
function KnowledgeHits({ term, onPick }: Props) {
  const entities = useGetEntitiesQuery({ variables: { filters: { search: term }, pagination: { limit: PER_TYPE_LIMIT } }, fetchPolicy: 'cache-first' });
  const kinds = useGetEntityKindsQuery({ variables: { filters: { search: term }, pagination: { limit: PER_TYPE_LIMIT } }, fetchPolicy: 'cache-first' });
  const items: SearchItem[] = [
    ...(entities.data?.entities ?? []).map((entity) =>
      toItem(
        { identifier: '@mikro/entity', id: entity.id, label: entity.name || 'Unnamed', description: entityLine(entity), route: mikroRoute.entity(entity.id) },
        kindIcon(entity.kind ?? {}),
        onPick,
      ),
    ),
    ...(kinds.data?.entityKinds ?? []).map((kind) =>
      toItem(
        { identifier: '@mikro/entitykind', id: kind.id, label: kind.label, description: 'Kind', route: mikroRoute.entityKind(kind.id) },
        kindIcon(kind),
        onPick,
      ),
    ),
  ];
  return <Group title="Knowledge" items={items} loading={entities.loading || kinds.loading} />;
}

/** Which module each search belongs to, so a module's search runs its own only. */
const HITS: { module: string; render: (props: Props) => React.ReactNode }[] = [
  { module: 'mail', render: (props) => <Guard.Kuvert key="mail"><MailHits {...props} /></Guard.Kuvert> },
  { module: 'bank', render: (props) => <Guard.Bank key="bank"><BankHits {...props} /></Guard.Bank> },
  { module: 'mikro', render: (props) => <Guard.Mikro key="mikro"><MikroHits {...props} /></Guard.Mikro> },
  { module: 'knowledge', render: (props) => <Guard.Mikro key="knowledge"><KnowledgeHits {...props} /></Guard.Mikro> },
  { module: 'tasks', render: (props) => <Guard.Rekuest key="tasks"><ActionHits {...props} /></Guard.Rekuest> },
];

/** Whether a module has a server search of its own. */
export const searchesModule = (module: string) => HITS.some((hit) => hit.module === module);

/**
 * The server-side searches — orkestrator's `ApplicableEntitySearch`: each
 * inside its service's guard, so no query runs without its client, and the
 * lot after every synchronous group, so late answers never move the rows
 * under the thumb.
 */
export function EntitySearch({ only, ...props }: Props & { only?: string }) {
  return <View>{HITS.filter((hit) => !only || hit.module === only).map((hit) => hit.render(props))}</View>;
}
