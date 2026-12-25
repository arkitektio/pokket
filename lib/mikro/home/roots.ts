import { ArrayDatasetSpec, LineageNodeKind, type HomeRootDetailsQuery, type HomeRootsQuery, type HomeTileFragment, type MeasuredRootFilter, type ReadFilterInput } from '@/lib/mikro/api/graphql';
import { bytesLabel, shapeLabel } from '@/lib/mikro/format';

/**
 * Mikro's home, as orkestrator's (`mikro/components/home`): the newest data
 * that came from nowhere else here, a file as a card with the images
 * converted out of it, an image or a table that came on its own as its own.
 */

/** How many roots one page asks for. */
export const HOME_PAGE = 12;

type Root = HomeRootsQuery['roots'][number];

export type HomeCard = {
  key: string;
  kind: LineageNodeKind;
  id: string;
  name: string;
  createdAt: string | null;
  /** The pictures it shows, three at most. */
  tiles: HomeTileFragment[];
  /** How many more images the file has than it shows. */
  hidden: number;
  /** One line on what it is: its images, its size, its axes. */
  detail: string;
};

const idsOf = (roots: readonly Root[], kind: LineageNodeKind) => roots.filter((root) => root.kind === kind).map((root) => root.rootId);

/** What `HomeRootDetails` is asked for a page of roots; null when there is nothing to ask. */
export const detailVariables = (roots: readonly Root[]) => {
  const files = idsOf(roots, LineageNodeKind.File);
  const datasets = idsOf(roots, LineageNodeKind.Dataset);
  const tables = idsOf(roots, LineageNodeKind.TableDataset);
  if (!files.length && !datasets.length && !tables.length) return null;
  return { files, datasets, tables, hasFiles: files.length > 0, hasDatasets: datasets.length > 0, hasTables: tables.length > 0 };
};

/** A page's cards, in the roots' order. One whose details did not come is left out. */
export const cardsOf = (roots: readonly Root[], details: HomeRootDetailsQuery | null | undefined): HomeCard[] => {
  const files = new Map((details?.files ?? []).map((file) => [file.id, file]));
  const datasets = new Map((details?.arrayDatasets ?? []).map((dataset) => [dataset.id, dataset]));
  const tables = new Map((details?.tableDatasets ?? []).map((table) => [table.id, table]));
  return roots.flatMap((root): HomeCard[] => {
    const card = { key: root.key, kind: root.kind, id: root.rootId, name: root.name, createdAt: root.createdAt ?? null, tiles: [], hidden: 0 };
    if (root.kind === LineageNodeKind.File) {
      const file = files.get(root.rootId);
      if (!file) return [];
      const tiles = file.derivedContainers.flatMap(({ container }) => (container.__typename === 'ArrayDataset' ? [container] : []));
      const images = file.seriesCount ? `${file.seriesCount} ${file.seriesCount === 1 ? 'image' : 'images'}` : '';
      return [{ ...card, tiles, hidden: Math.max(0, file.seriesCount - tiles.length), detail: [images, bytesLabel(file.size)].filter(Boolean).join(' · ') }];
    }
    if (root.kind === LineageNodeKind.Dataset) {
      const dataset = datasets.get(root.rootId);
      return dataset ? [{ ...card, tiles: [dataset], detail: shapeLabel(dataset.shape, dataset.axisNames) }] : [];
    }
    const table = tables.get(root.rootId);
    return table ? [{ ...card, detail: table.axisNames.join(' × ') || 'Table' }] : [];
  });
};

/** Pages one after another; what a later one repeats (something new pushed the list down) is shown once. */
export const joinPages = (pages: readonly (readonly HomeCard[])[]): HomeCard[] => {
  const seen = new Set<string>();
  return pages.flat().filter((card) => !seen.has(card.key) && !!seen.add(card.key));
};

export type HomeRow = { key: string; wide: boolean; cards: HomeCard[] };

/**
 * The cards in rows of two; a file of several images takes a row of its own.
 * One left without a neighbour by that takes the next single card, so the
 * order bends by a place and no gap is left.
 */
export const rowsOf = (cards: readonly HomeCard[]): HomeRow[] => {
  const rows: HomeRow[] = [];
  let waiting: HomeRow | null = null;
  for (const card of cards) {
    if (card.tiles.length > 1) {
      rows.push({ key: card.key, wide: true, cards: [card] });
    } else if (waiting) {
      waiting.cards.push(card);
      waiting = null;
    } else {
      waiting = { key: card.key, wide: false, cards: [card] };
      rows.push(waiting);
    }
  }
  return rows;
};

// ---- Filters ----

/** Someone or something picked in a sheet, with the name it was listed by. */
export type Picked = { value: string; label: string } | null;

export const SPECS = [
  { key: 'any', label: 'Anything' },
  { key: ArrayDatasetSpec.Image, label: 'Images' },
  { key: ArrayDatasetSpec.Volume, label: 'Volumes' },
  { key: ArrayDatasetSpec.Timeseries, label: 'Timelapses' },
  { key: ArrayDatasetSpec.Multichannel, label: 'Multichannel' },
  { key: ArrayDatasetSpec.Spectral, label: 'Spectral' },
  { key: ArrayDatasetSpec.Flim, label: 'Lifetime' },
] as const;

export const SPANS = [
  { key: 'any', label: 'Any time' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'year', label: 'This year' },
] as const;

/** Which time a span is read against. */
export const TIMES = [
  { key: 'acquired', label: 'Acquired' },
  { key: 'created', label: 'Came in' },
] as const;

export type HomeFilterState = {
  search: string;
  user: Picked;
  collaboration: Picked;
  app: Picked;
  specimen: Picked;
  spec: (typeof SPECS)[number]['key'];
  span: (typeof SPANS)[number]['key'];
  time: (typeof TIMES)[number]['key'];
};

export const NO_FILTERS: HomeFilterState = { search: '', user: null, collaboration: null, app: null, specimen: null, spec: 'any', span: 'any', time: 'acquired' };

/** When a span starts: a week is today and the six days before, a month and a year likewise. */
export const spanStart = (span: HomeFilterState['span'], today: Date): Date | null => {
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  if (span === 'today') return new Date(year, month, day);
  if (span === 'week') return new Date(year, month, day - 6);
  if (span === 'month') return new Date(year, month, day - 29);
  if (span === 'year') return new Date(year, month, day - 364);
  return null;
};

/**
 * The filters as the server takes them. What does not narrow is left out, never
 * sent as null. `read` is how it was recorded, as the "Recorded with" sheet asks.
 */
export const homeRootFilter = (state: HomeFilterState, today: Date, read?: ReadFilterInput): MeasuredRootFilter => {
  const search = state.search.trim();
  const after = spanStart(state.span, today)?.toISOString();
  return {
    ...(search ? { search } : {}),
    ...(state.user ? { owner: state.user.value } : {}),
    ...(state.collaboration ? { collaboration: state.collaboration.value } : {}),
    ...(state.app ? { app: state.app.value } : {}),
    ...(state.spec === 'any' ? {} : { spec: [state.spec] }),
    // What it is part of counts: a cell of a brain slice is from a brain slice.
    ...(state.specimen ? { about: { withinKinds: [state.specimen.value] } } : {}),
    ...(read ? { read } : {}),
    ...(after ? (state.time === 'acquired' ? { acquiredAfter: after } : { createdAfter: after }) : {}),
  };
};
