import {LABEL_WIDTH, type Face, type Frame, type Point} from './iso';

/**
 * Scene units to drawing pixels. orkestrator draws in scene units and keeps
 * strokes thin with `vector-effect: non-scaling-stroke`; react-native-svg
 * cannot be relied on for that, so the points are mapped to a canvas about a
 * phone panel wide and every stroke, dash and font size is in its pixels.
 */

/** Canvas width: a sheet's card on a phone, so 1 unit here is about 1 px on screen. */
export const CANVAS = 320;

export type Fit = {
  width: number;
  height: number;
  px: (point: Point) => Point;
  path: (points: Point[], closed?: boolean) => string;
  face: (face: Face) => string;
  /** Where a scene point lies in the drawing, as fractions of its size (for the tap targets laid over it). */
  at: (point: Point) => {left: `${number}%`; top: `${number}%`};
};

/** A frame (`iso.ts`) laid on the canvas. */
export const onCanvas = (frame: Frame): Fit => {
  const k = CANVAS / frame.width;
  const px = ([u, v]: Point): Point => [(u - frame.x) * k, (v - frame.y) * k];
  const path = (points: Point[], closed = true) =>
    points
      .map((point, index) => {
        const [x, y] = px(point);
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ') + (closed ? ' Z' : '');
  return {
    width: CANVAS,
    height: frame.height * k,
    px,
    path,
    face: face => [path(face.points), ...(face.holes ?? []).map(hole => path(hole))].join(' '),
    at: ([u, v]) => ({
      left: `${((u - frame.x) / frame.width) * 100}%`,
      top: `${((v - frame.y) / frame.height) * 100}%`,
    }),
  };
};

/** Characters of the 9px mono that fit in `LABEL_WIDTH`, which the frame has kept room for. */
const LABEL_CHARACTERS = Math.floor(LABEL_WIDTH / 5.45);

/** A name cut to the room it has: the details card has it whole. */
export const clip = (text: string) => (text.length > LABEL_CHARACTERS ? `${text.slice(0, LABEL_CHARACTERS - 1)}…` : text);
