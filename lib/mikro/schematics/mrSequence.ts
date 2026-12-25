import type { MrStateLike, MrStepLike } from "./mrScene";
import { angleText, degrees, millis, shown } from "./quantity";

/**
 * The pulse-sequence diagram of one MR acquisition, laid out for a panel:
 * the RF line (preparations, excitation, refocusing), the gradients that
 * weight or spoil when there are any, and the signal (FID, the echoes or an
 * echo train), with TI / TE / TR as brackets under them.
 *
 * TR is tens to thousands of times TE, so time is not drawn to one scale:
 * each interval gets its own stretch of the axis, and the long wait to the
 * next excitation is broken (//). The brackets carry the real values.
 *
 * What is drawn is the steps that were played. A record that lists none has
 * them worked out from its times and families (`stepsOf`): no TI, no inversion
 * pulse; no TR, no second excitation; no diffusion, no gradient row.
 */

export type SeqTone = "rf" | "signal" | "grad" | "axis";
export type SeqPath = { id: string; points: [number, number][]; tone: SeqTone; faint?: boolean; closed?: boolean };
export type SeqText = { id: string; x: number; y: number; text: string; anchor: "start" | "middle" | "end"; tone?: SeqTone; faint?: boolean };
export type SeqSpan = { id: string; x0: number; x1: number; y: number; text: string; breakAt?: number };
export type SeqRow = { id: "rf" | "grad" | "signal"; y: number; label: string };

export type SequenceLayout = {
  width: number;
  height: number;
  rows: SeqRow[];
  paths: SeqPath[];
  texts: SeqText[];
  spans: SeqSpan[];
};

export const SEQ_WIDTH = 100;
const LABEL_W = 14;
const ROW_H = 13;
const AMP = 5.2;
const SPAN_H = 6.5;
/** Stretches of the axis per interval (not to one scale; see above). */
const W_TI = 20;
const W_TE = 30;
/** A preparation whose time before the excitation nobody stated. */
const W_PREP = 11;
/** From one readout to the next. */
const W_NEXT = 14;
const W_TAIL = 9;
const BREAK_GAP = 5;

const sinc = (x0: number, y0: number, width: number, amp: number): [number, number][] =>
  Array.from({ length: 41 }, (_, index) => {
    const t = (index / 40) * 2 - 1;
    const arg = 3 * Math.PI * t;
    const value = t === 0 ? 1 : Math.sin(arg) / arg;
    return [x0 + (t * width) / 2, y0 - value * amp];
  });

/** A decaying, oscillating echo (or a free induction decay, `oneSided`). */
const echo = (x0: number, y0: number, width: number, amp: number, oneSided = false): [number, number][] =>
  Array.from({ length: 49 }, (_, index) => {
    const t = oneSided ? index / 48 : (index / 48) * 2 - 1;
    const envelope = oneSided ? Math.exp(-t * 3.2) : Math.exp(-((t / 0.42) ** 2));
    return [x0 + (oneSided ? t * width : (t * width) / 2), y0 - envelope * Math.cos(t * 9) * amp];
  });

const trapezoid = (x0: number, y0: number, width: number, amp: number): [number, number][] => {
  const ramp = width * 0.18;
  return [
    [x0 - width / 2, y0],
    [x0 - width / 2 + ramp, y0 - amp],
    [x0 + width / 2 - ramp, y0 - amp],
    [x0 + width / 2, y0],
  ];
};

/** What a preparation is written as over its pulse. */
const PREPARATION: Record<string, string> = {
  INVERSION: "180°",
  SATURATION_RECOVERY: "sat",
  T2_PREPARATION: "T2",
  FAT_SUPPRESSION: "fat",
  WATER_SUPPRESSION: "water",
  MAGNETIZATION_TRANSFER: "MT",
  SPATIAL_SATURATION: "band",
  TAGGING: "tag",
  LABELLING: "label",
};

/** The steps that were played: those listed, or what the times and families say there were. */
export const stepsOf = (state: MrStateLike): MrStepLike[] => {
  if (state.steps?.length) return [...state.steps];
  const { sequence, repetitionTime, echoTime, inversionTime, flipAngle, diffusion } = state;
  const families = new Set(sequence ?? []);
  const timed = [repetitionTime, echoTime, inversionTime].some((time) => millis(time) != null);
  if (!timed && degrees(flipAngle) == null && !diffusion && families.size === 0) return [];
  const refocused = families.has("SPIN_ECHO") || Boolean(diffusion);
  const read =
    millis(echoTime) != null ||
    refocused ||
    families.has("GRADIENT_RECALLED") ||
    families.has("ECHO_PLANAR");
  const steps: MrStepLike[] = [{ id: "excite", kind: "EXCITE", flipAngle }];
  if (millis(inversionTime) != null) {
    steps.unshift({ id: "inversion", kind: "PREPARE", preparation: "INVERSION" });
  }
  if (refocused) steps.push({ id: "refocus", kind: "REFOCUS" });
  if (diffusion) steps.push({ id: "diff", kind: "DIFFUSE", bValue: diffusion.bValue });
  if (read) steps.push({ id: "echo", kind: "READ", at: echoTime });
  return steps;
};

/** Pulses of a train are drawn, not counted: more than this read as a hatch. */
const TRAIN = 5;

export const buildSequenceLayout = (state: MrStateLike): SequenceLayout | null => {
  const steps = stepsOf(state);
  if (steps.length === 0) return null;
  const of = (kind: MrStepLike["kind"]) => steps.filter((step) => step.kind === kind);
  const prepared = of("PREPARE");
  const [excite] = of("EXCITE");
  const refocused = of("REFOCUS");
  const [diffusion] = of("DIFFUSE");
  const reads = of("READ");
  const spoiled = of("SPOIL").find((step) => step.spoiling?.includes("GRADIENT"));
  const tr = millis(state.repetitionTime);
  const ti = millis(state.inversionTime);
  const epi = new Set(state.sequence ?? []).has("ECHO_PLANAR");

  // --- Rows, top to bottom.
  const rows: SeqRow[] = [{ id: "rf", y: ROW_H * 0.75, label: "RF" }];
  if (diffusion || spoiled) rows.push({ id: "grad", y: rows[rows.length - 1].y + ROW_H, label: "G" });
  rows.push({ id: "signal", y: rows[rows.length - 1].y + ROW_H, label: "signal" });
  const rowY = (id: SeqRow["id"]) => rows.find((row) => row.id === id)!.y;

  // --- Where each event sits on the (piecewise) axis. The intervals share
  //     the width the panel has, so a short sequence is not a stub.
  const start = LABEL_W + 4;
  const fixed = 4 + (tr != null ? BREAK_GAP + 4 : 0) + 2;
  const widthOf = (step: MrStepLike) =>
    step.preparation === "INVERSION" && ti != null ? W_TI : W_PREP;
  const natural =
    prepared.reduce((sum, step) => sum + widthOf(step), 0) +
    (reads.length > 0 ? W_TE + (reads.length - 1) * W_NEXT : 0) +
    W_TAIL;
  const k = (SEQ_WIDTH - start - fixed) / natural;
  let x = start;
  const preparedAt = prepared.map((step) => {
    const at = x;
    x += widthOf(step) * k;
    return at;
  });
  const xExcite = x;
  const readAt = reads.map((_, index) => xExcite + (W_TE + index * W_NEXT) * k);
  const xEcho = readAt.length > 0 ? readAt[0] : null;
  const afterEcho = (readAt[readAt.length - 1] ?? xExcite) + W_TAIL * k;
  const xBreak = tr != null ? afterEcho : null;
  const xNext = xBreak != null ? xBreak + BREAK_GAP + 4 : null;
  const end = (xNext ?? afterEcho) + 4;
  /** Pulses narrow when many share the axis. */
  const pulse = Math.min(6, 9 * k);

  const paths: SeqPath[] = [];
  const texts: SeqText[] = [];
  const spans: SeqSpan[] = [];

  // Baselines, broken where the axis is.
  for (const row of rows) {
    if (xBreak != null) {
      paths.push({ id: `${row.id}-base-a`, tone: "axis", points: [[LABEL_W + 1, row.y], [xBreak - 1, row.y]] });
      paths.push({ id: `${row.id}-base-b`, tone: "axis", points: [[xBreak + BREAK_GAP - 1, row.y], [end, row.y]] });
    } else {
      paths.push({ id: `${row.id}-base`, tone: "axis", points: [[LABEL_W + 1, row.y], [end, row.y]] });
    }
  }

  // --- RF. A pulse is as tall as it turns the magnetisation.
  const rf = rowY("rf");
  const heightOf = (flip: number | null, otherwise: number) =>
    Math.min(AMP, AMP * Math.max(0.3, Math.min(1, (flip ?? otherwise) / 180) * 1.6));
  const play = (id: string, at: number, height: number, text: string | null, inferred?: boolean | null) => {
    const faint = Boolean(inferred);
    paths.push({ id, tone: "rf", faint, points: sinc(at, rf, pulse, height) });
    if (text) texts.push({ id, x: at, y: rf - height - 1.2, text, anchor: "middle", tone: "rf", faint });
  };
  prepared.forEach((step, index) => {
    const full = step.preparation === "INVERSION";
    const text = angleText(step.flipAngle) ?? PREPARATION[step.preparation ?? ""] ?? "prep";
    play(step.id, preparedAt[index], heightOf(degrees(step.flipAngle), full ? 180 : 60), text, step.inferred);
  });
  const flip = degrees(excite?.flipAngle);
  const exciteHeight = heightOf(flip, 90);
  const flipText = flip != null ? `α ${angleText(excite?.flipAngle)}` : refocused.length > 0 ? "90°" : "α";
  // Every other time is counted from it, so it is there even when no step says so.
  play(excite?.id ?? "excite", xExcite, exciteHeight, flipText, excite ? excite.inferred : true);
  if (xEcho != null) {
    refocused.forEach((step, index) => {
      const at = xExcite + ((xEcho - xExcite) * (2 * index + 1)) / (2 * refocused.length);
      const text = angleText(step.flipAngle) ?? "180°";
      play(step.id, at, heightOf(degrees(step.flipAngle), 180), text, step.inferred);
    });
  }
  if (xNext != null) paths.push({ id: "next", tone: "rf", faint: true, points: sinc(xNext, rf, pulse, exciteHeight) });

  // --- Gradients: diffusion either side of the refocusing pulse, a spoiler at the end.
  if (diffusion && xEcho != null) {
    const g = rowY("grad");
    const faint = Boolean(diffusion.inferred);
    const te = xEcho - xExcite;
    for (const [index, share] of [0.27, 0.73].entries()) {
      paths.push({ id: `${diffusion.id}-${index + 1}`, tone: "grad", closed: true, faint, points: trapezoid(xExcite + te * share, g, te * 0.3, AMP * 0.8) });
    }
    const b = shown(diffusion.bValue);
    if (b) texts.push({ id: "bvalue", x: xExcite + te / 2, y: g - AMP * 0.8 - 1.2, text: `b ${b}`, anchor: "middle", tone: "grad", faint });
  }
  if (spoiled) {
    paths.push({ id: spoiled.id, tone: "grad", closed: true, faint: Boolean(spoiled.inferred), points: trapezoid(afterEcho - W_TAIL * k * 0.4, rowY("grad"), W_TAIL * k * 0.5, AMP * 0.6) });
  }

  // --- Signal: the FID, then what was read, each an echo or a train of them.
  const signal = rowY("signal");
  paths.push({ id: "fid", tone: "signal", faint: true, points: echo(xExcite + pulse / 2, signal, Math.min(5, 8 * k), AMP * 0.55, true) });
  reads.forEach((step, index) => {
    const faint = Boolean(step.inferred);
    const train = step.echoTrainLength ?? 0;
    const room = (reads.length > 1 ? W_NEXT * k : 18) * 0.95;
    const count = train > 1 ? Math.min(TRAIN, train) : epi ? TRAIN : 1;
    if (count === 1) {
      paths.push({ id: step.id, tone: "signal", faint, points: echo(readAt[index], signal, Math.min(8, room), AMP * 0.8) });
      return;
    }
    const pitch = room / TRAIN;
    for (let one = 0; one < count; one++) {
      const offset = (one - (count - 1) / 2) * pitch;
      const amp = AMP * 0.8 * Math.exp(-Math.abs(offset) / (room / 2));
      paths.push({ id: `${step.id}-${one}`, tone: "signal", faint, points: echo(readAt[index] + offset, signal, pitch * 0.9, amp) });
    }
    if (train > 1) texts.push({ id: `${step.id}-train`, x: readAt[index], y: signal - AMP * 0.8 - 1, text: `×${train}`, anchor: "middle", tone: "signal", faint });
  });

  // --- Brackets with the real values, a line each where they would overlap.
  let line = signal + SPAN_H;
  const inversion = prepared.findIndex((step) => step.preparation === "INVERSION");
  if (inversion >= 0 && ti != null) {
    spans.push({ id: "ti", x0: preparedAt[inversion], x1: xExcite, y: line, text: `TI ${shown(state.inversionTime)}` });
  }
  const timed = reads.flatMap((step, index) => {
    const te = shown(step.at);
    return te !== null && millis(step.at) != null ? [{ index, te }] : [];
  });
  timed.forEach(({ index, te }, nth) => {
    if (nth > 0) line += SPAN_H;
    const many = reads.length > 1 ? `TE${index + 1}` : "TE";
    spans.push({ id: reads.length > 1 ? `te-${index + 1}` : "te", x0: xExcite, x1: readAt[index], y: line, text: `${many} ${te}` });
  });
  if (tr != null && xNext != null) {
    spans.push({ id: "tr", x0: xExcite, x1: xNext, y: line + SPAN_H, text: `TR ${shown(state.repetitionTime)}`, breakAt: xBreak ?? undefined });
  }

  const bottom = spans.length === 0 ? signal + AMP + 1 : Math.max(...spans.map((span) => span.y)) + 4.5;
  return { width: Math.max(SEQ_WIDTH, end + 2), height: bottom, rows, paths, texts, spans };
};
