import { StructureDisplay } from '@/components/structures/StructureDisplay';
import { Text } from '@/components/ui/text';
import { useDebugMode } from '@/lib/debug/debugMode';
import { structureLabel, structureRoute } from '@/lib/lovekit/call/structures';
import { showDetail } from '@/lib/navigation';
import { structureRef } from '@/lib/ports/prefill';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { childrenOf, formatValue, structureOf, variantFor, type Port } from './formatValue';

export { formatValue };

/** How deep a value is opened up; below this it is summed up in a line. */
const MAX_DEPTH = 3;
/** How many items of a list are shown before "and N more". */
const MAX_ITEMS = 12;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isPlain = (value: unknown) => value === null || typeof value !== 'object';
/** A structure: a card that opens its page when the phone has one, a chip where space is short. */
function StructureValue({ value, port, compact }: { value: unknown; port?: Port; compact: boolean }) {
  const structure = structureOf(value, port);
  if (!structure) return null;
  return <StructureDisplay identifier={structure.identifier} id={structure.id} variant={compact ? 'chip' : 'card'} link />;
}

/** A value of any shape, opened up as far as its ports say what it holds. */
function Value({ value, port, depth, raw, compact }: { value: unknown; port?: Port; depth: number; raw: boolean; compact: boolean }) {
  if (raw) {
    const structure = structureRef(value, port);
    const route = structure ? structureRoute(structure) : null;
    if (structure && route) {
      return (
        <Pressable onPress={() => showDetail(route)} hitSlop={4} className="self-start active:opacity-60">
          <Text className="font-mono text-sm text-primary underline">{structureLabel(structure)}</Text>
        </Pressable>
      );
    }
    return (
      <Text selectable className="font-mono text-sm text-card-foreground">
        {formatValue(value, port, true)}
      </Text>
    );
  }

  if (port?.kind === 'UNION') {
    const variant = variantFor(port, value);
    if (variant) return <Value value={value} port={variant} depth={depth} raw={raw} compact={compact} />;
  }

  if (structureOf(value, port)) return <StructureValue value={value} port={port} compact={compact} />;

  const deeper = depth < MAX_DEPTH;

  if (Array.isArray(value) && deeper) {
    const child = childrenOf(port)[0];
    const structured = value.some((item) => structureOf(item, child));
    if (!structured && value.every(isPlain)) return <PlainText value={value} port={port} />;
    if (value.length === 0) return <Text className="text-sm text-muted-foreground">Empty</Text>;
    return (
      <View className="gap-1.5">
        {value.slice(0, MAX_ITEMS).map((item, index) =>
          structured || isPlain(item) ? (
            <Value key={index} value={item} port={child} depth={depth + 1} raw={raw} compact={compact} />
          ) : (
            <Nested key={index}>
              <Value value={item} port={child} depth={depth + 1} raw={raw} compact={compact} />
            </Nested>
          ),
        )}
        {value.length > MAX_ITEMS ? <Text className="text-xs text-muted-foreground">and {value.length - MAX_ITEMS} more</Text> : null}
      </View>
    );
  }

  if (isRecord(value) && deeper) {
    const children = childrenOf(port);
    // A model names its fields; a dict's values are all its one child.
    const fields: { key: string; label: string; value: unknown; port?: Port }[] =
      port?.kind === 'MODEL'
        ? [
            ...children.map((field) => ({ key: field.key, label: field.label || field.key, value: value[field.key], port: field })),
            ...Object.keys(value)
              .filter((key) => !children.some((field) => field.key === key))
              .map((key) => ({ key, label: key, value: value[key] })),
          ]
        : Object.entries(value).map(([key, entry]) => ({ key, label: key, value: entry, port: port?.kind === 'DICT' ? children[0] : undefined }));
    if (fields.length === 0) return <Text className="text-sm text-muted-foreground">Empty</Text>;
    return (
      <View className="gap-1.5">
        {fields.map((field) => (
          <View key={field.key} className="gap-0.5">
            <Text className="text-[11px] font-medium text-muted-foreground">{field.label}</Text>
            <Value value={field.value} port={field.port} depth={depth + 1} raw={raw} compact={compact} />
          </View>
        ))}
      </View>
    );
  }

  return <PlainText value={value} port={port} />;
}

const PlainText = ({ value, port }: { value: unknown; port?: Port }) => (
  <Text selectable className="text-sm text-card-foreground">
    {formatValue(value, port)}
  </Text>
);

/** A part of a value set in from the edge, so it reads as one thing. */
const Nested = ({ children }: { children: React.ReactNode }) => <View className="border-l-2 border-border pl-3">{children}</View>;

/**
 * Values labelled by the action's ports, as orkestrator's args and result
 * sections: a dict is matched by key, a list (returns) by position. Values no
 * port names still show, under their key. A structure is a card that opens
 * its page; a list, a model or a dict is opened up item by item, labelled by
 * the ports below; debug mode shows the JSON.
 */
export function PortValues({
  ports,
  values,
  compact = false,
}: {
  ports: readonly Port[];
  values: unknown;
  /** Structures as chips, not cards: for a list of many, like a timeline. */
  compact?: boolean;
}) {
  const raw = useDebugMode((state) => state.debug);
  const rows: { key: string; label: string; hint?: string | null; value?: unknown; port?: Port }[] = [];

  if (Array.isArray(values)) {
    values.forEach((value, i) => {
      const port = ports[i];
      rows.push({ key: port?.key ?? String(i), label: port?.label || port?.key || `#${i + 1}`, hint: port?.identifier, value, port });
    });
  } else if (values && typeof values === 'object') {
    const record = values as Record<string, unknown>;
    const known = new Set<string>();
    ports.forEach((port) => {
      known.add(port.key);
      rows.push({ key: port.key, label: port.label || port.key, hint: port.identifier, value: record[port.key], port });
    });
    Object.keys(record)
      .filter((k) => !known.has(k))
      .forEach((k) => rows.push({ key: k, label: k, value: record[k] }));
  } else if (values !== null && values !== undefined) {
    rows.push({ key: 'value', label: ports[0]?.label || ports[0]?.key || 'Value', value: values, port: ports[0] });
  }

  if (rows.length === 0) return <Text className="text-sm text-muted-foreground">None</Text>;

  return (
    <View>
      {rows.map((row, i) => (
        <View key={row.key} className={`gap-1 py-2 ${i > 0 ? 'border-t border-border' : ''}`}>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-xs font-medium text-muted-foreground">{row.label}</Text>
            {row.hint && raw ? <Text className="text-[10px] text-muted-foreground/70">{row.hint}</Text> : null}
          </View>
          <Value value={row.value} port={row.port} depth={0} raw={raw} compact={compact} />
        </View>
      ))}
    </View>
  );
}
