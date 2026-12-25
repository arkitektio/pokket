import type { Placed } from "./blocks";
import { isHold, isRead } from "./blocks";
import type { InstrumentPart, NominalLike, PathLike, PieceLike, PlaceLike, RecordedWithLike } from "./recorded";

/**
 * The machines an instrument is made of, as each has a drawing of its own. Most
 * are one. A microscope in the bore of an MR scanner is two, and its stage is
 * part of both: what goes to and from a part says which it belongs to.
 */
export const MACHINES = ["light", "mr", "em", "ct", "rig"] as const;
export type Machine = (typeof MACHINES)[number];

/** What only one of them has. */
const OWN: Readonly<Record<string, Machine>> = {
  ...Object.fromEntries(
    [
      "LASER", "LAMP", "LENS", "OBJECTIVE", "MIRROR", "BEAM_SPLITTER", "SCANNER", "PINHOLE",
      "POLARIZER", "WAVEPLATE", "MODULATOR", "DISPERSER",
    ].map((kind) => [kind, "light"] as const),
  ),
  MAGNET: "mr",
  GRADIENT: "mr",
  COIL: "mr",
  SHIM: "mr",
  ELECTRON_SOURCE: "em",
  ELECTRON_LENS: "em",
  CORRECTOR: "em",
  MONOCHROMATOR: "em",
  ENERGY_FILTER: "em",
  ION_COLUMN: "em",
  XRAY_TUBE: "ct",
  GANTRY: "ct",
  ELECTRODE: "rig",
  HEADSTAGE: "rig",
  AMPLIFIER: "rig",
  STIMULATOR: "rig",
  DIGITIZER: "rig",
};
/** What makes one of them there. A digitizer alone is no patch clamp. */
const MAKING: ReadonlySet<string> = new Set(
  Object.keys(OWN).filter((kind) => kind !== "STIMULATOR" && kind !== "DIGITIZER"),
);
const CARRIED: Readonly<Record<string, Machine>> = {
  LIGHT: "light",
  ELECTRON: "em",
  ION: "em",
  XRAY: "ct",
  RADIO: "mr",
  FIELD: "mr",
};
/** What light can meet, besides what is only light's. */
const ALSO_LIGHT: ReadonlySet<string> = new Set([
  "FILTER", "APERTURE", "PHASE_PLATE", "DETECTOR", "CAMERA", "CHANGER", "SAMPLE", "STAGE", "CUSTOM",
]);

/** One part with what it is sold as beside it: how the drawings of all but light take it. */
export type Component = Omit<PieceLike, "nominal" | "identifiers" | "pose"> & NominalLike;
export type Connection = { source: string; target: string };

export type Machines = {
  light: PathLike | null;
  /** The parts of each other machine there is, as they were listed. */
  components: ReadonlyMap<Exclude<Machine, "light">, readonly Component[]>;
  /** What is wired to what, the sample left out. */
  connections: readonly Connection[];
  /** Which there are, in the order they are drawn. */
  all: readonly Machine[];
  /** Which each part is of. */
  of: ReadonlyMap<string, ReadonlySet<Machine>>;
};

const component = ({ nominal, id, kind, label, customKind, manufacturer, model }: InstrumentPart): Component => ({
  id,
  kind,
  label,
  manufacturer,
  model,
  ...(customKind != null && { customKind }),
  ...nominal,
});

/** How a light path spells a kind. */
const pathKind = (kind: string): string => (kind === "CAMERA" ? "CCD" : kind);

/**
 * What light goes through, mikro's `recordkit.instrument.light_path`: a stage
 * stands in the path for the sample on it, and a changer has its pieces in it.
 */
const lightPath = (
  { elements, edges = [] }: RecordedWithLike,
  isThere: (part: InstrumentPart) => boolean,
  holder: ReadonlyMap<string, InstrumentPart>,
): PathLike => {
  const byId = new Map(elements.map((one) => [one.id, one]));
  const piece = ({ id, label, kind, customKind, identifiers, pose, nominal }: InstrumentPart): PieceLike => ({
    id, label, kind: pathKind(kind), customKind, identifiers, pose, nominal,
  });
  const inSlots = (one: InstrumentPart) => holder.get(one.id)?.kind === "CHANGER";
  const there = elements.filter((one) => isThere(one) && !inSlots(one));

  const stands = new Map<string, string>();
  for (const { id } of there.filter(({ kind }) => kind === "SAMPLE")) {
    let around = holder.get(id);
    while (around && around.kind !== "STAGE") around = holder.get(around.id);
    if (around && ![...stands.values()].includes(around.id)) stands.set(id, around.id);
  }
  const on = new Map([...stands].map(([sample, stage]) => [stage, byId.get(sample)!]));

  const listed = elements.filter((one) => on.has(one.id) || (there.includes(one) && !stands.has(one.id)));
  return {
    elements: listed.map((one): PlaceLike => {
      const held = on.get(one.id);
      return {
        ...piece(one),
        ...(held && { holds: piece(held) }),
        ...(one.slots && {
          slots: one.slots.map(({ name, holds }) => {
            const inside = holds == null ? undefined : byId.get(holds);
            return { name, holds: inside ? piece(inside) : null };
          }),
        }),
      };
    }),
    edges: edges
      .filter(({ kind }) => kind === "LIGHT")
      .map(({ source, target, roles, photons, via }) => ({
        source: stands.get(source) ?? source,
        target: stands.get(target) ?? target,
        roles,
        photons,
        via,
      })),
  };
};

const taken = (recordedWith: RecordedWithLike): Machines => {
  const { elements, edges = [] } = recordedWith;
  const kinds = new Set<string>(elements.map(({ kind }) => kind));
  const present = new Set<Machine>([...kinds].filter((kind) => MAKING.has(kind)).map((kind) => OWN[kind]));
  if (edges.some(({ kind }) => kind === "LIGHT")) present.add("light");
  const isLightAlone = [...present].every((one) => one === "light");
  if (isLightAlone && elements.some(({ kind }) => ALSO_LIGHT.has(kind))) present.add("light");
  const all = MACHINES.filter((one) => present.has(one));

  const holder = new Map(
    elements.flatMap((one) =>
      [...(one.holds ?? []), ...(one.slots ?? []).flatMap(({ holds }) => holds ?? [])].map((held) => [held, one] as const),
    ),
  );
  const met = new Map<string, Set<Machine>>();
  const meets = (id: string, machine: Machine) => met.set(id, (met.get(id) ?? new Set()).add(machine));
  for (const { source, target, kind } of edges) {
    const machine = CARRIED[kind];
    if (!machine || !present.has(machine)) continue;
    for (const end of [source, target]) {
      // What it reaches is on something, and that is part of it too.
      for (let one: string | undefined = end; one !== undefined; one = holder.get(one)?.id) meets(one, machine);
      for (const { holds } of elements.find(({ id }) => id === end)?.slots ?? []) if (holds) meets(holds, machine);
    }
  }
  const others = all.filter((one) => one !== "light");
  const of = new Map(
    elements.map((one): [string, ReadonlySet<Machine>] => {
      const own = OWN[one.kind];
      if (own && present.has(own)) return [one.id, new Set([own])];
      // What is joined to nothing may be part of any of them, but light is always said to go somewhere.
      return [one.id, met.get(one.id) ?? new Set(others.length > 0 ? others : all)];
    }),
  );
  const isPart = (machine: Machine) => (one: InstrumentPart) => of.get(one.id)!.has(machine);
  return {
    light: present.has("light")
      ? lightPath(
          recordedWith,
          (one) => isPart("light")(one) && (OWN[one.kind] === "light" || ALSO_LIGHT.has(one.kind)),
          holder,
        )
      : null,
    components: new Map(
      others.map((machine) => [
        machine as Exclude<Machine, "light">,
        elements.filter((one) => one.kind !== "SAMPLE" && isPart(machine)(one)).map(component),
      ]),
    ),
    connections: edges
      .filter(({ kind, source, target }) =>
        kind === "WIRE" && ![source, target].some((end) => elements.find(({ id }) => id === end)?.kind === "SAMPLE"),
      )
      .map(({ source, target }) => ({ source, target })),
    all,
    of,
  };
};

const NONE: Machines = { light: null, components: new Map(), connections: [], all: [], of: new Map() };
const known = new WeakMap<RecordedWithLike, Machines>();

/** Worked out once for each instrument. */
export const machinesOf = (recordedWith: RecordedWithLike | null | undefined): Machines => {
  if (!recordedWith) return NONE;
  const before = known.get(recordedWith);
  if (before) return before;
  const made = taken(recordedWith);
  known.set(recordedWith, made);
  return made;
};

/** Which made the data, by what read it. Null: nobody said, and there are several. */
export const readBy = (recordedWith: RecordedWithLike | null | undefined, part: string | null): Machine | null => {
  const { all, of } = machinesOf(recordedWith);
  const some = part === null ? all : [...(of.get(part) ?? [])];
  return some.length === 1 ? some[0] : null;
};

/** What only a pulse, or a gradient, is held for. */
const PULSES: ReadonlySet<string> = new Set([
  "REFOCUSING", "BLOOD_SUPPRESSION", "DIFFUSION", "FLOW_ENCODING", "SPOILING", "INVERSION", "SATURATION_RECOVERY",
  "T2_PREPARATION", "FAT_SUPPRESSION", "WATER_SUPPRESSION", "MAGNETIZATION_TRANSFER", "SPATIAL_SATURATION", "TAGGING",
  "LABELLING",
]);
/** What acts on spins. */
const ON_SPINS: ReadonlySet<string> = new Set(["COIL", "GRADIENT", "MAGNET", "SHIM"]);
/** What can make data. */
const LISTENING: ReadonlySet<string> = new Set(["DETECTOR", "CAMERA", "ELECTRODE", "HEADSTAGE", "AMPLIFIER"]);

/**
 * Whether a block's `at` says its middle: of a pulse, a gradient and an echo it
 * does, as TE is counted to the middle. A camera beside them began when it says.
 */
export const isCentred = (recordedWith: RecordedWithLike | null | undefined) => {
  const elements = recordedWith?.elements ?? [];
  const kinds = new Map(elements.map((one) => [one.id, one.kind]));
  const heard = new Set(
    elements.flatMap(({ kind, nominal }) =>
      LISTENING.has(kind) || (kind === "COIL" && nominal?.receives !== false) ? [kind] : [],
    ),
  );
  return (here: Placed): boolean => {
    const { block } = here;
    if (isHold(here)) {
      return PULSES.has(block.role ?? "") || (block.settings ?? []).some(({ kind }) => ON_SPINS.has(kind));
    }
    if (!isRead(here)) return false;
    return block.part != null ? kinds.get(block.part) === "COIL" : heard.size === 1 && heard.has("COIL");
  };
};
