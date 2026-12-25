type AnchorLike = {
  /** `{"c": 0}`: the position along each axis it describes. */
  coordinates?: unknown;
  meaning?: { quantity: string; unit?: string | null } | null;
};

/**
 * What the values are of where these positions are picked, as whoever made them
 * said: "Distance, µm". Null: nobody said, or not of all that is picked.
 */
export const valuesText = (
  anchors: readonly AnchorLike[],
  picked: readonly { axis: string; value: number }[],
): string | null => {
  const at = new Map(picked.map(({ axis, value }) => [axis, value]));
  const holding = anchors
    .filter(({ meaning }) => meaning)
    .map(({ meaning, coordinates }) => ({ meaning: meaning!, where: Object.entries(coordinates ?? {}) }))
    .filter(({ where }) => where.every(([axis, position]) => at.get(axis) === position))
    // What is said of one channel over what is said of all.
    .sort((a, b) => b.where.length - a.where.length);
  if (holding.length === 0) return null;
  const { quantity, unit } = holding[0].meaning;
  const name = quantity.toLowerCase().replaceAll("_", " ");
  return `${name[0].toUpperCase()}${name.slice(1)}${unit ? `, ${unit}` : ""}`;
};
