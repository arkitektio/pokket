import type { ApolloClient, TypedDocumentNode } from "@apollo/client";
import {
  UserOptionsDocument,
  type UserOptionsQuery,
  type UserOptionsQueryVariables,
} from "@/lib/lok/api/graphql";
import {
  GetAnnotationsDocument,
  GetArrayDatasetsDocument,
  GetChartsDocument,
  GetEntitiesDocument,
  GetEntityKindsDocument,
  GetFilesDocument,
  GetFoldersDocument,
  GetLensesDocument,
  GetScenesDocument,
  GetStoragesDocument,
  GetTableDatasetsDocument,
  Ordering,
} from "@/lib/mikro/api/graphql";
import {
  ActionsDocument,
  AgentOptionsDocument,
  type AgentOptionsQuery,
  type AgentOptionsQueryVariables,
  DescriptorOperator,
  ListTasksDocument,
  type ListTasksQuery,
  type ListTasksQueryVariables,
} from "@/lib/rekuest/api/graphql";
import { RecentRoomsDocument, type RecentRoomsQuery, type RecentRoomsQueryVariables } from "@/lib/alpaka/api/graphql";

/**
 * Which objects of a structure there are, for a picker that names none of its
 * own (orkestrator's module `optionSources`, gathered here: pokket has no
 * module registry). Each answers over its own service's client, which the
 * caller resolves, and is keyed by the structure identifier it lists.
 */

/** One candidate, as a search answers it. */
export type StructureOption = {
  value: string;
  label: string;
  description?: string;
  /** A heading the option is listed under. */
  group?: string | null;
  /** A dot per entry, RGBA 0..255. */
  colors?: readonly (readonly number[] | null)[] | null;
};

/** One of an action input's descriptor constraints (`port.requires`). */
export type DescriptorConstraint = { key: string; operator: string; value?: unknown };

/**
 * A constraint as a query variable: only what `DescriptorConstraintInput`
 * has. One read from a port carries `__typename`, which the server refuses.
 */
export const constraintInput = ({ key, operator, value }: DescriptorConstraint): DescriptorConstraint =>
  value === undefined ? { key, operator } : { key, operator, value };

export type StructureSearch = {
  /** What the user typed. */
  search?: string;
  /** The ids to resolve, instead of a listing. */
  values?: string[];
  /** The constraints of the input being filled, for a source that honours them. */
  requires?: readonly DescriptorConstraint[];
  /** A page of the listing; a source without paging answers its first page. */
  limit?: number;
  offset?: number;
};

export type OptionSource = {
  identifier: string;
  /** The service key whose client answers. */
  service: string;
  /** The source narrows a listing to an input's `requires`; one without it is never handed any. */
  honoursRequires?: boolean;
  /** The source answers `limit` and `offset`, so a picker may ask for more. */
  paged?: boolean;
  search: (client: ApolloClient<unknown>, args: StructureSearch) => Promise<StructureOption[]>;
};

const PAGE = 25;

/** By id when the picker resolves what it already holds, by text otherwise. */
const filtersFor = ({ search, values }: StructureSearch) =>
  values?.length ? { ids: values } : search ? { search } : undefined;

/** The page asked for; every id asked to resolve, in one page. */
const paginationFor = ({ values, limit, offset }: StructureSearch) =>
  values?.length ? { limit: values.length, offset: 0 } : { limit: limit ?? PAGE, offset: offset ?? 0 };

type Row = { id: string; name?: string | null; label?: string | null; description?: string | null };

/**
 * A source over one of a service's listings that filter by `ids` and
 * `search` and page by offset (mikro's `GetLenses` and the like): the rows
 * under `field`, each named by `name` (or `label`), unnamed ones by noun and id.
 */
const listing = <V extends Record<string, unknown>>({
  identifier,
  service,
  document,
  field,
  noun,
  filterKey = "filters",
  ordering,
  describe,
}: {
  identifier: string;
  service: string;
  document: TypedDocumentNode<any, V>;
  field: string;
  noun: string;
  filterKey?: string;
  ordering?: unknown;
  describe?: (row: any) => string | undefined;
}): OptionSource => ({
  identifier,
  service,
  paged: true,
  search: async (client, args) => {
    // `no-cache`: a picker is opened to find what was just made.
    const { data } = await client.query({
      query: document,
      variables: {
        [filterKey]: filtersFor(args),
        pagination: paginationFor(args),
        ...(ordering ? { ordering } : {}),
      } as unknown as V,
      fetchPolicy: "no-cache",
    });
    const rows = ((data as Record<string, unknown> | undefined)?.[field] ?? []) as Row[];
    return rows.map((row) => ({
      value: String(row.id),
      label: row.name || row.label || `Unnamed ${noun} (${row.id})`,
      description: describe?.(row) ?? row.description ?? undefined,
    }));
  },
});

const NEWEST = [{ createdAt: Ordering.Desc }];

const OPERATORS: ReadonlySet<string> = new Set(Object.values(DescriptorOperator));

const isOperator = (operator: string): operator is DescriptorOperator => OPERATORS.has(operator);

export const OPTION_SOURCES: readonly OptionSource[] = [
  listing({ identifier: "@mikro/arraydataset", service: "mikro", document: GetArrayDatasetsDocument, field: "arrayDatasets", noun: "dataset", ordering: NEWEST }),
  listing({ identifier: "@mikro/scene", service: "mikro", document: GetScenesDocument, field: "scenes", noun: "scene", ordering: [{ id: Ordering.Desc }] }),
  listing({ identifier: "@mikro/lens", service: "mikro", document: GetLensesDocument, field: "lenses", noun: "lens", ordering: NEWEST }),
  listing({ identifier: "@mikro/folder", service: "mikro", document: GetFoldersDocument, field: "folders", noun: "folder" }),
  listing({
    identifier: "@mikro/file",
    service: "mikro",
    document: GetFilesDocument,
    field: "files",
    noun: "file",
    describe: (file: { contentType?: string | null }) => file.contentType ?? undefined,
  }),
  listing({ identifier: "@mikro/tabledataset", service: "mikro", document: GetTableDatasetsDocument, field: "tableDatasets", noun: "table" }),
  listing({ identifier: "@mikro/chart", service: "mikro", document: GetChartsDocument, field: "charts", noun: "chart", ordering: NEWEST }),
  listing({ identifier: "@mikro/annotation", service: "mikro", document: GetAnnotationsDocument, field: "annotations", noun: "annotation" }),
  listing({
    identifier: "@mikro/entity",
    service: "mikro",
    document: GetEntitiesDocument,
    field: "entities",
    noun: "entity",
    ordering: NEWEST,
    describe: (entity: { kind?: { label?: string } }) => entity.kind?.label,
  }),
  listing({ identifier: "@mikro/entitykind", service: "mikro", document: GetEntityKindsDocument, field: "entityKinds", noun: "kind", ordering: NEWEST }),
  listing({ identifier: "@mikro/storage", service: "mikro", document: GetStoragesDocument, field: "storages", noun: "storage", ordering: NEWEST }),
  listing({
    identifier: "@rekuest/action",
    service: "rekuest",
    document: ActionsDocument,
    field: "actions",
    noun: "action",
    describe: (action: { app?: { identifier?: string } }) => action.app?.identifier,
  }),
  {
    identifier: "@rekuest/task",
    service: "rekuest",
    paged: true,
    search: async (client, args) => {
      const { data } = await client.query<ListTasksQuery, ListTasksQueryVariables>({
        query: ListTasksDocument,
        variables: { filter: args.values?.length ? { ids: args.values } : undefined, pagination: paginationFor(args) },
        fetchPolicy: "no-cache",
      });
      return (data?.tasks ?? []).map((task) => ({
        value: task.id,
        label: task.reference || `${task.action.name} (${task.id})`,
        description: task.action.name,
      }));
    },
  },
  {
    identifier: "@alpaka/room",
    service: "alpaka",
    paged: true,
    search: async (client, args) => {
      const { data } = await client.query<RecentRoomsQuery, RecentRoomsQueryVariables>({
        query: RecentRoomsDocument,
        variables: { filter: filtersFor(args), pagination: paginationFor(args) },
        fetchPolicy: "no-cache",
      });
      return (data?.rooms ?? []).map((room) => ({
        value: room.id,
        label: room.title || `Untitled chat (${room.id})`,
        description: room.description ?? undefined,
      }));
    },
  },
  {
    // An agent input hands its `requires` on: a supervisor's actions take
    // only the agents that name it (`@rekuest/supervisor`).
    identifier: "@rekuest/agent",
    service: "rekuest",
    honoursRequires: true,
    search: async (client, { search, values, requires }) => {
      const constraints = (requires ?? []).flatMap(({ key, operator, value }) =>
        isOperator(operator) ? [{ key, operator, value }] : [],
      );
      const { data } = await client.query<AgentOptionsQuery, AgentOptionsQueryVariables>({
        query: AgentOptionsDocument,
        variables: {
          search: search || undefined,
          values: values?.length ? values : undefined,
          requires: constraints.length ? constraints : undefined,
        },
        fetchPolicy: "no-cache",
      });
      return data?.options ?? [];
    },
  },
  {
    identifier: "@lok/user",
    service: "lok",
    search: async (client, { search, values }) => {
      const { data } = await client.query<UserOptionsQuery, UserOptionsQueryVariables>({
        query: UserOptionsDocument,
        variables: { search: search || undefined, values: values?.length ? values : undefined },
        fetchPolicy: "no-cache",
      });
      return data?.options ?? [];
    },
  },
];

/** The source that lists `identifier`, if pokket has one. */
export const findOptionSource = (identifier: string): OptionSource | undefined =>
  OPTION_SOURCES.find((source) => source.identifier === identifier);
