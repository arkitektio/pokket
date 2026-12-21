import { Guard } from '@/lib/app/App';
import { useRecentRoomsQuery } from '@/lib/alpaka/api/graphql';
import { useBankPaletteSearchQuery } from '@/lib/bank/api/graphql';
import { formatDay, formatMoney } from '@/lib/bank/format';
import {
  useListElektroArrayDatasetsQuery,
  useListElektroExperimentsQuery,
  useListElektroFilesQuery,
  useListMechanismsQuery,
  useListModelCollectionsQuery,
  useListNeuronModelsQuery,
} from '@/lib/elektro/api/graphql';
import { useGlobalSearchQuery as useStreamSearchQuery } from '@/lib/lovekit/api/graphql';
import { useActionSearchQuery, useAgentsQuery, useListMaterializedBloksQuery, useSpacesQuery } from '@/lib/rekuest/api/graphql';
import { actionRoute } from '@/lib/rekuest/assign/runOrAsk';
import type { SearchTypeKey } from '@/lib/search/scope';
import {
  Activity,
  Blocks,
  Bot,
  Brain,
  Cog,
  File,
  FlaskConical,
  LayoutGrid,
  Library,
  MessagesSquare,
  Play,
  Radio,
  Receipt,
  type LucideIcon,
} from 'lucide-react-native';
import type * as React from 'react';
import { TypeGroup, type TypeProps } from './TypeGroup';

/** More rows when a page searches one kind of thing only. */
const TYPE_LIMIT = 15;

const list = (term: string) => ({
  variables: { filters: { search: term }, pagination: { limit: TYPE_LIMIT } },
  fetchPolicy: 'cache-first' as const,
});

type Named = { id: string; name?: string | null; description?: string | null };

/** Rows of a list that has a name and maybe a description. */
const named = (items: readonly Named[] | undefined, href: (id: string) => string, icon: LucideIcon, fallback: string) =>
  (items ?? []).map((item) => ({
    id: item.id,
    href: href(item.id),
    icon,
    title: item.name || fallback,
    detail: item.description ?? undefined,
  }));

/** The kinds of thing outside mikro that a page can narrow its search to, each behind its service's guard. */
export const MODULE_TYPE_HITS: Partial<Record<SearchTypeKey, (props: TypeProps) => React.ReactNode>> = {
  actions: function Actions({ term, onPick }) {
    const { data, loading } = useActionSearchQuery({ variables: { search: term, limit: TYPE_LIMIT }, fetchPolicy: 'cache-first' });
    const rows = (data?.actions ?? []).map((a) => ({ id: a.id, href: actionRoute(a.id), icon: Play, title: a.name, detail: a.description || a.app.identifier }));
    return <TypeGroup title="Actions" identifier="@rekuest/action" rows={rows} loading={loading} onPick={onPick} />;
  },
  agents: function Agents({ term, onPick }) {
    const { data, loading } = useAgentsQuery(list(term));
    const rows = (data?.agents ?? []).map((a) => ({ id: a.id, href: `/agents/${a.id}`, icon: Bot, title: a.name, detail: a.app.identifier }));
    return <TypeGroup title="Agents" identifier="@rekuest/agent" rows={rows} loading={loading} onPick={onPick} />;
  },
  spaces: function Spaces({ term, onPick }) {
    const { data, loading } = useSpacesQuery(list(term));
    const rows = (data?.spaces ?? []).map((s) => ({ id: s.id, href: `/spaces/${s.id}`, icon: LayoutGrid, title: s.name, detail: s.reference ?? undefined }));
    return <TypeGroup title="Spaces" identifier="@rekuest/space" rows={rows} loading={loading} onPick={onPick} />;
  },
  bloks: function Bloks({ term, onPick }) {
    const { data, loading } = useListMaterializedBloksQuery(list(term));
    const rows = (data?.materializedBloks ?? []).map((b) => ({
      id: b.id,
      href: `/bloks/${b.id}`,
      icon: Blocks,
      title: b.name || 'Blok',
      detail: b.description || b.declaredBy?.name,
    }));
    return <TypeGroup title="Bloks" identifier="@rekuest/blok" rows={rows} loading={loading} onPick={onPick} />;
  },
  rooms: function Rooms({ term, onPick }) {
    const { data, loading } = useRecentRoomsQuery({
      variables: { filter: { search: term }, pagination: { limit: TYPE_LIMIT } },
      fetchPolicy: 'cache-first',
    });
    const rows = (data?.rooms ?? []).map((r) => ({
      id: r.id,
      href: `/alpaka/rooms/${r.id}`,
      icon: MessagesSquare,
      title: r.title,
      detail: r.description || r.latest[0]?.text,
    }));
    return <TypeGroup title="Rooms" identifier="@alpaka/room" rows={rows} loading={loading} onPick={onPick} />;
  },
  transactions: function Transactions({ term, onPick }) {
    const { data, loading } = useBankPaletteSearchQuery({ variables: { search: term, limit: TYPE_LIMIT }, fetchPolicy: 'cache-first' });
    const rows = (data?.transactions ?? []).map((t) => ({
      id: t.id,
      href: `/bank/transaction/${t.id}`,
      icon: Receipt,
      title: t.counterparty || t.remittance || 'Transaction',
      detail: [formatMoney(t.amount, t.currency, { signed: true }), formatDay(t.bookingDate)].join(' · '),
    }));
    return <TypeGroup title="Transactions" identifier="@bank/transaction" rows={rows} loading={loading} onPick={onPick} />;
  },
  streams: function Streams({ term, onPick }) {
    const { data, loading } = useStreamSearchQuery({ variables: { search: term }, fetchPolicy: 'cache-first' });
    const rows = (data?.streams ?? []).slice(0, TYPE_LIMIT).map((s) => ({
      id: s.id,
      href: `/stream/${s.id}`,
      icon: Radio,
      title: s.title,
      detail: s.live ? 'Live' : s.agent.name,
    }));
    return <TypeGroup title="Streams" identifier="@lovekit/stream" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-arraydatasets': function Datasets({ term, onPick }) {
    const { data, loading } = useListElektroArrayDatasetsQuery(list(term));
    const rows = named(data?.arrayDatasets, (id) => `/elektro/arraydatasets/${id}`, Activity, 'Dataset');
    return <TypeGroup title="Datasets" identifier="@elektro/arraydataset" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-experiments': function Experiments({ term, onPick }) {
    const { data, loading } = useListElektroExperimentsQuery(list(term));
    const rows = named(data?.experiments, (id) => `/elektro/experiments/${id}`, FlaskConical, 'Experiment');
    return <TypeGroup title="Experiments" identifier="@elektro/experiment" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-files': function Files({ term, onPick }) {
    const { data, loading } = useListElektroFilesQuery(list(term));
    const rows = named(data?.files, (id) => `/elektro/files/${id}`, File, 'File');
    return <TypeGroup title="Files" identifier="@elektro/file" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-mechanisms': function Mechanisms({ term, onPick }) {
    const { data, loading } = useListMechanismsQuery(list(term));
    const rows = named(data?.mechanisms, (id) => `/elektro/mechanisms/${id}`, Cog, 'Mechanism');
    return <TypeGroup title="Mechanisms" identifier="@elektro/mechanism" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-modelcollections': function Collections({ term, onPick }) {
    const { data, loading } = useListModelCollectionsQuery(list(term));
    const rows = named(data?.modelCollections, (id) => `/elektro/modelcollections/${id}`, Library, 'Collection');
    return <TypeGroup title="Model collections" identifier="@elektro/modelcollection" rows={rows} loading={loading} onPick={onPick} />;
  },
  'elektro-neuronmodels': function Models({ term, onPick }) {
    const { data, loading } = useListNeuronModelsQuery(list(term));
    const rows = named(data?.neuronModels, (id) => `/elektro/neuronmodels/${id}`, Brain, 'Model');
    return <TypeGroup title="Neuron models" identifier="@elektro/neuronmodel" rows={rows} loading={loading} onPick={onPick} />;
  },
};

/** Which service each of them needs. */
export const MODULE_TYPE_GUARD: Partial<Record<SearchTypeKey, React.ComponentType<{ children: React.ReactNode }>>> = {
  actions: Guard.Rekuest,
  agents: Guard.Rekuest,
  spaces: Guard.Rekuest,
  bloks: Guard.Rekuest,
  rooms: Guard.Alpaka,
  transactions: Guard.Bank,
  streams: Guard.Lovekit,
  'elektro-arraydatasets': Guard.Elektro,
  'elektro-experiments': Guard.Elektro,
  'elektro-files': Guard.Elektro,
  'elektro-mechanisms': Guard.Elektro,
  'elektro-modelcollections': Guard.Elektro,
  'elektro-neuronmodels': Guard.Elektro,
};
