import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useMyBrandQuery, useUpdateMembershipColorsMutation } from '@/lib/lok/api/graphql';
import { resolveBrand, useThemeColors } from '@/lib/theme/BrandProvider';
import { oklchToRgb } from '@/lib/theme/oklch';
import { Check } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { toast } from 'sonner-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** orkestrator's presets: the same names and numbers, so a colour picked on either app is one of these. */
export const BRAND_PRESETS = [
  { name: 'Red', hue: 27, chroma: 0.22 },
  { name: 'Orange', hue: 45, chroma: 0.2 },
  { name: 'Amber', hue: 70, chroma: 0.2 },
  { name: 'Yellow', hue: 100, chroma: 0.18 },
  { name: 'Lime', hue: 130, chroma: 0.18 },
  { name: 'Green', hue: 145, chroma: 0.18 },
  { name: 'Emerald', hue: 160, chroma: 0.16 },
  { name: 'Teal', hue: 175, chroma: 0.15 },
  { name: 'Cyan', hue: 195, chroma: 0.15 },
  { name: 'Sky', hue: 225, chroma: 0.15 },
  { name: 'Blue', hue: 250, chroma: 0.2 },
  { name: 'Indigo', hue: 275, chroma: 0.2 },
  { name: 'Violet', hue: 290, chroma: 0.2 },
  { name: 'Purple', hue: 310, chroma: 0.2 },
  { name: 'Fuchsia', hue: 330, chroma: 0.2 },
  { name: 'Pink', hue: 345, chroma: 0.2 },
  { name: 'Rose', hue: 355, chroma: 0.2 },
];

/** A brand as the colour it is seen as: oklch(60% c h), the swatch orkestrator draws. */
export const swatchColor = (hue: number, chroma: number) => {
  const { r, g, b } = oklchToRgb(0.6, chroma, hue);
  const channel = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
};

const HUES = Array.from({ length: 13 }, (_, index) => index * 30);

/** The hue as a strip to drag along, at the chroma in use; it says where it was let go. */
function HueStrip({ hue, chroma, onChange, onDone }: { hue: number; chroma: number; onChange: (hue: number) => void; onDone: (hue: number) => void }) {
  const [width, setWidth] = React.useState(0);
  const last = React.useRef(hue);
  const at = (x: number) => {
    const next = Math.round(Math.min(360, Math.max(0, (x / Math.max(1, width)) * 360)));
    last.current = next;
    onChange(next);
  };
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => at(event.nativeEvent.locationX)}
      onResponderMove={(event) => at(event.nativeEvent.locationX)}
      onResponderRelease={() => onDone(last.current)}
      accessibilityRole="adjustable"
      accessibilityLabel="Hue"
      accessibilityValue={{ min: 0, max: 360, now: Math.round(hue) }}
      style={{ height: 28, justifyContent: 'center' }}
    >
      <Svg height={14} width="100%">
        <Defs>
          <LinearGradient id="hues" x1="0" y1="0" x2="1" y2="0">
            {HUES.map((h) => (
              <Stop key={h} offset={h / 360} stopColor={swatchColor(h, chroma)} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height={14} rx={7} fill="url(#hues)" />
      </Svg>
      {width ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: (hue / 360) * width - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: swatchColor(hue, chroma) }}
          className="border-2 border-white"
        />
      ) : null}
    </View>
  );
}

/**
 * Your colour in this organization (orkestrator's theme customizer, on the
 * phone): a preset, or any hue along the strip. Saved to your membership, so
 * the desktop app wears it too; "Use organization colour" hands it back.
 */
export function BrandColor() {
  const colors = useThemeColors();
  const { data } = useMyBrandQuery({ fetchPolicy: 'cache-first', errorPolicy: 'all' });
  const [update, { loading }] = useUpdateMembershipColorsMutation();
  const brand = resolveBrand(data);
  const [draft, setDraft] = React.useState<number | null>(null);
  const organization = data?.mycontext?.organization;
  const membership = data?.me?.memberships?.find((m) => m.organization?.id === organization?.id);
  const own = membership?.brandHue != null || membership?.brandChroma != null;

  const save = (hue: number | null, chroma: number | null) => {
    setDraft(null);
    update({
      variables: { input: { brandHue: hue, brandChroma: chroma } },
      refetchQueries: ['MyBrand'],
      // The tint follows at once; the server only confirms it.
      optimisticResponse: membership?.organization
        ? {
            updateMembershipColors: {
              __typename: 'Membership',
              id: membership.id,
              brandHue: hue,
              brandChroma: chroma,
              organization: { __typename: 'Organization', id: membership.organization.id },
            },
          }
        : undefined,
      // The colour goes back with the cache.
    }).catch((error: Error) => toast.error(`Could not save the colour: ${error.message}`));
  };

  const hue = draft ?? brand.hue;
  return (
    <Card className="gap-4 border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: swatchColor(hue, brand.chroma) }} />
        <View className="flex-1">
          <Text className="text-base text-foreground">{own ? 'Your colour' : 'The organization’s colour'}</Text>
          <Text className="text-xs text-muted-foreground">
            {own ? 'In this organization, on every device' : 'Pick one to make it yours, on every device'}
          </Text>
        </View>
        {loading ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      </View>
      <View className="flex-row flex-wrap gap-2.5">
        {BRAND_PRESETS.map((preset) => {
          const on = Math.abs(preset.hue - brand.hue) < 0.5 && Math.abs(preset.chroma - brand.chroma) < 0.005;
          return (
            <Pressable
              key={preset.name}
              onPress={() => save(preset.hue, preset.chroma)}
              accessibilityRole="button"
              accessibilityLabel={preset.name}
              accessibilityState={{ selected: on }}
              hitSlop={4}
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: swatchColor(preset.hue, preset.chroma) }}
              className="items-center justify-center"
            >
              {on ? <Check size={16} color="#fff" /> : null}
            </Pressable>
          );
        })}
      </View>
      <HueStrip hue={hue} chroma={brand.chroma} onChange={setDraft} onDone={(h) => save(h, brand.chroma)} />
      {own ? (
        <Pressable onPress={() => save(null, null)} disabled={loading} className="self-start rounded-lg py-1 active:opacity-60">
          <Text className="text-sm font-medium text-primary">Use organization colour</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}
