import type { MrStateLike } from "./mrScene";
import { angleText, degrees, millis, shown } from "./quantity";

/**
 * The pulse-sequence diagram of one MR acquisition, laid out for a panel:
 * the RF line (inversion, excitation, refocusing), the diffusion gradients
 * when there are any, and the signal (FID, the echo or an echo train), with
 * TI / TE / TR as brackets under them.
 *
 * TR is tens to thousands of times TE, so time is not drawn to one scale:
 * each interval gets its own stretch of the axis, and the long wait to the
 * next excitation is broken (//). The brackets carry the real values.
 *
 * Only what was recorded is drawn: no TI, no inversion pulse; no TR, no
 * second excitation; no diffusion, no gradient row.
 */

export type SeqTone = "rf" | "signal" | "grad" | "axis";
export type SeqPath = { id: string; points: [number, number][]; tone: SeqTone; faint?: boolean; closed?: boolean };
export type SeqText = { id: string; x: number; y: number; text: string; anchor: "start" | "middle" | "end"; tone?: SeqTone };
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

export const buildSequenceLayout = (state: MrStateLike): SequenceLayout | null => {
  const families = new Set(state.sequence ?? []);
  const tr = millis(state.repetitionTime);
  const te = millis(state.echoTime);
  const ti = millis(state.inversionTime);
  const flip = degrees(state.flipAngle);
  const diffusion = state.diffusion ?? null;
  const spinEcho = families.has("SPIN_ECHO") || Boolean(diffusion);
  const epi = families.has("ECHO_PLANAR");
  const inversion = ti != null;
  const echoKnown = te != null || spinEcho || families.has("GRADIENT_RECALLED") || epi;

  if (tr == null && te == null && ti == null && flip == null && !diffusion && families.size === 0) return null;

  // --- Rows, top to bottom.
  const rows: SeqRow[] = [{ id: "rf", y: ROW_H * 0.75, label: "RF" }];
  if (diffusion) rows.push({ id: "grad", y: rows[rows.length - 1].y + ROW_H, label: "G" });
  rows.push({ id: "signal", y: rows[rows.length - 1].y + ROW_H, label: "signal" });
  const rowY = (id: SeqRow["id"]) => rows.find((row) => row.id === id)!.y;

  // --- Where each event sits on the (piecewise) axis. The intervals share
  //     the width the panel has, so a short sequence is not a stub.
  const start = LABEL_W + 4;
  const fixed = 4 + (tr != null ? BREAK_GAP + 4 : 0) + 2;
  const natural = (inversion ? W_TI : 0) + (echoKnown ? W_TE : 0) + W_TAIL;
  const k = Math.max(1, (SEQ_WIDTH - start - fixed) / natural);
  let x = start;
  const xInversion = inversion ? x : null;
  if (inversion) x += W_TI * k;
  const xExcite = x;
  const xEcho = echoKnown ? xExcite + W_TE * k : null;
  const afterEcho = (xEcho ?? xExcite) + W_TAIL * k;
  const xBreak = tr != null ? afterEcho : null;
  const xNext = xBreak != null ? xBreak + BREAK_GAP + 4 : null;
  const end = (xNext ?? afterEcho) + 4;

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

  // --- RF.
  const rf = rowY("rf");
  const exciteAmp = AMP * Math.max(0.3, Math.min(1, (flip ?? 90) / 180) * 1.6);
  if (xInversion != null) {
    paths.push({ id: "inversion", tone: "rf", points: sinc(xInversion, rf, 6, AMP) });
    texts.push({ id: "inversion", x: xInversion, y: rf - AMP - 1.2, text: "180°", anchor: "middle", tone: "rf" });
  }
  paths.push({ id: "excite", tone: "rf", points: sinc(xExcite, rf, 6, Math.min(AMP, exciteAmp)) });
  const flipText = flip != null ? `α ${angleText(state.flipAngle)}` : spinEcho ? "90°" : "α";
  texts.push({ id: "excite", x: xExcite, y: rf - Math.min(AMP, exciteAmp) - 1.2, text: flipText, anchor: "middle", tone: "rf" });
  if (spinEcho && xEcho != null) {
    const xRefocus = (xExcite + xEcho) / 2;
    paths.push({ id: "refocus", tone: "rf", points: sinc(xRefocus, rf, 6, AMP) });
    texts.push({ id: "refocus", x: xRefocus, y: rf - AMP - 1.2, text: "180°", anchor: "middle", tone: "rf" });
  }
  if (xNext != null) {
    paths.push({ id: "next", tone: "rf", faint: true, points: sinc(xNext, rf, 6, Math.min(AMP, exciteAmp)) });
  }

  // --- Diffusion gradients, either side of the refocusing pulse.
  if (diffusion && xEcho != null) {
    const g = rowY("grad");
    const lobe = (xEcho - xExcite) * 0.3;
    paths.push({ id: "diff-1", tone: "grad", closed: true, points: trapezoid(xExcite + (xEcho - xExcite) * 0.27, g, lobe, AMP * 0.8) });
    paths.push({ id: "diff-2", tone: "grad", closed: true, points: trapezoid(xExcite + (xEcho - xExcite) * 0.73, g, lobe, AMP * 0.8) });
    texts.push({ id: "bvalue", x: xEcho + 2, y: g - AMP * 0.25, text: `b ${shown(diffusion.bValue)}`, anchor: "start", tone: "grad" });
  }

  // --- Signal: the FID, then the echo (or a train of them).
  const signal = rowY("signal");
  paths.push({ id: "fid", tone: "signal", faint: true, points: echo(xExcite + 3.2, signal, 5, AMP * 0.55, true) });
  if (xEcho != null) {
    if (epi) {
      const count = 5;
      for (let index = 0; index < count; index++) {
        const offset = (index - (count - 1) / 2) * 3.6;
        const amp = AMP * 0.8 * Math.exp(-Math.abs(offset) / 9);
        paths.push({ id: `echo-${index}`, tone: "signal", points: echo(xEcho + offset, signal, 3.2, amp) });
      }
    } else {
      paths.push({ id: "echo", tone: "signal", points: echo(xEcho, signal, 8, AMP * 0.8) });
    }
  }

  // --- Brackets with the real values.
  const spanY1 = signal + SPAN_H;
  const spanY2 = spanY1 + SPAN_H;
  if (xInversion != null) {
    spans.push({ id: "ti", x0: xInversion, x1: xExcite, y: spanY1, text: `TI ${shown(state.inversionTime)}` });
  }
  if (te != null && xEcho != null) {
    spans.push({ id: "te", x0: xExcite, x1: xEcho, y: spanY1, text: `TE ${shown(state.echoTime)}` });
  }
  if (tr != null && xNext != null) {
    spans.push({ id: "tr", x0: xExcite, x1: xNext, y: spanY2, text: `TR ${shown(state.repetitionTime)}`, breakAt: xBreak ?? undefined });
  }

  const bottom = spans.length === 0 ? signal + AMP + 1 : Math.max(...spans.map((span) => span.y)) + 4.5;
  return { width: Math.max(SEQ_WIDTH, end + 2), height: bottom, rows, paths, texts, spans };
};
