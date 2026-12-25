import type { CtStateLike } from "../schematics/ctScene";
import type { EmPartLike, EmStateLike } from "../schematics/emScene";
import {
  MR_SEQUENCE,
  type MrStateLike,
  type MrStepLike,
} from "../schematics/mrScene";
import type { ProbePartLike, ProbeStateLike } from "../schematics/probeScene";
import type { RigCellLike, RigStateLike } from "../schematics/rigScene";
import { fieldRows, type InspectSection } from "../schematics/inspection";
import { plain, shown } from "../schematics/quantity";
import type { ClaimKind } from "@/lib/mikro/api/graphql";
import type { AxisCoords } from "./coords";
import {
  began,
  isHold,
  isLoop,
  isRead,
  lasted,
  turnLength,
  up,
  walk,
  type Placed,
  type RawAxisLike,
} from "./blocks";
import { isInEffect, untilRead, type HeldPart } from "./reading";
import {
  machinesOf,
  readBy,
  type Component,
  type Connection,
  type Machine,
  type Machines,
} from "./machines";
import { partName } from "./recorded";
import {
  answerText,
  calculatedRows,
  knownText,
  roleText,
  statedOf,
  type Answer,
  type PositionReading,
  type RecordedLike,
  type Statement,
} from "./recordingAt";
import { merged, textOf } from "./route";
import { shortNumber } from "./units";
import type { DrawnPath } from "../schematics/lightpath/lightPathModel";
import { claimRows, recordedPathAt, settingRows } from "./recordedPath";

/**
 * What a dataset was recorded with, as it was set at one position, ready to be
 * drawn: a light path, an MR scanner and its sequence, an electron microscope,
 * a CT scanner, a patch-clamp rig or a probe. One that is several of these has
 * a drawing of each. All of it is worked out from the recording; none of it is
 * stored.
 */
export type Drawing = (
  | { kind: "light"; path: DrawnPath }
  | { kind: "mr"; state: MrStateLike; parts: InspectSection[] }
  | { kind: "em"; state: EmStateLike }
  | { kind: "ct"; state: CtStateLike; parts: InspectSection[] }
  | { kind: "rig"; state: RigStateLike; parts: InspectSection[] }
  | { kind: "probe"; state: ProbeStateLike; parts: InspectSection[] }
) & {
  /** It was there, and nothing of it was used for this. */
  idle?: boolean;
};

const textFor = (answer: Answer | null | undefined): string | null => {
  const said = answer?.scalar;
  if (!said) return null;
  return "number" in said && said.unit === null
    ? shortNumber(said.number)
    : answerText({ name: "", answer });
};

/**
 * One part's settings as the drawings take them. Null: not said, or not known
 * there. What a machine did to it before its read counts as well: a pulse is
 * over by the time of its echo.
 */
const reader = (reading: PositionReading, part: string | undefined) => {
  const settings = part === undefined ? undefined : reading.ever.get(part);
  const scalar = (name: string) => settings?.get(name)?.scalar ?? null;
  return {
    settings,
    /** A quantity, by its symbol: "2.98 ms". */
    text: (name: string): string | null => textFor(settings?.get(name)),
    number: (name: string): number | null => {
      const said = scalar(name);
      return said && "number" in said ? said.number : null;
    },
    isOff: (name: string): boolean => {
      const said = scalar(name);
      return said !== null && "flag" in said && !said.flag;
    },
  };
};

/** What the machine says it came to, during the read before what was only so before or after it. */
const claimed = (
  { stated }: PositionReading,
  kind: `${ClaimKind}`,
  isIts: (part: string | null) => boolean = () => true,
): Answer | undefined => {
  const all = stated.filter((one) => one.kind === kind && isIts(one.part));
  return (all.find(isInEffect) ?? all[0])?.answer;
};
const statedAs = (...asked: Parameters<typeof claimed>): string | null => textFor(claimed(...asked));
const numberOf = (answer: Answer | undefined): number | null => {
  const said = answer?.scalar;
  return said && "number" in said ? said.number : null;
};
/** Of any part but these: said of none, it is of what was recorded. */
const notOf = (parts: ReadonlySet<string>) => (part: string | null) => part === null || !parts.has(part);

const words = (kind: string): string =>
  kind === "GRADIENT" ? "gradient coils" : kind.toLowerCase().replaceAll("_", " ");

/** What a part is, each with how it is known where that was said. */
const ownRows = (part: Component) => {
  const known = new Map(part.basis?.map((one) => [one.of.replaceAll("_", " "), knownText(one)]));
  return fieldRows(part, ["id", "kind", "label", "basis"]).flatMap(({ label, value }) =>
    value === null ? [] : [{ label, value: [value, known.get(label)].filter(Boolean).join(" · ") }],
  );
};

/** What a scanner calls the parts that go by another kind where they are any machine's. */
const IN_A_SCANNER: Readonly<Record<string, string>> = { CONSOLE: "scanner", STAGE: "table", XRAY_TUBE: "tube" };

/** What a part is, how it was set, then what that came to. */
const section = (
  part: Component,
  reading: PositionReading,
  lights?: string,
  kind = words(part.kind),
): InspectSection => ({
  id: `part-${part.id}`,
  part: lights,
  title: partName(part),
  kind,
  rows: [
    ...ownRows(part),
    ...settingRows(reading.ever.get(part.id)),
    ...claimRows(statedOf(reading.stated, part.id)),
  ],
});

/** What was calculated from the read, as parts to look up: no machine did it, so none is lit. */
const calculatedSections = ({ calculated }: PositionReading): InspectSection[] =>
  calculated.map((one, place) => ({
    id: `calculated-${place}`,
    title: "Reconstruction",
    kind: "calculated from what was read",
    rows: calculatedRows(one).map(([label, value]) => ({ label, value })),
  }));

const milliseconds = (seconds: number | null): string | null =>
  seconds === null ? null : `${shortNumber(seconds * 1000)} ms`;

const STEPS: Readonly<Record<string, MrStepLike["kind"]>> = {
  EXCITATION: "EXCITE",
  REFOCUSING: "REFOCUS",
  DIFFUSION: "DIFFUSE",
  SPOILING: "SPOIL",
};

const spoilingOf = (kinds: readonly string[]): string | null => {
  const [pulse, gradient] = [kinds.includes("COIL"), kinds.includes("GRADIENT")];
  if (pulse && gradient) return "RF_AND_GRADIENT";
  if (pulse) return "RF";
  return gradient ? "GRADIENT" : null;
};

type Pulse = { step: MrStepLike; seconds: number | null; held: HeldPart[]; stated: Statement[] };

/** The axis one slice of a stack lies along. */
const isSlice = (axis: string): boolean => axis === "z" || axis === "slice";

/**
 * The loop whose turns are the repetitions. The closest around the read that
 * excites, unless that only goes from slice to slice, or was itself one of
 * several trains an earlier pulse prepared: then the one around that.
 */
const repeatedBy = (around: readonly Placed[]): Placed | undefined => {
  const loops = around.filter(isLoop);
  const excites = ({ block }: Placed) => block.role === "EXCITATION";
  const exciting = loops.filter((one) => walk(one).some(excites));
  const acrossSlices = ({ block }: Placed) =>
    (block.over ?? []).length > 0 && (block.over ?? []).every(({ axis }) => isSlice(axis));
  const closest = exciting.findIndex((one) => !acrossSlices(one));
  if (closest < 0) return exciting[0];
  // Turns the data shows were each a picture of their own, so nothing outside prepared them.
  for (const one of exciting.slice(closest + 1).reverse()) {
    const { over } = one.block;
    const isShown = (over ?? []).some(({ axis }) => !one.raw.has(axis));
    const inner = exciting[exciting.indexOf(one) - 1];
    const prepares = walk(one).some(
      (hold) => isHold(hold) && hold.block.role != null && !walk(inner).includes(hold),
    );
    if (!isShown && prepares) return one;
  }
  return exciting[closest];
};

/**
 * What was played in the repetition a read is in, in order: a hold that says
 * what for is a pulse or a gradient, a read an echo. Times are of the middle,
 * in seconds from that of the excitation; of the lines of one echo train, that
 * of the middle of the frequencies. And how long a repetition took.
 */
const repetitionOf = (
  reading: PositionReading,
  position: AxisCoords,
  echoTrain: number | null,
  isIts: (part: string) => boolean,
) => {
  const { readout } = reading;
  const around = readout ? up(readout.read) : [];
  const turn = repeatedBy(around) ?? around[around.length - 1];
  if (!readout || !turn) return { played: [], repetition: null, echo: null };
  const excites = ({ block }: Placed) => block.role === "EXCITATION";
  const steps = walk(turn).filter(
    (one) =>
      one !== turn &&
      // A flash of a laser beside the scanner is no pulse of its.
      (isRead(one)
        ? one.block.part == null || isIts(one.block.part)
        : isHold(one) && one.block.role != null && (one.block.settings ?? []).every(({ part }) => isIts(part))),
  );
  const excitation = steps.find(excites);
  const echoOf = (read: Placed): number | null => {
    const both = excitation && up(read).find((one) => walk(one).includes(excitation));
    return both ? untilRead(excitation, read, both, position, position) : null;
  };
  const middleOf = (one: Placed): number | null => {
    // Listed first is not when: `at` is counted from the excitation, not from what came first.
    if (!one.block.at && !excites(one)) return null;
    const start = began(one, position, { since: turn });
    return start === null ? null : start + (lasted(one, position) ?? 0) / 2;
  };
  const zero = (excitation && middleOf(excitation)) ?? 0;
  const echo = echoOf(readout.read);
  const played = steps.map((one): Pulse => {
    const { block } = one;
    const held = readout.held.filter((part) => part.block === block.index);
    const stated = reading.stated.filter((claim) => claim.block === block.index);
    const cameTo = (kind: `${ClaimKind}`) => textFor(stated.find((claim) => claim.kind === kind)?.answer);
    const until = held[0]?.untilRead ?? null;
    const middle = middleOf(one);
    const alone = middle === null ? null : middle - zero;
    const seconds = isRead(one)
      ? excitation ? echoOf(one) : alone
      : echo !== null && until !== null ? echo - until : alone;
    const role = block.role ?? null;
    const kind = isRead(one) ? "READ" : (STEPS[role ?? ""] ?? "PREPARE");
    return {
      seconds,
      held,
      stated,
      step: {
        id: `block-${block.index}`,
        kind,
        preparation: kind === "PREPARE" ? role : null,
        at: milliseconds(seconds),
        flipAngle: cameTo("FLIP_ANGLE"),
        bValue: cameTo("B_VALUE"),
        echoTrainLength: kind === "READ" ? echoTrain : null,
        spoiling:
          kind === "SPOIL" ? spoilingOf((block.settings ?? []).map((part) => part.kind)) : null,
      },
    };
  });
  return { played, repetition: turnLength(turn, position), echo };
};

const product = (numbers: readonly (number | null | undefined)[]): number | null => {
  const said = numbers.filter((one) => one != null);
  return said.length > 0 ? said.reduce((all, one) => all * one, 1) : null;
};

const encodingOf = (axes: readonly RawAxisLike[]): MrStateLike["phaseEncoding"] =>
  axes.length > 0 ? { axis: axes[0].becomes[0], reversed: axes[0].reversed ?? false } : null;

/** How the lines were gone through: what the header calls encoding, echo train and acceleration. */
const linesOf = ({ readout }: PositionReading) => {
  const raw = readout ? [...readout.read.raw.values()] : [];
  const given = (readout?.read.block.gives ?? []).filter((axis) => readout?.read.raw.has(axis));
  // One echo goes through the frequencies of the last axis it gives; the others took one each.
  const stepped = raw.filter(({ name }) => name !== given[given.length - 1]);
  const across = stepped.filter(({ becomes }) => becomes.some(isSlice));
  const inPlane = stepped.filter((one) => !across.includes(one));
  const train: RawAxisLike[] = [];
  for (const one of readout ? up(readout.read) : []) {
    if (walk(one).some(({ block }) => block.role === "EXCITATION")) break;
    for (const { axis } of isLoop(one) ? (one.block.over ?? []) : []) {
      const lines = readout?.read.raw.get(axis);
      if (lines) train.push(lines);
    }
  }
  return {
    acquisition: raw.length === 0 ? null : across.length > 0 ? "THREE_D" : "TWO_D",
    phaseEncoding: encodingOf(inPlane),
    sliceEncoding: encodingOf(across),
    acceleration: product(inPlane.map((one) => one.acceleration)),
    echoTrain: train.some(({ size }) => size == null) ? null : product(train.map((one) => one.size)),
  };
};

/** What the machine calls its sequence, and which of its names say the kind of it. */
const sequenceOf = ({ stated }: PositionReading) => {
  const claims = stated.filter(({ kind }) => kind === "SEQUENCE");
  const said = (one: Statement) => textFor(one.answer) ?? "";
  const kinds = (one: Statement) => said(one).split(/[\s,/\\]+/).filter((word) => word in MR_SEQUENCE);
  const name = claims.find((one) => one.of === null && kinds(one).length === 0);
  return { sequence: [...new Set(claims.flatMap(kinds))], sequenceName: name ? said(name) : null };
};

const mrAt = (components: readonly Component[], reading: PositionReading, position: AxisCoords): Drawing => {
  const magnet = components.find((one) => one.kind === "MAGNET");
  const scanner = reader(reading, components.find((one) => one.kind === "CONSOLE")?.id);
  const { acceleration, echoTrain: linesPerEchoTrain, ...lines } = linesOf(reading);
  // A header says how long the train was, and not how the lines went through it.
  const echoTrain = linesPerEchoTrain ?? scanner.number("echo_train_length");
  const { played, repetition, echo } = repetitionOf(reading, position, echoTrain, (part) =>
    components.some(({ id }) => id === part),
  );
  const firstOf = (is: (step: MrStepLike) => boolean) => played.find(({ step }) => is(step));
  const inversion = firstOf((step) => step.preparation === "INVERSION")?.seconds ?? null;
  const excitation = firstOf((step) => step.kind === "EXCITE");
  const together = excitation?.stated.find(({ kind }) => kind === "MULTIBAND_FACTOR");

  const weighting = firstOf((step) => step.kind === "DIFFUSE");
  const gradient = weighting?.held.find((part) => part.settings.has("direction_x"));
  const bValue = weighting?.step.bValue ?? null;
  const direction = ["x", "y", "z"].flatMap((axis) => {
    const said = gradient?.settings.get(`direction_${axis}`)?.scalar;
    return said && "number" in said ? [said.number] : [];
  });

  const state: MrStateLike = {
    ...lines,
    ...sequenceOf(reading),
    fieldStrength: magnet?.fieldStrength ?? null,
    imagingFrequency: scanner.text("imaging_frequency"),
    repetitionTime: milliseconds(repetition),
    echoTime: milliseconds(echo),
    inversionTime: inversion === null || inversion > 0 ? null : milliseconds(-inversion),
    flipAngle: excitation?.step.flipAngle,
    totalReadoutTime: textFor(reading.duration),
    inPlaneAcceleration: acceleration,
    multibandFactor: numberOf(together?.answer),
    diffusion: bValue === null ? null : { bValue, direction },
    steps: played.map(({ step }) => step),
  };

  const names = new Map(components.map((one) => [one.id, partName(one)]));
  // One coil played several pulses, and each came to something else: that is said per pulse.
  const all = reading.readout?.held ?? [];
  const pulses = new Set(all.flatMap(({ block, role }) => (role === null ? [] : [block])));
  const lasting: PositionReading = {
    ...reading,
    ever: merged(all.filter(({ role }) => role === null)),
    stated: reading.stated.filter(({ block }) => block === null || !pulses.has(block)),
  };
  return {
    kind: "mr",
    state,
    parts: [
      ...played.flatMap(({ held, stated, step }): InspectSection[] => {
        const role = held[0]?.role;
        if (!role) return [];
        return [
          {
            id: step.id,
            title: roleText(role),
            kind: held.map((part) => names.get(part.part) ?? part.part).join(", "),
            rows: [...held.flatMap((part) => settingRows(part.settings)), ...claimRows(stated)],
          },
        ];
      }),
      ...calculatedSections(reading),
      ...components.map((one) => section(one, lasting, one === magnet ? "magnet" : undefined, IN_A_SCANNER[one.kind])),
    ],
  };
};

const ctAt = (components: readonly Component[], reading: PositionReading): Drawing => {
  const of = (kind: string) => reader(reading, components.find((one) => one.kind === kind)?.id);
  const gantry = of("GANTRY");
  const tubes = components.filter((one) => one.kind === "XRAY_TUBE");
  const held = (relations: readonly string[]) => (one: Component) =>
    (reading.readout?.held ?? []).some(({ part, relation }) => part === one.id && relations.includes(relation));
  // The tube around the read made this; one held in a turn of its own shone alongside.
  const made = tubes.find(held(["AROUND"])) ?? tubes.find(held(["TOGETHER", "UNKNOWN"])) ?? tubes[0];
  const others = tubes.filter((one) => one !== made);
  const alongside = held(["AROUND", "TOGETHER", "PARALLEL", "UNKNOWN"]);
  const tube = reader(reading, made?.id);
  const filters = components.flatMap((one) =>
    one.kind === "FILTER" && !reader(reading, one.id).isOff("in_beam")
      ? [[one.material || one.label || one.id, shown(one.thickness)].filter(Boolean).join(" ")]
      : [],
  );
  const lit: Record<string, string> = { FILTER: "tube", GANTRY: "gantry", DETECTOR: "detector" };
  const from = reading.calculated.flatMap(({ axes }) => axes).filter(({ by }) => by === "PROJECTION");
  return {
    kind: "ct",
    state: {
      tubeVoltage: tube.text("voltage"),
      tubeCurrent: tube.text("current"),
      exposureTime: textFor(reading.duration),
      exposure: statedAs(reading, "TUBE_CHARGE", notOf(new Set(others.map((one) => one.id)))),
      focalSpot: tube.text("focal_spot"),
      // Nobody says which of several tubes a filter was on.
      filtration: others.length > 0 ? null : filters.join(", ") || null,
      acquisition: statedAs(reading, "ACQUISITION_MODE"),
      pitch: numberOf(claimed(reading, "PITCH")),
      gantryTilt: gantry.text("tilt"),
      gantryAngle: gantry.text("angle"),
      sourceToDetector: gantry.text("source_to_detector"),
      sourceToIsocenter: gantry.text("source_to_isocenter"),
      sliceThickness: statedAs(reading, "SLICE_THICKNESS"),
      convolutionKernel: reading.calculated.find(({ kernel }) => kernel)?.kernel,
      projections: product(from.map(({ size }) => size)),
      doseIndex: statedAs(reading, "CT_DOSE_INDEX"),
      ...(others.length > 0 && {
        tubeName: made.label || made.id,
        otherTubes: others.map((one) => {
          const said = reader(reading, one.id);
          return {
            name: one.label || one.id,
            voltage: said.text("voltage"),
            current: said.text("current"),
            focalSpot: said.text("focal_spot"),
            used: alongside(one),
          };
        }),
      }),
    },
    parts: [
      ...components.map((one) => {
        const other = others.findIndex(({ id }) => id === one.id);
        const drawn = other >= 0 ? `tube-${other + 2}` : one === made ? "tube" : lit[one.kind];
        return section(one, reading, one.kind === "FILTER" && others.length > 0 ? undefined : drawn, IN_A_SCANNER[one.kind]);
      }),
      ...calculatedSections(reading),
    ],
  };
};

/** Heard around the beam, not in it. */
const AROUND: ReadonlySet<string> = new Set(["DARK_FIELD", "HIGH_ANGLE_DARK_FIELD"]);
const SIGNAL: Record<string, string> = {
  BRIGHT_FIELD: "BF",
  DARK_FIELD: "DF",
  HIGH_ANGLE_DARK_FIELD: "HAADF",
  SECONDARY: "SE",
  BACKSCATTERED: "BSE",
  ENERGY_LOSS: "EELS",
  XRAY: "X-ray",
};

const joined = (...said: (string | null | undefined)[]): string | null =>
  said.filter(Boolean).join(" · ") || null;

/** What its drawing calls the parts that are named otherwise next to those of other machines. */
const IN_A_COLUMN: Record<string, EmPartLike["kind"]> = {
  ELECTRON_SOURCE: "SOURCE",
  ELECTRON_LENS: "LENS",
  CAMERA: "DETECTOR",
  CONSOLE: "MICROSCOPE",
};

const emAt = (components: readonly Component[], reading: PositionReading): Drawing => {
  const detector = reading.readout?.part ?? null;
  const parts = components.map((one): EmPartLike => {
    const kind = IN_A_COLUMN[one.kind] ?? (one.kind as EmPartLike["kind"]);
    const said = reader(reading, one.id);
    const signal = textOf(said.settings?.get("signal"));
    const cameTo = (kind: `${ClaimKind}`) => claimed(reading, kind, (part) => part === one.id);
    const magnification = numberOf(cameTo("MAGNIFICATION"));
    const [defocus, distance] = [textFor(cameTo("DEFOCUS")), textFor(cameTo("WORKING_DISTANCE"))];
    const captions: Record<string, string | null> = {
      SOURCE: joined(said.text("voltage"), said.text("current")),
      LENS: joined(
        defocus && `Δf ${defocus}`,
        distance && `WD ${distance}`,
        magnification === null ? null : `${plain(magnification)}×`,
      ),
      ENERGY_FILTER: said.text("energy_width"),
      DETECTOR: joined(signal && (SIGNAL[signal] ?? words(signal)), one.id === detector ? textFor(reading.duration) : null),
      STAGE: joined(said.text("tilt") && `tilt ${said.text("tilt")}`, said.text("temperature"), said.text("bias")),
      ION_COLUMN: joined(one.species, said.text("voltage")),
    };
    const unheard = kind === "DETECTOR" && detector !== null && detector !== one.id;
    const rows = section(one, reading).rows;
    return {
      id: one.id,
      name: one.label || one.id,
      kind,
      role: one.column ?? null,
      used: !said.isOff("in_beam") && !unheard,
      caption: captions[kind] ?? null,
      tilt: said.text("tilt"),
      annular: signal !== null && AROUND.has(signal),
      details: rows.flatMap(({ label, value }) => (value === null ? [] : [{ label, value }])),
      rows,
    };
  });
  // What it was, the specimen that measures the dataset says: here is only what the machine did to it.
  const reached = claimRows(
    reading.stated.filter(({ kind }) => ["DOSE", "DOSE_RATE", "SLICE_THICKNESS"].includes(kind)),
  );
  return {
    kind: "em",
    state: {
      mode: statedAs(reading, "ACQUISITION_MODE"),
      parts,
      specimen: {
        id: "specimen",
        name: "Specimen",
        caption: joined(statedAs(reading, "DOSE"), statedAs(reading, "SLICE_THICKNESS")),
        details: reached.flatMap(({ label, value }) => (value === null ? [] : [{ label, value }])),
        rows: reached,
      },
    },
  };
};

/** What reaches one cell. Anything else outside of it is no patch clamp, and is not drawn as one. */
const ON_A_CELL: ReadonlySet<string> = new Set(["PATCH_PIPETTE", "SHARP"]);
const AMPLIFIES: ReadonlySet<string> = new Set(["HEADSTAGE", "AMPLIFIER"]);

/** What the signal went through after a part, itself included. */
const behind = (part: string, connections: readonly Connection[]): Set<string> => {
  const reached = new Set([part]);
  for (const one of reached) {
    for (const { source, target } of connections) if (source === one) reached.add(target);
  }
  return reached;
};

const electrodeOf = (one: Component) => one.electrodeType ?? null;

const rigAt = (
  components: readonly Component[],
  connections: readonly Connection[],
  reading: PositionReading,
): Drawing | null => {
  const recordedBy = reading.readout?.part ?? null;
  const electrodes = components.filter((one) => electrodeOf(one) !== null);
  // What recorded it, or what was at the end of the wire to that.
  const read =
    recordedBy === null
      ? undefined
      : (electrodes.find((one) => one.id === recordedBy) ??
        electrodes.find((one) => behind(one.id, connections).has(recordedBy)));
  const types = new Set<string | null>((read ? [read] : electrodes).map(electrodeOf));
  const isOnCell = (one: Component) => ON_A_CELL.has(electrodeOf(one) ?? "");
  if (types.has("PROBE") && ![...types].some((type) => type && ON_A_CELL.has(type))) {
    return probeAt(components, connections, reading, read);
  }
  if (electrodes.length > 0 && !electrodes.some(isOnCell)) return null;

  const wired = recordedBy === null ? null : behind(recordedBy, connections);
  const patched = read && isOnCell(read) ? electrodes.filter((one) => one !== read && isOnCell(one)) : [];
  const own = behind(read?.id ?? "", connections);
  const reaches = patched.map((one) => behind(one.id, connections));
  const othersOnly = new Set(reaches.flatMap((parts) => [...parts]).filter((id) => !own.has(id)));

  // The level a cell was held at throughout; of steps in turn, the first.
  const heldBy = (isIts: (one: Component) => boolean) => {
    const amplifiers = new Set(components.filter((one) => AMPLIFIES.has(one.kind) && isIts(one)).map((one) => one.id));
    const held = (reading.readout?.held ?? [])
      .filter((one) => amplifiers.has(one.part) && isInEffect(one))
      .sort((a, b) => Number(b.relation === "AROUND") - Number(a.relation === "AROUND") || a.block - b.block);
    const said = (name: string) => held.find((one) => one.settings.has(name))?.settings.get(name);
    return {
      mode: textOf(said("clamp")),
      holdingPotential: textFor(said("voltage")),
      holdingCurrent: textFor(said("current")),
    };
  };
  const bath = reader(reading, components.find((one) => one.kind === "BATH")?.id);
  const others = patched.map((one, index): RigCellLike => {
    return {
      name: one.label || one.id,
      ...heldBy(({ id }) => reaches[index].has(id)),
      // Said of no part, it is of the cell that was recorded.
      seriesResistance: statedAs(reading, "SERIES_RESISTANCE", (part) => part !== null && reaches[index].has(part)),
    };
  });
  return {
    kind: "rig",
    state: {
      ...heldBy(({ id, kind }) => !wired || wired.has(id) || (wired.size === 1 && kind === "AMPLIFIER")),
      seriesResistance: statedAs(reading, "SERIES_RESISTANCE", notOf(othersOnly)),
      temperature: bath.text("temperature"),
      ...(others.length > 0 && { name: read?.label || read?.id, others }),
    },
    parts: components.map((one) => section(one, reading, one.kind === "BATH" ? "bath" : undefined)),
  };
};

/** What was outside of the cells, in the tissue. */
const probeAt = (
  components: readonly Component[],
  connections: readonly Connection[],
  reading: PositionReading,
  read: Component | undefined,
): Drawing => {
  const probes = components.filter((one) => electrodeOf(one) === "PROBE");
  const wired = behind((read ?? probes[0]).id, connections);
  const part = (one: Component, captions: readonly string[]): ProbePartLike => {
    const { rows } = section(one, reading);
    const said = reader(reading, one.id);
    return {
      id: one.id,
      name: one.label || one.id,
      caption: joined(...captions.map((name) => said.text(name))),
      details: rows.flatMap(({ label, value }) => (value === null ? [] : [{ label, value }])),
    };
  };
  const first = (is: (one: Component) => boolean) => components.find(is);
  const headstage =
    first((one) => one.kind === "HEADSTAGE" && wired.has(one.id)) ?? first((one) => one.kind === "HEADSTAGE");
  const reference = first((one) => electrodeOf(one) === "REFERENCE");
  return {
    kind: "probe",
    state: {
      probes: probes.map((one) => ({
        ...part(one, []),
        contacts: one.contacts ?? null,
        // Nobody says which: then any of them may have.
        read: read === undefined || one === read,
      })),
      headstage: headstage && part(headstage, ["gain", "low_pass"]),
      reference: reference && part(reference, []),
      stimulators: components
        .filter((one) => one.kind === "STIMULATOR")
        .map((one) => part(one, ["current", "voltage"])),
    },
    parts: components.map((one) => section(one, reading, one.id)),
  };
};

/** A reading of which nothing is about one machine: how it stands while another works. */
const resting = (reading: PositionReading): PositionReading => ({
  ...reading,
  readout: null,
  recordedBy: null,
  duration: null,
  calculated: [],
  parts: [],
  stated: [],
  said: new Map(),
  ever: new Map(),
  standings: new Map(),
  lightWasFor: new Map(),
});

const drawn = (
  machine: Machine,
  { light, components, connections }: Machines,
  reading: PositionReading,
  position: AxisCoords,
): Drawing | null => {
  if (machine === "light") {
    const path = light && recordedPathAt(light, reading);
    return path && { kind: "light", path };
  }
  const own = components.get(machine) ?? [];
  if (machine === "mr") return mrAt(own, reading, position);
  if (machine === "em") return emAt(own, reading);
  if (machine === "ct") return ctAt(own, reading);
  return rigAt(own, connections, reading);
};

/**
 * One for each machine it was recorded with. Of several, those that were not
 * used there are idle. None: nobody said, or none of it was used.
 */
export const drawingsAt = (
  { recordedWith }: RecordedLike,
  reading: PositionReading,
  position: AxisCoords,
): Drawing[] => {
  const machines = machinesOf(recordedWith);
  const { all, of } = machines;
  if (all.length < 2) return all.flatMap((one) => drawn(one, machines, reading, position) ?? []);
  const by = readBy(recordedWith, reading.readout?.part ?? null);
  const isHeld = (machine: Machine) =>
    (reading.readout?.held ?? []).some(({ part }) => {
      const its = of.get(part);
      return its?.size === 1 && its.has(machine);
    });
  return all.flatMap((one) => {
    const used = one === by || by === null || isHeld(one) ? drawn(one, machines, reading, position) : null;
    if (used) return [used];
    const idle = drawn(one, machines, resting(reading), position);
    return idle ? [{ ...idle, idle: true }] : [];
  });
};

/** The same for two positions exactly when they are drawn, and described, the same. */
export const drawingKey = (drawing: Drawing): string =>
  JSON.stringify(drawing, (key, value: unknown) => (key === "raw" ? undefined : value));
