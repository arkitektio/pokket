import type {
  BlockOrder,
  ClaimKind,
  Combination,
  HoldRole,
  ReconstructedBy,
  InstrumentElementKind,
} from "@/lib/mikro/api/graphql";
import type { AxisValueLike, SliceLike } from "./axisValue";
import type { BlockLike, ClaimLike, RawAxisLike, RecordingLike, SettingsLike } from "./blocks";

/** Recordings for tests, said as a tree and handed over as the list the server sends. */

type Said = string | number | boolean | AxisValueLike;
type Tree = {
  block: Omit<BlockLike, "index" | "where"> & Partial<Pick<BlockLike, "where">>;
  do: Tree[];
  steps?: Tree[];
};

const QUANTITY = /^-?[\d.]+(e-?\d+)? [a-zA-Z]/;
export const value = (said: Said): AxisValueLike => {
  if (typeof said === "number") return { __typename: "ConstantValue", number: said };
  if (typeof said === "boolean") return { __typename: "ConstantValue", flag: said };
  if (typeof said !== "string") return said;
  return QUANTITY.test(said)
    ? { __typename: "ConstantValue", quantity: said }
    : { __typename: "ConstantValue", text: said };
};
export const along = (axis: string, values: Partial<AxisValueLike>): AxisValueLike => ({
  __typename: "ListValue",
  axes: [axis],
  ...values,
});
export const ramp = (axis: string, start: string, to: { stop: string } | { step: string }): AxisValueLike => ({
  __typename: "LinearValue",
  axis,
  start,
  ...to,
});

export const of = (
  kind: `${InstrumentElementKind}`,
  part: string,
  settings: Record<string, Said> = {},
): SettingsLike => ({
  kind: kind as InstrumentElementKind,
  part,
  settings: Object.entries(settings).map(([name, said]) => ({ name, value: value(said) })),
});

/** What the machine says it came to: which, of which part, how much, and of what of several. */
type Claimed = [`${ClaimKind}`, string | null, Said, string?];
const claims = (stated: readonly Claimed[]): ClaimLike[] =>
  stated.map(([kind, part, said, of]) => ({ kind: kind as ClaimKind, part, of, value: value(said) }));

type Common = {
  at?: string | AxisValueLike;
  how?: `${BlockOrder}`;
  combined?: `${Combination}`;
};
const common = ({ at, how = "UNKNOWN", combined }: Common) => ({
  at: at === undefined ? null : value(at),
  how: how as BlockOrder,
  combined: combined as Combination | undefined,
});

/** Over axes of the dataset, or `times` over none of them. */
export const loop = (
  over: string[],
  inside: Tree[],
  {
    every,
    starts,
    times,
    name,
    ...more
  }: Common & { every?: string; starts?: Said; times?: number; name?: string } = {},
): Tree => ({
  block: {
    __typename: "RecordedLoop",
    ...common(more),
    over: over.map((axis) => ({ axis })),
    every: every === undefined ? null : value(every),
    starts: starts === undefined ? null : value(starts),
    times,
    name,
  },
  do: inside,
});

export const hold = (
  settings: SettingsLike[],
  {
    duration,
    role,
    stated = [],
    ...more
  }: Common & { duration?: Said; role?: `${HoldRole}`; stated?: Claimed[] },
  inside: Tree[] = [],
): Tree => ({
  block: {
    __typename: "RecordedHold",
    ...common(more),
    settings,
    stated: claims(stated),
    duration: duration === undefined ? null : value(duration),
    role: role as HoldRole | undefined,
  },
  do: inside,
});

export const read = (
  part: string | null,
  {
    into = {},
    gives = ["y", "x"],
    duration,
    settings = [],
    stated = [],
    at,
  }: {
    into?: Record<string, number>;
    gives?: string[];
    duration?: Said;
    settings?: SettingsLike[];
    stated?: Claimed[];
    at?: string | AxisValueLike;
  } = {},
): Tree => ({
  block: {
    __typename: "RecordedRead",
    ...common({ at }),
    part,
    gives,
    settings,
    stated: claims(stated),
    into: Object.entries(into).map(([axis, start]) => ({ axis, start, stop: start + 1 })),
    duration: duration === undefined ? null : value(duration),
  },
  do: [],
});

export const block = (how: `${BlockOrder}`, inside: Tree[], at?: string, combined?: Common["combined"]): Tree => ({
  block: { __typename: "RecordedGroup", ...common({ how, at, combined }) },
  do: inside,
});

/** An axis of what was read, as frequencies unless it says otherwise. */
export const raw = (
  name: string,
  size: number | null,
  becomes: string[],
  { by = "FOURIER", ...more }: Omit<Partial<RawAxisLike>, "by"> & { by?: `${ReconstructedBy}` } = {},
): RawAxisLike => ({ name, size, becomes, by: by as ReconstructedBy, ...more });

/** Around the reads that axes of the dataset were calculated from. */
export const reconstruction = (
  axes: RawAxisLike[],
  inside: Tree[],
  {
    method,
    kernel,
    corrections,
    ...more
  }: Omit<Common, "combined"> & { method?: string; kernel?: string; corrections?: string[] } = {},
): Tree => ({
  block: { __typename: "RecordedReconstruction", ...common(more), axes, method, kernel, corrections },
  do: inside,
});

/** Something that worked by itself: once, or while what is in its `do` ran. Its steps are only told of. */
export const routine = (
  name: string,
  parts: string[],
  {
    where = [],
    description,
    found = [],
    duration,
    steps = [],
    ...more
  }: Common & {
    where?: SliceLike[];
    description?: string;
    found?: SettingsLike[];
    duration?: Said;
    steps?: Tree[];
  } = {},
  inside: Tree[] = [],
): Tree => ({
  block: {
    __typename: "RecordedRoutine",
    ...common(more),
    where,
    name,
    parts,
    description,
    found,
    duration: duration === undefined ? null : value(duration),
  },
  do: inside,
  steps,
});

const listed = (tree: Tree, parent: number | null, blocks: BlockLike[]): BlockLike[] => {
  const index = blocks.length;
  const { block, do: inside, steps = [] } = tree;
  const here: BlockLike = { where: [], ...block, index, parent };
  blocks.push(here);
  // As the server does: its steps come first.
  const told = steps.map((one) => {
    const { length } = blocks;
    listed(one, index, blocks);
    return length;
  });
  if (block.__typename === "RecordedRoutine") here.steps = told;
  for (const one of inside) listed(one, index, blocks);
  return blocks;
};

export const recording = (
  root: Tree,
  { startedAt, stated = [] }: { startedAt?: string; stated?: Claimed[] } = {},
): RecordingLike => ({
  startedAt,
  blocks: listed(root, null, []),
  stated: claims(stated),
});
