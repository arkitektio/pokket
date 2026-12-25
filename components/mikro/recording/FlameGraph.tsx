import { BarLine } from '@/components/mikro/recording/Bars';
import { Text } from '@/components/ui/text';
import type { Bar, Flame } from '@/lib/mikro/recording/flame';
import { secondsText } from '@/lib/mikro/recording/recordingAt';
import { sourceName } from '@/lib/mikro/recording/recorded';
import { useSchematicPalette } from '@/lib/mikro/schematics/palette';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Names = ReadonlyMap<string, string>;

/** Rows drawn at once: what is further in is seen by tapping what it is in. */
const MOST_ROWS = 8;
const ROW = 26;

const percentText = (share: number) => (share < 0.01 ? 'less than 1 %' : `${Math.round(share * 100)} %`);

const nameOf = ({ turn, turns, parts, light, routine, reads }: Bar, names: Names): string => {
  const partName = (part: string) => {
    const name = names.get(part) ?? part;
    return part === light?.part ? sourceName(name, light.nm) : name;
  };
  // The light first: one camera records under many.
  const all = light ? [light.part, ...parts.filter((part) => part !== light.part)] : parts;
  const what = routine ?? all.map(partName).join(', ');
  return [turn && `${turn} × ${turns}`, what || (reads && 'recording')].filter(Boolean).join(' · ') || 'held';
};

const detailOf = (bar: Bar, flame: Flame, names: Names): string =>
  [
    nameOf(bar, names),
    `${secondsText(bar.total)} in all, ${percentText(bar.total / flame.total)}`,
    bar.turns > 1 && `${secondsText(bar.one)} each`,
    bar.alongside > 0 && `${bar.alongside} more at the same time`,
    bar.follows && 'when it began is not in the file',
    bar.assumed && `assumed: ${bar.assumed}`,
  ]
    .filter(Boolean)
    .join(' · ');

/** The bars from the outermost to this one; empty where it is not there. */
const pathTo = (bars: readonly Bar[], block: number): Bar[] => {
  for (const bar of bars) {
    if (bar.block === block) return [bar];
    const further = pathTo(bar.below, block);
    if (further.length > 0) return [bar, ...further];
  }
  return [];
};

type Drawn = { bar: Bar; left: number; width: number };

/** Row by row, in percent of what is looked at. */
const rowsOf = (bars: readonly Bar[]): Drawn[][] => {
  const rows: Drawn[][] = [];
  const lay = (some: readonly Bar[], row: number, left: number, width: number) => {
    for (const bar of some) {
      const drawn = { bar, left: left + bar.start * width, width: bar.share * width };
      (rows[row] ??= []).push(drawn);
      lay(bar.below, row + 1, drawn.left, drawn.width);
    }
  };
  lay(bars, 0, 0, 100);
  return rows;
};

const recordedText = ({ recorded, total }: Flame): string =>
  recorded === null ? 'for how much of it anything was recorded is not in the file' : `recording for ${percentText(recorded / total)} of it`;

const Around = ({ name, shown, onPress }: { name: string; shown: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={{ height: ROW }} className={`justify-center rounded-sm bg-foreground/10 px-2 ${shown ? '' : 'opacity-60'}`}>
    <Text numberOfLines={1} className="text-[11px] text-foreground">
      {name}
    </Text>
  </Pressable>
);

/**
 * Where the time of a recording went (orkestrator's `FlameGraph`): what ran in
 * a bar stands below it, as wide as it took of it. Tapping a bar looks into it.
 */
export function FlameGraph({ flame, names }: { flame: Flame; names: Names }) {
  const palette = useSchematicPalette();
  const [asked, setAsked] = React.useState<number | null>(null);
  const path = asked === null ? [] : pathTo(flame.bars, asked);
  const shown = path.at(-1);
  const rows = rowsOf(shown ? shown.below : flame.bars);
  return (
    <View className="gap-1.5 rounded-lg border border-border bg-card p-2.5">
      <Text className="text-[11px] text-muted-foreground">
        {secondsText(flame.total)}, {recordedText(flame)}
      </Text>
      <View className="gap-px">
        <Around name="all of it" shown={!shown} onPress={() => setAsked(null)} />
        {path.map((bar) => (
          <Around key={bar.block} name={nameOf(bar, names)} shown={bar === shown} onPress={() => setAsked(bar.block)} />
        ))}
        {rows.slice(0, MOST_ROWS).map((row, depth) => (
          <View key={depth} style={{ height: ROW }}>
            <BarLine palette={palette} height={ROW} bars={row.map(({ bar, left, width }) => ({ ...bar, key: bar.block, left, width, ink: bar.turn ? 0.15 : 0.25 }))} />
            {row.map(({ bar, left, width }) => (
              <Pressable
                key={bar.block}
                onPress={() => setAsked(bar.block)}
                accessibilityRole="button"
                accessibilityLabel={detailOf(bar, flame, names)}
                style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, top: 0, bottom: 0 }}
                className={`justify-center overflow-hidden px-1 ${bar.asked ? 'border-b-2 border-primary' : ''}`}
              >
                {width > 15 ? (
                  <Text numberOfLines={1} className="self-start rounded-sm bg-card/85 px-1 text-[10px] leading-4 text-foreground">
                    {nameOf(bar, names)}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <Text className="text-[11px] text-muted-foreground">
        {shown ? detailOf(shown, flame, names) : 'Wider took longer. All turns of a loop are one bar. Tap a bar to look into it. Empty: not in the file.'}
        {rows.length > MOST_ROWS ? ' There is more further in.' : ''}
      </Text>
    </View>
  );
}
