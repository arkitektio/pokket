import { Text } from '@/components/ui/text';
import { useDebugMode } from '@/lib/debug/debugMode';
import { formatValue, type Port } from './formatValue';
import { structureLabel, structureRoute } from '@/lib/lovekit/call/structures';
import { showDetail } from '@/lib/navigation';
import { structureRef } from '@/lib/ports/prefill';
import { Pressable, View } from 'react-native';

export { formatValue };

/** The value: a link when it names an object pokket has a page for, else as text. */
function RowValue({ row, raw }: { row: { text: string; value?: unknown; port?: Port }; raw: boolean }) {
  const structure = structureRef(row.value, row.port);
  const route = structure ? structureRoute(structure) : null;
  if (structure && route) {
    return (
      <Pressable onPress={() => showDetail(route)} hitSlop={4} className="self-start active:opacity-60">
        <Text className="text-sm font-medium text-primary underline">{structureLabel(structure)}</Text>
      </Pressable>
    );
  }
  return (
    <Text selectable className={`text-sm text-card-foreground ${raw ? 'font-mono' : ''}`}>
      {row.text}
    </Text>
  );
}

/**
 * Values labelled by the action's ports, as orkestrator's args and result
 * sections: a dict is matched by key, a list (returns) by position. Values no
 * port names still show, under their key.
 */
export function PortValues({ ports, values }: { ports: readonly Port[]; values: unknown }) {
  const raw = useDebugMode((state) => state.debug);
  const rows: { key: string; label: string; hint?: string | null; text: string; value?: unknown; port?: Port }[] = [];

  if (Array.isArray(values)) {
    values.forEach((value, i) => {
      const port = ports[i];
      rows.push({ key: port?.key ?? String(i), label: port?.label || port?.key || `#${i + 1}`, hint: port?.identifier, text: formatValue(value, port, raw), value, port });
    });
  } else if (values && typeof values === 'object') {
    const record = values as Record<string, unknown>;
    const known = new Set<string>();
    ports.forEach((port) => {
      known.add(port.key);
      rows.push({ key: port.key, label: port.label || port.key, hint: port.identifier, text: formatValue(record[port.key], port, raw), value: record[port.key], port });
    });
    Object.keys(record)
      .filter((k) => !known.has(k))
      .forEach((k) => rows.push({ key: k, label: k, text: formatValue(record[k], undefined, raw) }));
  } else if (values !== null && values !== undefined) {
    rows.push({ key: 'value', label: ports[0]?.label || ports[0]?.key || 'Value', text: formatValue(values, ports[0], raw), value: values, port: ports[0] });
  }

  if (rows.length === 0) return <Text className="text-sm text-muted-foreground">None</Text>;

  return (
    <View>
      {rows.map((row, i) => (
        <View key={row.key} className={`gap-0.5 py-2 ${i > 0 ? 'border-t border-border' : ''}`}>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-xs font-medium text-muted-foreground">{row.label}</Text>
            {row.hint && raw ? <Text className="text-[10px] text-muted-foreground/70">{row.hint}</Text> : null}
          </View>
          <RowValue row={row} raw={raw} />
        </View>
      ))}
    </View>
  );
}
