import { BarLine } from '@/components/mikro/recording/Bars';
import { FlameGraph } from '@/components/mikro/recording/FlameGraph';
import { Heading } from '@/components/mikro/recording/Rows';
import { Text } from '@/components/ui/text';
import { roleText, secondsText } from '@/lib/mikro/recording/recordingAt';
import { sourceName } from '@/lib/mikro/recording/recorded';
import type { Timing } from '@/lib/mikro/recording/recordedGroups';
import type { Span } from '@/lib/mikro/recording/timing';
import { useSchematicPalette } from '@/lib/mikro/schematics/palette';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Names = ReadonlyMap<string, string>;

const titleOf = ({ turn, channels }: Timing): string => {
  if (turn) return `Timing of one ${[turn, channels].filter(Boolean).join(', ')}`;
  return `Timing of ${channels ?? 'the recording'}`;
};

type Line = { key: string; name: string; bars: Span[] };

/** By part, not by name: two lasers of one name are two lines. */
const linesOf = (spans: readonly Span[], names: Names): Line[] => {
  const lines = new Map<string, Line>();
  for (const span of spans) {
    const nameOf = (part: string) => {
      const name = names.get(part) ?? part;
      return part === span.light?.part ? sourceName(name, span.light.nm) : name;
    };
    const parts = span.parts.map(nameOf).join(', ') || 'recording';
    // What a part was held at, and that it recorded meanwhile, are two lines.
    const both = span.reads && spans.some((one) => !one.reads && !one.routine && one.parts.join() === span.parts.join());
    const key = span.routine ?? `${both}|${span.parts.join()}`;
    const line = lines.get(key);
    if (line) line.bars.push(span);
    else lines.set(key, { key, name: span.routine ?? (both ? 'recording' : parts), bars: [span] });
  }
  return [...lines.values()];
};

/** More bars than this in one line are not listed one by one. */
const MOST_LISTED = 8;

/** What a tapped line's bars say, which has no room beside them. */
const Details = ({ line }: { line: Line }) => (
  <View className="gap-0.5 rounded-lg border border-border bg-card px-2.5 py-2">
    <Text className="text-xs font-medium text-foreground">{line.name}</Text>
    {line.bars.slice(0, MOST_LISTED).map((bar) => (
      <Text key={bar.block} className="text-[11px] text-muted-foreground">
        {[`${secondsText(bar.start)} to ${secondsText(bar.end)}`, bar.role && roleText(bar.role), bar.assumed && `assumed: ${bar.assumed}`]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    ))}
    {line.bars.length > MOST_LISTED ? <Text className="text-[11px] text-muted-foreground">and {line.bars.length - MOST_LISTED} more</Text> : null}
  </View>
);

/**
 * One turn of a loop a read is in (orkestrator's `TimingDiagram`): a line per
 * part, a bar while it was held or recorded, a source's in its colour. Tapping
 * a line says from when to when.
 */
export function TimingDiagram({ timing, names }: { timing: Timing; names: Names }) {
  const palette = useSchematicPalette();
  const [asked, setAsked] = React.useState<string | null>(null);
  const [flameOpen, setFlameOpen] = React.useState(false);
  const flame = React.useMemo(() => timing.flame(), [timing]);
  const { spans } = timing;
  const lines = React.useMemo(() => linesOf(spans, names), [spans, names]);
  const from = Math.min(...spans.map((span) => span.start));
  const to = Math.max(...spans.map((span) => span.end));
  const share = (seconds: number) => ((seconds - from) / (to - from || 1)) * 100;

  return (
    <View className="gap-1">
      <Heading>{titleOf(timing)}</Heading>
      {lines.map((line) => {
        const took = line.bars.find((bar) => bar.asked);
        return (
          <Pressable
            key={line.key}
            onPress={() => setAsked((current) => (current === line.key ? null : line.key))}
            accessibilityRole="button"
            accessibilityLabel={line.name}
            className={`flex-row items-center gap-2 rounded py-0.5 ${asked === line.key ? 'bg-muted' : ''}`}
          >
            <Text numberOfLines={1} ellipsizeMode="middle" className="w-24 text-right text-[11px] text-muted-foreground">
              {line.name}
            </Text>
            <View className="h-3 flex-1 overflow-hidden rounded-sm bg-foreground/5">
              <BarLine
                palette={palette}
                height={12}
                bars={line.bars.map((bar) => ({
                  ...bar,
                  key: bar.block,
                  left: share(bar.start),
                  width: share(bar.end) - share(bar.start),
                  faint: bar.reads && !bar.asked,
                }))}
              />
            </View>
            <Text className="w-14 text-[10px] text-foreground">{took ? secondsText(took.end - took.start) : ''}</Text>
          </Pressable>
        );
      })}
      <View className="flex-row justify-between pl-[104px] pr-16">
        <Text className="text-[10px] text-muted-foreground">{secondsText(from)}</Text>
        <Text className="text-[10px] text-muted-foreground">{secondsText(to)}</Text>
      </View>
      {lines.map((line) => (line.key === asked ? <Details key={line.key} line={line} /> : null))}
      {flame ? (
        <Pressable
          onPress={() => setFlameOpen((open) => !open)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityState={{ expanded: flameOpen }}
          className="self-start active:opacity-60"
        >
          <Text className="text-xs font-medium text-primary">{flameOpen ? 'Hide where the time went' : 'Where the time went'}</Text>
        </Pressable>
      ) : null}
      {flame && flameOpen ? <FlameGraph flame={flame} names={names} /> : null}
    </View>
  );
}
