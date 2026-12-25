import { formatDisplay } from "../schematics/quantities";
import { fieldRows, type InspectRow } from "../schematics/inspection";
import {
  answerText,
  combinedText,
  guessText,
  knownText,
  settingName,
  statedOf,
  type Answer,
  type PositionReading,
  type Statement,
} from "./recordingAt";
import { isSource, sourceName, type PathEdgeLike, type PathLike, type PieceLike, type RecordedWithLike } from "./recorded";
import { isZero, merged, routeAt, standingOf, type RoutedElement, type Standing } from "./route";
import {
  toNanometers,
  type DrawnEdge,
  type DrawnElement,
  type DrawnPath,
  type ElementDetail,
  type PartKind,
  type Phase,
} from "../schematics/lightpath/lightPathModel";

/** The light path of one position of a dataset, ready to be drawn: worked out from its recording. */

/** Said by where the light goes, or by the element's own name in the picture. */
const IN_THE_PICTURE: ReadonlySet<string> = new Set(["in_beam", "open", "slot"]);

/** What was said of one part, as a hover card or an inspector lists it. */
export const settingDetails = (
  settings: ReadonlyMap<string, Answer> | undefined,
  skip: ReadonlySet<string> = new Set(),
): ElementDetail[] =>
  [...(settings ?? [])]
    .filter(([name]) => !skip.has(name))
    .map(([name, answer]) => ({
      label: settingName(name),
      value: [answerText({ name, answer }), guessText(answer)].filter(Boolean).join(" · "),
    }));

/** The same with how it is known, where that was said. */
export const settingRows = (settings: ReadonlyMap<string, Answer> | undefined): InspectRow[] =>
  [...(settings ?? [])].map(([name, answer]) => ({
    label: settingName(name),
    value: [answerText({ name, answer }), knownText(answer)]
      .filter(Boolean)
      .join(" · "),
  }));

/** What the machine stated, marked as that: no part was set to it. */
export const claimRows = (stated: readonly Statement[]): InspectRow[] =>
  stated.map(({ name, of, answer }) => ({
    label: of ? `${name}, ${of}` : name,
    value: [answerText({ name, answer }), knownText(answer), "stated"]
      .filter(Boolean)
      .join(" · "),
  }));

const length = (value: string | null | undefined) =>
  value == null ? null : formatDisplay(value, "length");

const duration = (value: string | null | undefined) => (value == null ? null : formatDisplay(value, "time"));
const frequency = (value: string | null | undefined) => (value == null ? null : formatDisplay(value, "frequency"));

/** What a piece is sold as. */
const nominalDetails = ({ nominal }: PieceLike): ElementDetail[] => {
  if (!nominal) return [];
  const { magnification, bands, width, height, reflects, modes, tunable } = nominal;
  // By the names the server has for them.
  const known = new Map(nominal.basis?.map((one) => [one.of, knownText(one)]));
  const said: [string, string | number | null | undefined, string][] = [
    ["sold as", length(nominal.wavelength), "wavelength"],
    ["can be tuned over", tunable && `${length(tunable.min)} – ${length(tunable.max)}`, "tunable"],
    ["bandwidth", length(nominal.bandwidth), "bandwidth"],
    ["pulse length", duration(nominal.pulseWidth), "pulse_width"],
    ["pulses at", frequency(nominal.repetitionRate), "repetition_rate"],
    ["type", nominal.lampType?.toLowerCase().replaceAll("_", " "), "lamp_type"],
    ["magnification", magnification == null ? null : `${magnification}×`, "magnification"],
    ["NA", nominal.numericalAperture, "numerical_aperture"],
    ["immersion", nominal.immersion, "immersion"],
    ["working distance", length(nominal.workingDistance), "working_distance"],
    ["focal length", length(nominal.focalLength), "focal_length"],
    ["passes", bands?.map(({ min, max }) => `${length(min)} – ${length(max)}`).join(", "), "bands"],
    ["reflects", reflects == null ? null : `${Math.round(reflects * 100)} %`, "reflects"],
    ["pixel size", length(nominal.pixelSize), "pixel_size"],
    ["pixels", width && height ? `${width} × ${height}` : null, "width"],
    [modes?.length === 1 ? "only works by" : "can work by", modes?.join(", ").toLowerCase(), "modes"],
  ];
  return said.flatMap(([label, value, name]) =>
    value == null || value === ""
      ? []
      : [{ label, value: [value, known.get(name)].filter((one) => one != null).join(" · ") }],
  );
};

export const nanometres = (answer: Answer | undefined): number | null => {
  const scalar = answer?.scalar;
  return scalar && "number" in scalar && scalar.unit !== null
    ? toNanometers(answerText({ name: "", answer: { ...answer, scalar } }))
    : null;
};

const middle = (min: number | null, max: number | null): number | null =>
  min === null || max === null ? null : (min + max) / 2;

/** The middle of what it let pass: as it was set, else as it is sold when that is one band. */
const bandOf = (piece: PieceLike, said: ReadonlyMap<string, Answer> | undefined): number | null => {
  const set = middle(nanometres(said?.get("band_min")), nanometres(said?.get("band_max")));
  if (set !== null) return set;
  const bands = piece.nominal?.bands ?? [];
  return bands.length === 1 ? middle(toNanometers(bands[0].min), toNanometers(bands[0].max)) : null;
};

/** Of the part that recorded: for how long, and how often. */
const readDetails = ({ duration, repeats, combined }: PositionReading): ElementDetail[] => [
  ...(duration
    ? [
        {
          label: "recorded for",
          value: [answerText({ name: "duration", answer: duration }), guessText(duration)].filter(Boolean).join(" · "),
        },
      ]
    : []),
  ...(repeats > 1 ? [{ label: "repeated", value: `${repeats} times` }] : []),
  ...(combined.length > 0 ? [{ label: "reads", value: combinedText(combined) }] : []),
];

const drawnElement = (
  { id, place, acting, slot }: RoutedElement,
  reading: PositionReading,
  when: string | null,
): DrawnElement => {
  const { said: during, ever, stated } = reading;
  const settings = when ? ever : during;
  const said = settings.get(acting.id);
  const around: ElementDetail[] = [];
  if (when) around.push({ label: "light", value: `${when} this was recorded` });
  if (acting.customKind) around.push({ label: "kind", value: acting.customKind });
  if (slot) {
    const where = slot.piece ? slot.name : `${slot.name}, empty`;
    around.push({ label: acting === place ? "slot" : `slot of ${place.label || place.id}`, value: where });
  } else if (place.kind === "CHANGER" && place.slots?.length) {
    around.push({
      label: "one of",
      value: place.slots.map(({ name, holds }) => holds?.label || holds?.id || name).join(", "),
    });
  }
  if (place.holds) around.push({ label: "carries", value: place.holds.label || place.holds.id });
  if (!when && reading.readout?.part === acting.id) around.push(...readDetails(reading));
  const claimed = claimRows(statedOf(stated, acting.id));
  const nm = nanometres(said?.get("wavelength")) ?? toNanometers(acting.nominal?.wavelength);
  const name = acting.label || acting.id;
  return {
    id,
    label: isSource(acting) ? sourceName(name, nm, "") : name,
    kind: acting.kind as PartKind,
    nm,
    band: bandOf(acting, said),
    pose: acting.pose ?? place.pose,
    // How it was set before what it is sold as.
    details: [
      ...around,
      ...settingDetails(said, IN_THE_PICTURE),
      ...claimed.map(({ label, value }) => ({ label, value: value ?? "" })),
      ...nominalDetails(acting),
    ],
    rows: [
      ...around,
      ...nominalDetails(acting),
      ...settingRows(said),
      ...(acting === place ? [] : settingRows(settings.get(place.id))),
      ...claimed,
      ...(acting.identifiers ?? []).map(({ value }) => ({ label: "identifier", value })),
      ...(acting.pose ? fieldRows({ pose: acting.pose }) : []),
    ],
    when,
  };
};

const PHASES: Record<string, Phase | undefined> = {
  EXCITATION: "illumination",
  DEPLETION: "illumination",
  ACTIVATION: "illumination",
  MANIPULATION: "illumination",
  EMISSION: "detection",
  SCATTER: "detection",
};

/** Which way light of these roles goes. Null: they do not say, as light that is imaged itself goes both. */
const phaseOf = (roles: readonly string[]): Phase | null => {
  const phases = new Set(roles.map((role) => PHASES[role] ?? null));
  return phases.size === 1 ? [...phases][0] : null;
};

const drawnEdge = (
  edge: PathEdgeLike,
  index: number,
  bands: ReadonlyMap<string, number | null>,
  when: string | null,
): DrawnEdge => {
  const roles = edge.roles ?? [];
  const phase = phaseOf(roles);
  return {
    id: `${index}:${edge.source}->${edge.target}`,
    from: edge.source,
    to: edge.target,
    // What leaves a filter on the way out is what it let pass.
    nm: phase === "detection" ? (bands.get(edge.source) ?? null) : null,
    phase,
    note:
      [
        roles.join(", ").toLowerCase(),
        edge.via?.toLowerCase(),
        edge.photons && edge.photons > 1 ? `${edge.photons} photons` : null,
        when,
      ]
        .filter(Boolean)
        .join(" · ") || null,
    when,
  };
};

/**
 * The sources that were on in the same turn, only not while this was recorded:
 * what bleached or activated before. How they stood then, and when that was.
 */
const shoneElsewhen = ({ readout, standings, lightWasFor }: PositionReading) => {
  const held = readout?.held ?? [];
  const shone = held.filter(
    (one) =>
      one.givesLight &&
      (one.relation === "BEFORE" || one.relation === "AFTER") &&
      standings.get(one.part)?.gave === false &&
      !isZero(one.settings.get("power")) &&
      !isZero(one.settings.get("intensity")),
  );
  if (shone.length === 0) return null;
  const blocks = new Set(shone.map(({ block }) => block));
  const then = new Map<string, Standing>(standings);
  // A mirror or a filter may have stood otherwise for them.
  for (const [id, said] of merged(held.filter(({ block }) => blocks.has(block)))) {
    const dark = isZero(said.get("power")) || isZero(said.get("intensity"));
    then.set(id, { ...standingOf(said), gave: dark ? false : null });
  }
  const when = new Set(shone.map(({ relation }) => relation.toLowerCase()));
  return {
    standings: then,
    roles: new Map([
      ...shone.flatMap(({ part, role }) => (role ? [[part, role] as const] : [])),
      ...lightWasFor,
    ]),
    when: [...when].sort().reverse().join(" and "),
  };
};

const wayOf = ({ source, target, via }: PathEdgeLike) => `${source}->${target}|${via ?? ""}`;

/**
 * Null where nothing of the path was used. Light that was on before or after,
 * in the same turn, is there with what only it met, marked as that.
 */
export const recordedPathAt = (recorded: PathLike, reading: PositionReading): DrawnPath | null => {
  const recordedBy = reading.readout?.part ?? null;
  const route = routeAt(recorded, reading.standings, recordedBy, reading.lightWasFor);
  if (route.elements.length === 0) return null;
  const other = shoneElsewhen(reading);
  const whole = other ? routeAt(recorded, other.standings, recordedBy, other.roles) : route;
  const used = new Map(route.elements.map((element) => [element.id, element]));
  const ways = new Set(route.edges.map(wayOf));
  const added = whole.elements.filter(({ id }) => !used.has(id));
  // As the path lists them, so that nothing moves for what was not on.
  const place = new Map(recorded.elements.map(({ id }, index) => [id, index]));
  const elements = [
    ...route.elements.map((element) => drawnElement(element, reading, null)),
    ...added.map((element) => drawnElement(element, reading, other?.when ?? null)),
  ].sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  const bands = new Map(
    elements.flatMap(({ id, kind, band }) => (kind === "FILTER" ? [[id, band] as const] : [])),
  );
  const edges = [
    ...route.edges.map((edge) => ({ edge, when: null })),
    ...whole.edges
      .filter((edge) => !ways.has(wayOf(edge)))
      .map((edge) => ({ edge, when: other?.when ?? null })),
  ];
  return {
    elements,
    edges: edges.map(({ edge, when }, index) => drawnEdge(edge, index, bands, when)),
    raw: route,
  };
};

/** The wavelength each source is sold as, in nanometres. */
export const soldAs = (recordedWith: RecordedWithLike | null | undefined): Map<string, number> =>
  new Map(
    (recordedWith?.elements ?? []).flatMap(({ id, nominal }) => {
      const nm = toNanometers(nominal?.wavelength);
      return nm === null ? [] : [[id, nm] as const];
    }),
  );
