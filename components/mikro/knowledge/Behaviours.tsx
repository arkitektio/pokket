import { CardList, Heading, LinkPill } from '@/components/mikro/knowledge/Pieces';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import { BehaviourType, type KindBehaviourFragment } from '@/lib/mikro/api/graphql';
import {
  BAND,
  BEHAVIOUR_ICON,
  BEHAVIOUR_LABEL,
  bandPosition,
  expiryOf,
  type ExpiryTone,
  groupBehaviours,
  offerText,
  toNanometers,
  wavelengthToColor,
} from '@/lib/mikro/behaviours';
import { mikroRoute } from '@/lib/mikro/format';
import { conditionsText } from '@/lib/mikro/storage';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ExternalLink } from 'lucide-react-native';
import * as React from 'react';
import { Linking, Pressable, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const STOPS = Array.from({ length: 12 }, (_, index) => BAND.from + ((BAND.to - BAND.from) * index) / 11);

/** A peak on the bar: a tick, and its wavelength above or below. */
function Peak({ nm, label, above }: { nm: number; label: string; above?: boolean }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: `${bandPosition(nm) * 100}%`, width: 120, marginLeft: -60, [above ? 'bottom' : 'top']: 0 }}
      className="items-center"
    >
      {above ? null : <View className="h-2 w-px bg-foreground/60" />}
      <Text className="text-[10px] text-muted-foreground">
        {label} <Text className="font-mono text-[10px] text-foreground">{Math.round(nm)} nm</Text>
      </Text>
      {above ? <View className="h-2 w-px bg-foreground/60" /> : null}
    </View>
  );
}

/**
 * Where a fluorophore is excited and where it fluoresces, on the colours
 * themselves (orkestrator's `PeakBar`). Two peaks, not spectra: that is all
 * a kind records.
 */
export function PeakBar({ excitation, emission }: { excitation?: string | null; emission?: string | null }) {
  const ex = toNanometers(excitation);
  const em = toNanometers(emission);
  const id = React.useId().replace(/:/g, '');
  if (ex === null && em === null) return null;
  return (
    <View className="px-8" accessibilityLabel={`Excited at ${ex ?? '?'} nm, fluoresces at ${em ?? '?'} nm`}>
      <View style={{ height: 24 }}>{ex !== null ? <Peak nm={ex} label="excited at" above /> : null}</View>
      <Svg height={10} width="100%">
        <Defs>
          <LinearGradient id={`band${id}`} x1="0" y1="0" x2="1" y2="0">
            {STOPS.map((nm, index) => (
              <Stop key={nm} offset={index / (STOPS.length - 1)} stopColor={wavelengthToColor(nm)} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height={10} rx={5} fill={`url(#band${id})`} />
      </Svg>
      <View style={{ height: 24 }}>{em !== null ? <Peak nm={em} label="fluoresces at" /> : null}</View>
    </View>
  );
}

export const EXPIRY_TONE: Record<ExpiryTone, string> = {
  expired: 'text-destructive',
  soon: 'text-primary',
  later: 'text-muted-foreground',
};

/** An expiry date, and how far off it is: red once it has passed, the brand colour within thirty days. */
export function Expiry({ on }: { on: string }) {
  const { text, tone } = expiryOf(on);
  return (
    <Text className="text-sm text-foreground">
      {on} <Text className={`text-xs ${EXPIRY_TONE[tone]}`}>· {text}</Text>
    </Text>
  );
}

/** "each its own, in `peaks`": a behaviour whose value is a column of the kind's table. */
const Each = ({ attribute }: { attribute?: string | null }) => (
  <Text className="text-sm text-muted-foreground">
    Each its own{attribute ? ', in ' : ''}
    {attribute ? <Text className="font-mono text-[13px] text-foreground">{attribute}</Text> : null}
  </Text>
);

type Behaviour = KindBehaviourFragment;

const KindPill = ({ kind }: { kind: NonNullable<Behaviour['target']> }) => <LinkPill href={mikroRoute.entityKind(kind.id)} label={kind.label} kind={kind} />;

/** What one behaviour says, below its name. */
function Says({ behaviour }: { behaviour: Behaviour }) {
  const colors = useThemeColors();
  const b = behaviour;
  if (b.perEntity && b.type !== BehaviourType.Relates) return <Each attribute={b.attribute} />;
  switch (b.type) {
    case BehaviourType.Fluoresces:
      return (
        <View className="gap-1">
          <Text className="text-sm text-foreground">
            {b.excitation ?? '?'} → {b.emission ?? '?'}
          </Text>
          <View className="-mx-4">
            <PeakBar excitation={b.excitation} emission={b.emission} />
          </View>
        </View>
      );
    case BehaviourType.Stains:
      return (
        <Text className="text-sm text-foreground">
          {[b.absorbance ? `absorbs at ${b.absorbance}` : null, b.stainVector?.length ? `vector ${b.stainVector.map((v) => v.toFixed(2)).join(', ')}` : null]
            .filter(Boolean)
            .join(' · ') || 'Stains'}
        </Text>
      );
    case BehaviourType.Binds:
    case BehaviourType.Bears:
      return b.target ? (
        <View className="flex-row">
          <LinkPill href={mikroRoute.entityKind(b.target.id)} label={b.target.label} kind={b.target} />
        </View>
      ) : null;
    case BehaviourType.Encodes:
      return (
        <View className="flex-row flex-wrap items-center gap-1.5">
          {b.target ? <KindPill kind={b.target} /> : null}
          {b.promoter ? <Text className="text-sm text-muted-foreground">behind</Text> : null}
          {b.promoter ? <KindPill kind={b.promoter} /> : null}
          {b.needs.length ? <Text className="text-sm text-muted-foreground">once there is</Text> : null}
          {b.needs.map((kind) => (
            <KindPill key={kind.id} kind={kind} />
          ))}
        </View>
      );
    case BehaviourType.Relates:
      return (
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text className="text-sm text-muted-foreground">{b.relation?.label.toLowerCase() ?? 'relates to'}</Text>
          {b.perEntity ? (
            <Text className="text-sm text-muted-foreground">others, each its own</Text>
          ) : b.target ? (
            <LinkPill href={mikroRoute.entityKind(b.target.id)} label={b.target.label} kind={b.target} />
          ) : null}
        </View>
      );
    case BehaviourType.Storable:
      return (
        <Text className="text-sm text-foreground">
          {conditionsText(b.storageConditions) ? `Keep at ${conditionsText(b.storageConditions)}` : 'Kept in storage'}
        </Text>
      );
    case BehaviourType.Expires:
      return b.expiresOn ? <Expiry on={b.expiresOn} /> : <Text className="text-sm text-muted-foreground">Expires</Text>;
    case BehaviourType.Quantified:
      return <Text className="text-sm text-foreground">{"Each one's amount, drawn from by its uses"}</Text>;
    case BehaviourType.Orderable:
      return b.offer ? (
        <Pressable
          disabled={!b.offer.url}
          onPress={() => b.offer?.url && Linking.openURL(b.offer.url)}
          className="flex-row items-center gap-1.5"
          accessibilityRole={b.offer.url ? 'link' : undefined}
        >
          <Text className={`text-sm ${b.offer.url ? 'text-primary' : 'text-foreground'}`}>{offerText(b.offer)}</Text>
          {b.offer.url ? <ExternalLink size={12} color={colors.primary} /> : null}
        </Pressable>
      ) : null;
    case BehaviourType.Identifiable:
      return (
        <Text className="text-sm text-foreground">
          Named by pseudonym
          {b.pseudonymTemplate ? <Text className="font-mono text-[13px] text-muted-foreground"> {b.pseudonymTemplate}</Text> : null}
        </Text>
      );
    case BehaviourType.Barcoded:
      return <Text className="text-sm text-foreground">Each one carries a code of its own</Text>;
    default:
      return null;
  }
}

/** One kind of behaviour: its glyph, its name, and what each of them says. */
function BehaviourRow({ type, items }: { type: BehaviourType; items: Behaviour[] }) {
  return (
    <View className="flex-row gap-3 px-4 py-3">
      <KindTile icon={BEHAVIOUR_ICON[type]} size={30} />
      <View className="min-w-0 flex-1 gap-1.5">
        <Text className="text-[13px] font-semibold text-foreground">{BEHAVIOUR_LABEL[type]}</Text>
        {items.map((behaviour) => (
          <Says key={behaviour.id} behaviour={behaviour} />
        ))}
      </View>
    </View>
  );
}

/**
 * What a kind does (its behaviours), a row for each kind of thing it does:
 * where it fluoresces on the spectrum, what it binds and carries, how it is
 * kept, when it expires, where it is ordered.
 */
export function KindBehaviours({ behaviours }: { behaviours: readonly Behaviour[] }) {
  const groups = groupBehaviours(behaviours);
  if (!groups.length) return null;
  return (
    <>
      <Heading title="What it does" />
      <CardList>
        {groups.map((group) => (
          <BehaviourRow key={group.type} type={group.type} items={group.items} />
        ))}
      </CardList>
    </>
  );
}
