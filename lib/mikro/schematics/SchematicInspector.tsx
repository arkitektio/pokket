import {Text} from '@/components/ui/text';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import * as Clipboard from 'expo-clipboard';
import {ChevronDown, ChevronRight} from 'lucide-react-native';
import * as React from 'react';
import {Pressable, View} from 'react-native';
import {rawJson, type SchematicInspection} from './inspection';
import type {SchematicHover} from './scene';

/**
 * What orkestrator shows on hover and in its inspect popover, for a phone: a
 * tapped part's card under the drawing, and every field the drawing was made
 * from one tap further. Tapping a section lights its part.
 */

const Rows = ({rows}: {rows: readonly {label: string; value: string | null}[]}) => (
  <View className="gap-0.5">
    {rows.map((row, index) => (
      <View key={`${row.label}:${index}`} className="flex-row gap-3">
        <Text className="w-28 text-[11px] text-muted-foreground">{row.label}</Text>
        <Text className={`flex-1 text-right font-mono text-[11px] ${row.value === null ? 'text-muted-foreground/50' : 'text-foreground'}`} selectable>
          {row.value ?? '—'}
        </Text>
      </View>
    ))}
  </View>
);

/** The tapped part: what orkestrator's hover card says. */
export const PartDetails = ({hover}: {hover: SchematicHover}) => (
  <View className="gap-1 rounded-lg border border-border bg-card px-2.5 py-2">
    <Text className="text-xs font-medium text-foreground" numberOfLines={1}>
      {hover.title}
      {hover.kind ? <Text className="text-xs font-normal text-muted-foreground"> · {hover.kind}</Text> : null}
    </Text>
    {hover.details.length ? <Rows rows={hover.details} /> : <Text className="text-[11px] text-muted-foreground">nothing recorded</Text>}
  </View>
);

/** Whether a drawing lists what it was made from. Not where its host has the same as text. */
export const ListsFields = React.createContext(true);

/** Every section the drawing was made from, folded until asked for; what a tap does, where it is not listed. */
export function SchematicInspector({
  inspection,
  selected,
  onSelect,
}: {
  inspection: SchematicInspection;
  selected: string | null;
  onSelect: (part: string | null) => void;
}) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const lists = React.useContext(ListsFields);
  const Chevron = open ? ChevronDown : ChevronRight;

  if (!lists) return selected === null ? <Text className="text-[11px] text-muted-foreground">Tap a part to see how it was set.</Text> : null;

  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <Pressable
          onPress={() => setOpen(value => !value)}
          hitSlop={6}
          accessibilityLabel={`Inspect the ${inspection.title.toLowerCase()}`}
          className="flex-row items-center gap-1 active:opacity-60"
        >
          <Chevron size={12} color={colors.mutedForeground} />
          <Text className="text-[11px] text-muted-foreground">All fields</Text>
        </Pressable>
        {open && inspection.raw !== undefined ? (
          <Pressable
            onPress={() => void Clipboard.setStringAsync(rawJson(inspection.raw)).then(() => setCopied(true))}
            hitSlop={6}
            className="active:opacity-60"
          >
            <Text className="text-[11px] text-muted-foreground">{copied ? 'Copied' : 'Copy JSON'}</Text>
          </Pressable>
        ) : null}
      </View>
      {open
        ? inspection.sections.map(section => {
            const recorded = section.rows.some(row => row.value !== null);
            const lit = section.part !== undefined && section.part === selected;
            return (
              <Pressable
                key={section.id}
                disabled={!section.part}
                onPress={() => onSelect(lit ? null : (section.part ?? null))}
                className={`gap-0.5 rounded-md px-2 py-1.5 ${lit ? 'bg-muted' : ''}`}
              >
                <Text className={`text-xs font-medium ${recorded ? 'text-foreground' : 'text-muted-foreground'}`} numberOfLines={1}>
                  {section.title}
                  {section.kind ? <Text className="text-xs font-normal text-muted-foreground"> · {section.kind}</Text> : null}
                </Text>
                {section.rows.length ? <Rows rows={section.rows} /> : <Text className="text-[11px] text-muted-foreground">nothing recorded</Text>}
              </Pressable>
            );
          })
        : null}
    </View>
  );
}
