import { Text } from '@/components/ui/text';
import { type RichNode, plainText, stepsOf } from '@/lib/mikro/protocols';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { Linking, View } from 'react-native';

/** How a badge is shown: its words, whether it is settled, and what a tap does. */
export type Badge = { label: string; done?: boolean; warn?: boolean; onPress?: () => void };

type Props = {
  document: unknown;
  /** The badge of a role (@key): what fills it, or what it asks for. */
  role: (key: string) => Badge;
  /** The badge of a parameter (#key). */
  parameter: (key: string) => Badge;
};

const BLOCK_TYPES = new Set(['p', 'h1', 'h2', 'h3', 'blockquote', 'callout', 'toggle', 'img', 'equation', 'hr']);

const HEADING: Record<string, string> = {
  h1: 'text-xl font-bold',
  h2: 'text-lg font-semibold',
  h3: 'text-base font-semibold',
};

function BadgeText({ badge, sigil }: { badge: Badge; sigil: string }) {
  const tone = badge.done ? 'bg-primary/20 text-foreground' : badge.warn ? 'bg-destructive/10 text-destructive underline' : 'bg-primary/10 text-primary underline';
  return (
    <Text
      onPress={badge.onPress}
      suppressHighlighting={false}
      accessibilityRole={badge.onPress ? 'button' : undefined}
      className={`font-semibold ${tone}`}
    >
      {` ${badge.done ? '' : sigil}${badge.label} `}
    </Text>
  );
}

/** A run of text, its marks, links and badges, as nested Text so it wraps as one line of prose. */
function Inline({ node, props }: { node: RichNode; props: Props }) {
  const colors = useThemeColors();
  if (node.type === 'role' && typeof node.role === 'string') return <BadgeText badge={props.role(node.role)} sigil="@" />;
  if (node.type === 'parameter' && typeof node.parameter === 'string') return <BadgeText badge={props.parameter(node.parameter)} sigil="#" />;
  if (typeof node.text === 'string') {
    if (!node.text) return null;
    return (
      <Text
        style={{
          fontWeight: node.bold ? '700' : undefined,
          fontStyle: node.italic ? 'italic' : undefined,
          textDecorationLine: node.underline ? 'underline' : node.strikethrough ? 'line-through' : undefined,
          fontFamily: node.code ? 'monospace' : undefined,
          backgroundColor: node.highlight ? '#facc1540' : node.code ? colors.muted : undefined,
        }}
      >
        {node.text}
      </Text>
    );
  }
  const children = (node.children ?? []).map((child, index) => <Inline key={index} node={child} props={props} />);
  if (node.type === 'a' && typeof node.url === 'string') {
    const url = node.url;
    return (
      <Text onPress={() => void Linking.openURL(url)} style={{ color: colors.primary, textDecorationLine: 'underline' }}>
        {children}
      </Text>
    );
  }
  return <>{children}</>;
}

const Line = ({ node, props, className }: { node: RichNode; props: Props; className: string }) => (
  <Text selectable className={className}>
    {(node.children ?? []).map((child, index) => (
      <Inline key={index} node={child} props={props} />
    ))}
  </Text>
);

/** One block: a paragraph (or a list item: Plate's indent lists), a heading, a quote, a callout. */
function Block({ node, props, number }: { node: RichNode; props: Props; number: number }) {
  const colors = useThemeColors();
  const type = node.type ?? 'p';
  if (type === 'hr') return <View className="my-2 h-px bg-border" />;
  if (type === 'img') {
    const caption = Array.isArray(node.caption) ? (node.caption as RichNode[]).map(plainText).join('') : '';
    return (
      <View className="rounded-xl border border-dashed border-border px-3 py-2">
        <Text className="text-xs text-muted-foreground">Picture{caption ? `: ${caption}` : ''}</Text>
      </View>
    );
  }
  if (type === 'equation') {
    return (
      <Text selectable style={{ fontFamily: 'monospace' }} className="rounded-lg bg-muted px-3 py-2 text-[13px] text-foreground">
        {String(node.texExpression ?? '')}
      </Text>
    );
  }
  if (type === 'callout' || type === 'blockquote' || type === 'toggle') {
    const inner = (node.children ?? []).some((child) => BLOCK_TYPES.has(child.type ?? ''));
    return (
      <View
        style={type === 'blockquote' ? { borderLeftWidth: 3, borderLeftColor: colors.border } : undefined}
        className={type === 'callout' ? 'gap-2 rounded-xl bg-primary/10 px-3 py-2.5' : 'gap-2 pl-3'}
      >
        {inner ? <Blocks nodes={node.children ?? []} props={props} /> : <Line node={node} props={props} className="text-[15px] leading-6 text-foreground" />}
      </View>
    );
  }
  const heading = HEADING[type];
  if (heading) return <Line node={node} props={props} className={`${heading} mt-2 text-foreground`} />;
  const list = typeof node.listStyleType === 'string' ? node.listStyleType : null;
  const indent = typeof node.indent === 'number' ? node.indent : 0;
  if (list) {
    const marker = list === 'decimal' ? `${number}.` : list === 'todo' ? (node.checked ? '☑' : '☐') : '•';
    return (
      <View style={{ paddingLeft: Math.max(0, indent - 1) * 18 }} className="flex-row gap-2">
        <Text className="min-w-[18px] text-[15px] leading-6 text-muted-foreground">{marker}</Text>
        <Line node={node} props={props} className="flex-1 text-[15px] leading-6 text-foreground" />
      </View>
    );
  }
  if (!plainText(node).trim() && !(node.children ?? []).some((child) => child.type === 'role' || child.type === 'parameter')) return <View className="h-2" />;
  return <Line node={node} props={props} className="text-[15px] leading-6 text-foreground" />;
}

/** Each block's number in its numbered list: a list counts on while its items follow one another at one depth. */
const numbersOf = (nodes: RichNode[]) => {
  let count = 0;
  let depth = -1;
  return nodes.map((node) => {
    const indent = typeof node.indent === 'number' ? node.indent : 0;
    if (node.listStyleType === 'decimal') {
      count = depth === indent ? count + 1 : 1;
      depth = indent;
    } else if (!node.listStyleType || indent <= depth) {
      count = 0;
      depth = -1;
    }
    return count;
  });
};

function Blocks({ nodes, props }: { nodes: RichNode[]; props: Props }) {
  const numbers = numbersOf(nodes);
  return (
    <>
      {nodes.map((node, index) => (
        <Block key={index} node={node} props={props} number={numbers[index]} />
      ))}
    </>
  );
}

/**
 * A protocol's steps, read on a phone: orkestrator's document (Plate's JSON)
 * without its title, its @role and #parameter badges inline in the prose,
 * each drawn and tapped as the caller says (to show what fills it, or to fill
 * it). Pictures are named, not shown.
 */
export function ProtocolText({ document, role, parameter }: Props) {
  const nodes = stepsOf(document);
  const props = { document, role, parameter };
  return (
    <View className="gap-2">
      <Blocks nodes={nodes} props={props} />
    </View>
  );
}
