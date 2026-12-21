import { formatMailDate } from '@/components/mail/format';
import { Guard } from '@/lib/app/App';
import { useBankPaletteSearchQuery } from '@/lib/bank/api/graphql';
import { formatDay, formatIban, formatMoney } from '@/lib/bank/format';
import { useKuvertPaletteSearchQuery } from '@/lib/kuvert/api/graphql';
import {
  useGetAnnotationsQuery,
  useGetArrayDatasetsQuery,
  useGetChartsQuery,
  useGetEntitiesQuery,
  useGetEntityKindsQuery,
  useGetFilesQuery,
  useGetFoldersQuery,
  useGetLensesQuery,
  useGetProtocolsQuery,
  useGetScenesQuery,
  useGetStoragesQuery,
  useGetTableDatasetsQuery,
  useMikroSearchQuery,
} from '@/lib/mikro/api/graphql';
import type { SearchType, SearchTypeKey } from '@/lib/search/scope';
import { mikroRoute } from '@/lib/mikro/format';
import { kindIcon } from '@/lib/mikro/knowledge';
import { entityLine } from '@/components/mikro/knowledge/KnowledgeCards';
import { useActionSearchQuery } from '@/lib/rekuest/api/graphql';
import { actionRoute } from '@/lib/rekuest/assign/runOrAsk';
import {
  describeAnnotation,
  describeArrayDataset,
  describeChart,
  describeEntity,
  describeEntityKind,
  describeFile,
  describeFolder,
  describeLens,
  describeScene,
  describeTableDataset,
} from '@/components/mikro/rows';
import { ActivityIndicator, View } from 'react-native';
import { Archive, ClipboardList, CreditCard, Mail, Play, Receipt, Store, Tag } from 'lucide-react-native';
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

/** More rows when a page searches one kind of thing only. */
const TYPE_LIMIT = 15;

type Row = { href: string; icon: SearchItem['icon']; title: string; detail?: string };
type TypeProps = Props & { kindId?: string };

/** One kind of thing, as its list query finds it. */
function TypeGroup({ title, identifier, rows, loading, onPick }: { title: string; identifier: string; rows: (Row & { id: string })[]; loading: boolean; onPick: Props['onPick'] }) {
  const items = rows.map((row) => toItem({ identifier, id: row.id, label: row.title, description: row.detail, route: row.href }, row.icon, onPick));
  return <Group title={title} items={items} loading={loading} />;
}

const listVars = (term: string, extra: object = {}) => ({
  variables: { filters: { search: term, ...extra }, pagination: { limit: TYPE_LIMIT } },
  fetchPolicy: 'cache-first' as const,
});

const TYPE_HITS: Record<SearchTypeKey, (props: TypeProps) => React.ReactNode> = {
  arraydatasets: function Datasets({ term, onPick }) {
    const { data, loading } = useGetArrayDatasetsQuery(listVars(term));
    const rows = (data?.arrayDatasets ?? []).map((d) => ({ id: d.id, ...describeArrayDataset(d) }));
    return <TypeGroup title="Datasets" identifier="@mikro/arraydataset" rows={rows} loading={loading} onPick={onPick} />;
  },
  lenses: function Lenses({ term, onPick }) {
    const { data, loading } = useGetLensesQuery(listVars(term));
    const rows = (data?.lenses ?? []).map((l) => ({ id: l.id, ...describeLens(l) }));
    return <TypeGroup title="Lenses" identifier="@mikro/lens" rows={rows} loading={loading} onPick={onPick} />;
  },
  folders: function Folders({ term, onPick }) {
    const { data, loading } = useGetFoldersQuery(listVars(term));
    const rows = (data?.folders ?? []).map((f) => ({ id: f.id, ...describeFolder(f) }));
    return <TypeGroup title="Folders" identifier="@mikro/folder" rows={rows} loading={loading} onPick={onPick} />;
  },
  files: function Files({ term, onPick }) {
    const { data, loading } = useGetFilesQuery(listVars(term));
    const rows = (data?.files ?? []).map((f) => ({ id: f.id, ...describeFile(f) }));
    return <TypeGroup title="Files" identifier="@mikro/file" rows={rows} loading={loading} onPick={onPick} />;
  },
  scenes: function Scenes({ term, onPick }) {
    const { data, loading } = useGetScenesQuery(listVars(term));
    const rows = (data?.scenes ?? []).map((s) => ({ id: s.id, ...describeScene(s) }));
    return <TypeGroup title="Scenes" identifier="@mikro/scene" rows={rows} loading={loading} onPick={onPick} />;
  },
  tabledatasets: function Tables({ term, onPick }) {
    const { data, loading } = useGetTableDatasetsQuery(listVars(term));
    const rows = (data?.tableDatasets ?? []).map((t) => ({ id: t.id, ...describeTableDataset(t) }));
    return <TypeGroup title="Tables" identifier="@mikro/tabledataset" rows={rows} loading={loading} onPick={onPick} />;
  },
  charts: function Charts({ term, onPick }) {
    const { data, loading } = useGetChartsQuery(listVars(term));
    const rows = (data?.charts ?? []).map((c) => ({ id: c.id, ...describeChart(c) }));
    return <TypeGroup title="Charts" identifier="@mikro/chart" rows={rows} loading={loading} onPick={onPick} />;
  },
  annotations: function Annotations({ term, onPick }) {
    const { data, loading } = useGetAnnotationsQuery(listVars(term));
    const rows = (data?.annotations ?? []).map((a) => ({ id: a.id, ...describeAnnotation(a) }));
    return <TypeGroup title="Annotations" identifier="@mikro/annotation" rows={rows} loading={loading} onPick={onPick} />;
  },
  entities: function Things({ term, onPick }) {
    const { data, loading } = useGetEntitiesQuery(listVars(term));
    const rows = (data?.entities ?? []).map((e) => ({ id: e.id, ...describeEntity(e), icon: kindIcon(e.kind ?? {}) }));
    return <TypeGroup title="Things" identifier="@mikro/entity" rows={rows} loading={loading} onPick={onPick} />;
  },
  kindentities: function KindThings({ term, onPick, kindId }) {
    const { data, loading } = useGetEntitiesQuery(listVars(term, { kind: kindId }));
    const rows = (data?.entities ?? []).map((e) => ({ id: e.id, ...describeEntity(e), icon: kindIcon(e.kind ?? {}) }));
    return <TypeGroup title="Of this kind" identifier="@mikro/entity" rows={rows} loading={loading} onPick={onPick} />;
  },
  entitykinds: function Kinds({ term, onPick }) {
    const { data, loading } = useGetEntityKindsQuery(listVars(term));
    const rows = (data?.entityKinds ?? []).map((k) => ({ id: k.id, ...describeEntityKind(k), icon: kindIcon(k) }));
    return <TypeGroup title="Kinds" identifier="@mikro/entitykind" rows={rows} loading={loading} onPick={onPick} />;
  },
  protocols: function Protocols({ term, onPick }) {
    const { data, loading } = useGetProtocolsQuery(listVars(term));
    const rows = (data?.protocols ?? []).map((p) => ({ id: p.id, href: mikroRoute.protocol(p.id), icon: ClipboardList, title: p.name, detail: p.description ?? undefined }));
    return <TypeGroup title="Protocols" identifier="@mikro/protocol" rows={rows} loading={loading} onPick={onPick} />;
  },
  storages: function Storages({ term, onPick }) {
    const { data, loading } = useGetStoragesQuery(listVars(term));
    const rows = (data?.storages ?? []).map((s) => ({
      id: s.id,
      href: mikroRoute.storage(s.id),
      icon: Archive,
      title: s.name,
      detail: s.path.map((p) => p.name).join(' / ') || s.type?.name,
    }));
    return <TypeGroup title="Storages" identifier="@mikro/storage" rows={rows} loading={loading} onPick={onPick} />;
  },
};

/**
 * The server-side searches — orkestrator's `ApplicableEntitySearch`: each
 * inside its service's guard, so no query runs without its client, and the
 * lot after every synchronous group, so late answers never move the rows
 * under the thumb.
 */
export function EntitySearch({ only, type, ...props }: Props & { only?: string; type?: SearchType | null }) {
  if (type) {
    const Hits = TYPE_HITS[type.key];
    return <View><Guard.Mikro><Hits {...props} kindId={type.kindId} /></Guard.Mikro></View>;
  }
  return <View>{HITS.filter((hit) => !only || hit.module === only).map((hit) => hit.render(props))}</View>;
}
