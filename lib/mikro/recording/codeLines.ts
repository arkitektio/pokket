import type { AxisCoords } from "./coords";
import { extentOf, narrowed, valueAt, type AxisValueLike, type Extent, type SliceLike } from "./axisValue";
import {
  began,
  covers,
  follows,
  isHold,
  isLoop,
  isRead,
  isReconstruction,
  isRoutine,
  walk,
  type ClaimLike,
  type Placed,
  type SettingsLike,
} from "./blocks";
import { isSeen, pinned, rangeOf, type InView, type Ranging, type Seen } from "./inView";
import type { Relation } from "./reading";
import { recordedParts } from "./recorded";
import {
  answerText,
  calculatedRows,
  claimName,
  combinedText,
  knownText,
  preparedOf,
  roleText,
  scalarText,
  secondsText,
  settingName,
  type PositionReading,
  type RecordedLike,
} from "./recordingAt";
import { shortNumber, unitSymbol } from "./units";
import { soldAs } from "./recordedPath";

/**
 * A recording as it was written, read as code: a line per thing that was said,
 * indented by what it was said in, in the words of the blocks themselves (hold,
 * loop, read, block, reconstruction, routine). It is a record and nothing runs it.
 *
 * Against what is looked at, one probed pixel or all that is on screen, a line
 * is live or not, and one whose value follows an axis says what it came to there.
 */

export type TokenKind = "word" | "part" | "name" | "number" | "text" | "axis" | "note" | "plain";
export type Token = { kind: TokenKind; text: string; /** Of a part that gives light, its wavelength. */ nm?: number };

export type CodeLine = {
  key: string;
  indent: number;
  tokens: Token[];
  /** It holds for something that is looked at. */
  live: boolean;
  /** What it came to there, where the line alone does not say. */
  now: string | null;
  /** A read that made what is looked at. */
  made: boolean;
};

const word = (text: string): Token => ({ kind: "word", text });
const plain = (text: string): Token => ({ kind: "plain", text });
const note = (text: string): Token => ({ kind: "note", text });
const axisToken = (text: string): Token => ({ kind: "axis", text });
const numeral = (text: string): Token => ({ kind: "number", text });
const quoted = (text: string): Token => ({ kind: "text", text: `"${text}"` });

/** Tokens a space apart. */
const spaced = (...groups: (readonly Token[] | null | false | undefined)[]): Token[] =>
  groups
    .filter((group): group is readonly Token[] => Boolean(group && group.length > 0))
    .flatMap((group, index) => (index === 0 ? [...group] : [plain(" "), ...group]));
const listed = (groups: readonly (readonly Token[])[], by = ", "): Token[] =>
  groups.flatMap((group, index) => (index === 0 ? [...group] : [plain(by), ...group]));

const sameUnit = (first: string, last: string): [string, string] => {
  const unit = / \S.*$/.exec(last)?.[0];
  return unit && first.endsWith(unit) ? [first.slice(0, -unit.length), last] : [first, last];
};
/** "2 … 8 mW": the unit once, where both have the same. */
const between = (first: string, last: string): string => sameUnit(first, last).join(" … ");

/** Of a longer list, the first few and how many there are. */
const MOST_LISTED = 6;

const sliceTokens = (slice: SliceLike, extent: Extent): Token[] => {
  const covered = extent[slice.axis] && narrowed(extent, [slice])[slice.axis];
  if (!covered) return [axisToken(slice.axis)];
  if (slice.start == null && slice.stop == null && slice.step == null) return [axisToken(slice.axis)];
  const { first, step, length } = covered;
  const last = first + step * (length - 1);
  return spaced(
    [axisToken(slice.axis)],
    [numeral(length === 1 ? String(first) : `${first} … ${last}`)],
    step !== 1 && length > 1 && [word("step"), plain(" "), numeral(String(step))],
  );
};

const quantityText = (said: string | null | undefined, name?: string): string => {
  const { scalar } = valueAt({ __typename: "ConstantValue", quantity: said }, {}, {});
  return scalar ? scalarText(scalar, name) : (said ?? "?");
};

/** A value as it was said, not what it comes to. */
const valueTokens = (value: AxisValueLike, extent: Extent, name?: string): Token[] => {
  const along = (axes: readonly string[]) => [word("along"), plain(" "), ...listed(axes.map((axis) => [axisToken(axis)]))];
  switch (value.__typename) {
    case "ConstantValue": {
      const { scalar } = valueAt(value, {}, extent);
      if (!scalar) return [note("not known")];
      if ("text" in scalar) return [quoted(scalar.text)];
      return ["flag" in scalar ? word(scalar.flag ? "on" : "off") : numeral(scalarText(scalar, name))];
    }
    case "LinearValue": {
      const start = quantityText(value.start, name);
      if (value.step == null) return spaced([numeral(between(start, quantityText(value.stop, name)))], along([value.axis ?? ""]));
      return spaced([numeral(start)], [plain("+")], [numeral(quantityText(value.step, name))], [word("per"), plain(" "), axisToken(value.axis ?? "")]);
    }
    case "ListValue": {
      const all = value.numbers ?? value.texts ?? value.flags ?? [];
      const some = all.length > MOST_LISTED ? all.slice(0, MOST_LISTED - 1) : all;
      const items = some.map((one): Token[] => {
        if (one === null) return [note("not known")];
        if (typeof one === "string") return [quoted(one)];
        return [typeof one === "boolean" ? word(one ? "on" : "off") : numeral(shortNumber(one))];
      });
      if (some.length < all.length) items.push([note(`… ${all.length} in all`)]);
      return spaced(
        [plain("["), ...listed(items), plain("]")],
        value.unit != null && [numeral(unitSymbol(value.unit))],
        along(value.axes ?? []),
      );
    }
    case "LookupValue":
      return spaced([word("from array")], [numeral(value.dataset ?? "?")], along(value.axes ?? []));
    case "SumValue":
      return listed((value.values ?? []).map((one) => valueTokens(one, extent, name)), " + ");
    case "PiecesValue":
      return listed(
        (value.pieces ?? []).map((piece) =>
          spaced(valueTokens(piece.value, narrowed(extent, piece.where), name), [word("for")], whereTokens(piece.where, extent)),
        ),
        "; ",
      );
    default:
      return [note("something this version cannot show")];
  }
};

const whereTokens = (where: readonly SliceLike[], extent: Extent): Token[] =>
  listed(where.map((slice) => sliceTokens(slice, extent)));

const MOST_WORDS = 4;

const rangingText = (range: Ranging, name?: string): string => {
  if (range.kind === "unknown") return "not known";
  const some = range.gaps ? ", partly not known" : "";
  if (range.kind === "words") {
    const { words } = range;
    return (words.length > MOST_WORDS ? `${words.length} different ones` : words.join(", ")) + some;
  }
  const { least, most, unit } = range;
  const [low, high] = [least, most].map((number) => scalarText({ number, unit }, name));
  return (low === high ? low : between(low, high)) + some;
};

const seenText = (seen: Seen): string => {
  if ("only" in seen) return seen.only.join(", ");
  return seen.from === seen.to ? String(seen.from) : `${seen.from} … ${seen.to}`;
};
/** What is looked at, in words: "c 0, 1 · z 5". */
export const viewText = (view: InView): string =>
  Object.entries(view)
    .map(([axis, seen]) => `${axis} ${seenText(seen)}`)
    .join(" · ");

/** The single positions to ask a recording at for everything that is looked at: one per channel. */
export const askedAt = (view: InView): AxisCoords[] =>
  Object.entries(view).reduce<AxisCoords[]>(
    (all, [axis, seen]) =>
      "only" in seen && seen.only.length > 1
        ? all.flatMap((position) => seen.only.map((one) => ({ ...position, [axis]: one })))
        : all,
    [pinned(view)],
  );

const RELATION: Partial<Record<Relation, string>> = { BEFORE: "before", AFTER: "after", PARALLEL: "alongside" };
const OVERRULED = "set again further in";
const settingKey = (block: number, part: string, name: string) => `${block}|${part}|${name}`;
const claimKey = (block: number | null, { part, kind, name, of }: Pick<ClaimLike, "part" | "kind" | "name" | "of">) =>
  `${block ?? "stated"}|${JSON.stringify([part ?? null, kind, name ?? null, of ?? null])}`;

/**
 * `readings` are the recording's answers at `askedAt(view)`: they say which of
 * several settings of one part won, and have the numbers read out of arrays.
 */
export const recordingCode = (
  dataset: RecordedLike,
  view: InView,
  readings: readonly PositionReading[],
): CodeLine[] => {
  const { placed } = preparedOf(dataset);
  const whole = extentOf(dataset);
  const names = new Map(recordedParts(dataset.recordedWith).map(({ id, name }) => [id, name]));
  const light = soldAs(dataset.recordedWith);
  const partToken = (id: string): Token => ({ kind: "part", text: names.get(id) ?? id, nm: light.get(id) });
  const point = pinned(view);

  // What is live: a read of what is looked at, what is around one, and what ran beside those.
  const reads = new Set(placed.filter((one) => isRead(one) && !one.described && isSeen(covers(one), view)));
  const isLive = (one: Placed): boolean => {
    const inside = walk(one).filter(isRead);
    return inside.length > 0 ? inside.some((read) => reads.has(read)) : isSeen(covers(one), view);
  };
  const asked = readings.flatMap(({ readout }) => (readout && reads.has(readout.read) ? [readout] : []));
  const held = asked.flatMap((readout) => readout.held);
  const answers = new Map([
    ...held.flatMap(({ block, part, settings }) =>
      [...settings].map(([name, answer]) => [settingKey(block, part, name), answer] as const),
    ),
    ...asked.flatMap(({ stated }) => stated.map((one) => [claimKey(one.block, one), one.answer] as const)),
  ]);

  const nowOf = (value: AxisValueLike | null | undefined, extent: Extent, name?: string): string | null => {
    if (!value || (value.__typename !== "LookupValue" && follows(value).length === 0)) return null;
    const range = rangeOf(value, extent, view);
    return range && rangingText(range, name);
  };

  const lines: CodeLine[] = [];
  const add = (key: string, indent: number, tokens: Token[], live: boolean, now: string | null = null, made = false) =>
    lines.push({ key, indent, tokens, live, now: live ? now : null, made });

  const known = (value: AxisValueLike) => {
    const how = knownText(value);
    return how === null ? null : [note(`# ${how}`)];
  };
  const settingLines = (
    key: string,
    indent: number,
    groups: readonly SettingsLike[],
    here: Placed,
    live: boolean,
    { before = [], isHeld = false }: { before?: Token[]; isHeld?: boolean } = {},
  ) => {
    for (const { part, settings } of groups) {
      if (settings.length === 0) add(`${key}|${part}`, indent, spaced(before, [partToken(part)]), live);
      for (const { name, value } of settings) {
        const id = settingKey(here.block.index, part, name);
        const answer = isHeld ? answers.get(id) : undefined;
        // Said again closer to every read of what is looked at.
        const isOverruled = live && isHeld && held.length > 0 && !answer;
        const isRead = value.__typename === "LookupValue" && answer && answer.needs.length === 0;
        const now = isRead ? answerText({ name, answer }) : nowOf(value, here.extent, name);
        const left = [...before, ...(before.length ? [plain(" ")] : []), partToken(part), plain("."), { kind: "name" as const, text: settingName(name) }];
        const pieces = value.__typename === "PiecesValue" ? (value.pieces ?? []) : [];
        if (pieces.length < 2) {
          add(`${key}|${id}`, indent, spaced(left, [plain("=")], valueTokens(value, here.extent, name), known(value)), live && !isOverruled, now);
          if (isOverruled) lines[lines.length - 1].now = OVERRULED;
        } else {
          add(`${key}|${id}`, indent, spaced(left, [plain("=")], known(value)), live && !isOverruled, now);
          if (isOverruled) lines[lines.length - 1].now = OVERRULED;
          pieces.forEach((piece, index) => {
            const box = narrowed(here.extent, piece.where);
            add(
              `${key}|${id}|${index}`,
              indent + 1,
              spaced([word("for")], [...whereTokens(piece.where, here.extent), plain(":")], valueTokens(piece.value, box, name)),
              live && !isOverruled && isSeen(box, view),
            );
          });
        }
      }
    }
  };

  /** What the machine says that came to: of a block, or of the whole recording. */
  const claimLines = (
    block: number | null,
    indent: number,
    claims: readonly ClaimLike[],
    extent: Extent,
    live: boolean,
    before: Token[] = [],
  ) => {
    for (const claim of claims) {
      const { part, of, value } = claim;
      const key = claimKey(block, claim);
      const name = claimName(claim);
      const isOverruled = live && asked.length > 0 && !answers.has(key);
      const about = [part && partToken(part), of && plain(of)].filter((one) => one != null && one !== "");
      const left = [...about.flatMap((one) => [one, plain(".")]), { kind: "name" as const, text: name }];
      add(key, indent, spaced(before, left, [plain("=")], valueTokens(value, extent), known(value)), live && !isOverruled, nowOf(value, extent));
      if (isOverruled) lines[lines.length - 1].now = OVERRULED;
    }
  };

  const inside = (here: Placed, indent: number, isBody: boolean) => {
    if (here.inside.length === 0) return;
    if (isBody) add(`${here.block.index}|do`, indent, [word("do")], isLive(here));
    for (const one of here.inside) blockLines(one, indent + 1);
  };

  const blockLines = (here: Placed, indent: number, told = false) => {
    const { block, around, extent } = here;
    const key = String(block.index);
    const live = isLive(here) && (!told || isSeen(covers(here), view));
    const order = block.how === "IN_TURN" ? [word("in turn")] : block.how === "TOGETHER" ? [word("together")] : null;
    const timed = (before: string, value: AxisValueLike | null | undefined, over: Extent) =>
      value && [word(before), plain(" "), ...valueTokens(value, over)];
    const common = [
      block.where.length > 0 && [word("only"), plain(" "), ...whereTokens(block.where, here.parent?.extent ?? whole)],
      timed("at", block.at, around),
      timed("for", block.duration, extent),
      block.role && [word("as"), plain(" "), { kind: "name" as const, text: roleText(block.role) }],
    ];
    const combined = block.combined && [note(`# ${combinedText([{ how: block.combined, of: null }])}`)];
    const times = [
      ["at", nowOf(block.at, around)],
      ["for", nowOf(block.duration, extent)],
      ["every", nowOf(block.every, extent)],
    ].flatMap(([name, text]) => (text ? [`${name} ${text}`] : []));

    if (isLoop(here)) {
      const over = block.over ?? [];
      const axes = listed(over.map((slice) => sliceTokens(slice, around)));
      const count = block.times != null && [numeral(String(block.times)), plain(" "), word("times")];
      const at = over.flatMap(({ axis }) => (view[axis] ? [`${axis} ${seenText(view[axis])}`] : []));
      add(
        key,
        indent,
        spaced(
          [word("loop")],
          block.name != null && [axisToken(block.name)],
          axes,
          count,
          timed("every", block.every, extent),
          timed("starting at", block.starts, extent),
          ...common,
          order,
          block.ordered === false && [word("in any order")],
          block.triggeredBy != null && [word("waiting for"), plain(" "), partToken(block.triggeredBy)],
          combined,
        ),
        live,
        [...at, ...times].join(" · ") || null,
      );
      inside(here, indent, false);
    } else if (isHold(here)) {
      const relations = here.inside.length > 0 ? [] : held.filter((one) => one.block === block.index).map((one) => RELATION[one.relation]);
      add(key, indent, spaced([word("hold")], ...common, order, combined), live, [relations[0], ...times].filter(Boolean).join(" · ") || null);
      settingLines(key, indent + 1, block.settings ?? [], here, live, { isHeld: true });
      claimLines(block.index, indent + 1, block.stated ?? [], extent, live, [word("stated")]);
      inside(here, indent, true);
    } else if (isRead(here)) {
      const made = reads.has(here);
      const { gives = [], into = [] } = block;
      const start = made ? began(here, point) : null;
      add(
        key,
        indent,
        spaced(
          [word("read")],
          into.length > 0 && whereTokens(into, around),
          block.part != null && [word("with"), plain(" "), partToken(block.part)],
          gives.length > 0 && [word("giving"), plain(" "), ...listed(gives.map((axis) => [axisToken(axis)]))],
          ...common,
          timed("measured at", block.measuredAt, extent),
        ),
        live,
        [start !== null && `after ${secondsText(start)}`, ...times.filter((text) => !text.startsWith("at "))].filter(Boolean).join(" · ") || null,
        made,
      );
      settingLines(key, indent + 1, block.settings ?? [], here, live, { isHeld: true });
      claimLines(block.index, indent + 1, block.stated ?? [], extent, live, [word("stated")]);
    } else if (isReconstruction(here)) {
      add(key, indent, spaced([word("reconstruction")], ...common, order), live);
      const { axes = [], method = null, kernel = null, corrections = [] } = block;
      for (const [left, right] of calculatedRows({ axes: [...axes], method, kernel, corrections: [...corrections] })) {
        const isAxis = axes.some(({ becomes }) => [...becomes].sort().join(", ") === left);
        add(
          `${key}|${left}`,
          indent + 1,
          isAxis
            ? spaced(listed(left.split(", ").map((axis) => [axisToken(axis)])), [word("from")], [numeral(right)])
            : spaced([{ kind: "name", text: left }], [plain("=")], [quoted(right)]),
          live,
        );
      }
      inside(here, indent, true);
    } else if (isRoutine(here)) {
      const parts = block.parts ?? [];
      add(
        key,
        indent,
        spaced(
          [word("routine")],
          block.name != null && [quoted(block.name)],
          parts.length > 0 && [word("with"), plain(" "), ...listed(parts.map((part) => [partToken(part)]))],
          ...common,
        ),
        live,
        times.join(" · ") || null,
      );
      if (block.description) add(`${key}|about`, indent + 1, [note(`# ${block.description}`)], live);
      settingLines(`${key}|found`, indent + 1, block.found ?? [], here, live, { before: [word("found")] });
      if (here.steps.length > 0) {
        add(`${key}|steps`, indent + 1, [word("steps")], live);
        for (const one of here.steps) blockLines(one, indent + 2, true);
      }
      inside(here, indent, true);
    } else if (block.__typename === "RecordedGroup") {
      add(key, indent, spaced([word("block")], ...common, order, combined), live, times.join(" · ") || null);
      inside(here, indent, false);
    } else {
      add(key, indent, [note("# something this version cannot show")], live);
      inside(here, indent, false);
    }
  };

  for (const one of placed) if (!one.parent) blockLines(one, 0);

  const stated = dataset.recording?.stated ?? [];
  if (stated.length > 0) add("stated", 0, [word("stated")], true);
  claimLines(null, 1, stated, whole, true);
  return lines;
};

/** The same as text, to be copied. */
export const codeText = (lines: readonly CodeLine[]): string =>
  lines.map(({ indent, tokens }) => "  ".repeat(indent) + tokens.map(({ text }) => text).join("")).join("\n");
