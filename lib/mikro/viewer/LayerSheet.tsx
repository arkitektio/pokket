import {Slider} from '@/components/ports/fields/SliderField';
import {Text} from '@/components/ui/text';
import type {ViewerSceneFragment} from '@/lib/mikro/api/graphql';
import {humanize} from '@/lib/mikro/format';
import {channelLight} from '@/lib/mikro/recording/channelLight';
import {lightText} from '@/lib/mikro/recording/channelName';
import {useDatasetRecording} from '@/lib/mikro/recording/useRecording';
import {valuesText} from '@/lib/mikro/valuesText';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {Eye, EyeOff, Plus, X} from 'lucide-react-native';
import * as React from 'react';
import {ActivityIndicator, Modal, Pressable, ScrollView, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {toast} from 'sonner-native';
import {useAddDerived, useSceneDerived, type Derived, type DerivedAs} from './derived';
import type {Look, Looks} from './looks';
import type {SceneModel} from './model';

const KIND: Record<string, string> = {
  IntensityLayer: 'Intensity',
  ImageLayer: 'Image',
  RgbLayer: 'RGB',
  LabelLayer: 'Labels',
  MeshLayer: 'Mesh',
  AnnotationLayer: 'Shapes',
};

const AS: Record<DerivedAs, string> = {label: 'labels', intensity: 'an image', mesh: 'a mesh', annotation: 'shapes'};

/** Outline widths worth a tap, in voxels; 0 is filled. As orkestrator's. */
const OUTLINES = [0, 1, 2, 3];

const Heading = ({title}: {title: string}) => (
  <Text className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
);

function Chip({label, on, onPress}: {label: string; on: boolean; onPress: () => void}) {
  return (
    <Pressable
      onPress={onPress}
      className={`rounded-full border px-3 py-1 active:opacity-70 ${on ? 'border-primary bg-primary' : 'border-border bg-background'}`}
    >
      <Text className={`text-xs ${on ? 'text-primary-foreground' : 'text-foreground'}`}>{label}</Text>
    </Pressable>
  );
}

type Layer = ViewerSceneFragment['layers'][number];

/** What the layer's channel is by what is on record: what its values are of, else the light it was recorded with. */
const useWorkedOutName = (layer: Layer): string | null => {
  const lens = 'lens' in layer && layer.lens && 'activeAnchors' in layer.lens ? layer.lens : null;
  const {recorded} = useDatasetRecording(lens?.dataset.id);
  return React.useMemo(() => {
    if (!lens) return null;
    const pins = lens.slices.flatMap(({axis, start, stop}) => (start != null && stop === start + 1 ? [{axis, value: start}] : []));
    const channel = pins.find(({axis}) => axis === 'c')?.value ?? null;
    // Of several channels at once there is no one light.
    const several = channel === null && lens.axisNames.includes('c');
    return valuesText(lens.activeAnchors, pins) ?? (several ? null : lightText(channelLight(recorded, channel)));
  }, [lens, recorded]);
};

function LayerRow({
  layer,
  look,
  why,
  onLook,
}: {
  layer: Layer;
  look: Look;
  /** Why the phone does not draw it, when it does not. */
  why: string | null;
  onLook: (patch: Partial<Look>) => void;
}) {
  const colors = useThemeColors();
  const name = layer.name ?? ('lens' in layer ? layer.lens?.name : null) ?? humanize(layer.kind);
  const workedOut = useWorkedOutName(layer);
  const kind = [KIND[layer.__typename] ?? humanize(layer.kind), workedOut === name ? null : workedOut].filter(Boolean).join(' · ');
  const Icon = look.visible ? Eye : EyeOff;
  return (
    <View className="gap-2 border-b border-border px-4 py-3">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text numberOfLines={1} className={`text-sm font-medium ${look.visible ? 'text-foreground' : 'text-muted-foreground'}`}>
            {name}
          </Text>
          <Text numberOfLines={2} className="text-xs text-muted-foreground">
            {why ? `${kind} · not drawn on the phone: ${why}` : kind}
          </Text>
        </View>
        {why ? null : (
          <Pressable
            onPress={() => onLook({visible: !look.visible})}
            hitSlop={10}
            accessibilityRole="switch"
            accessibilityState={{checked: look.visible}}
            accessibilityLabel={look.visible ? `Hide ${name}` : `Show ${name}`}
            className="p-1 active:opacity-60"
          >
            <Icon size={20} color={look.visible ? colors.foreground : colors.mutedForeground} />
          </Pressable>
        )}
      </View>
      {!why && look.visible ? (
        <>
          <View className="flex-row items-center gap-3">
            <Text className="w-20 text-xs text-muted-foreground">Opacity {Math.round(look.opacity * 100)}%</Text>
            <View className="flex-1">
              <Slider value={look.opacity} min={0} max={1} step={0.05} onChange={opacity => onLook({opacity})} />
            </View>
          </View>
          {layer.__typename === 'LabelLayer' ? (
            <View className="flex-row items-center gap-2">
              <Text className="w-20 text-xs text-muted-foreground">Outline</Text>
              {OUTLINES.map(width => (
                <Chip key={width} label={width ? `${width} px` : 'Filled'} on={look.outline === width} onPress={() => onLook({outline: width})} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function DerivedRow({item, onAdd}: {item: Derived; onAdd: () => Promise<unknown>}) {
  const colors = useThemeColors();
  const [adding, setAdding] = React.useState(false);
  const add = () => {
    setAdding(true);
    onAdd()
      .catch((error: Error) => toast.error(`Could not add ${item.name}: ${error.message}`))
      .finally(() => setAdding(false));
  };
  return (
    <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
      <View className="flex-1">
        <Text numberOfLines={1} className={`text-sm ${item.as ? 'text-foreground' : 'text-muted-foreground'}`}>
          {item.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {[item.from ? `from ${item.from}` : null, item.as ? `as ${AS[item.as]}` : 'not placeable in this scene'].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {item.as ? (
        <Pressable
          onPress={add}
          disabled={adding}
          hitSlop={8}
          accessibilityLabel={`Add ${item.name} to the scene`}
          className="flex-row items-center gap-1 rounded-full border border-border px-3 py-1.5 active:opacity-70"
        >
          {adding ? <ActivityIndicator size="small" color={colors.primary} /> : <Plus size={14} color={colors.primary} />}
          <Text className="text-xs font-medium text-primary">Add</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The viewer's layer menu, up from the bottom over the lower part of the
 * scene, which stays in view and changes as you go: each layer's visibility
 * and opacity, a mask's outline (orkestrator's card controls; for this
 * viewing only), and below them what was derived from the scene's data, to
 * add as a layer (that one is saved to the scene).
 */
export function LayerSheet({
  open,
  onClose,
  scene,
  model,
  looks,
  onLook,
}: {
  open: boolean;
  onClose: () => void;
  scene: ViewerSceneFragment;
  model: SceneModel;
  looks: Looks;
  onLook: (id: string, patch: Partial<Look>) => void;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const {derived, loading, error} = useSceneDerived(scene, open);
  const add = useAddDerived(scene);
  const skipped = new Map(model.skipped.map(entry => [entry.id, entry.why]));
  const layers = [...scene.layers].sort((p, q) => q.order - p.order);

  return (
    <Modal transparent visible={open} animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose} accessibilityLabel="Close layers" />
      <View style={{paddingBottom: insets.bottom, maxHeight: '60%'}} className="rounded-t-2xl border-t border-border bg-card">
        <View className="flex-row items-center px-4 pb-1 pt-3">
          <Text className="flex-1 text-base font-semibold text-card-foreground">Layers</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="active:opacity-60">
            <X size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>
        <ScrollView>
          {layers.map(layer => (
            <LayerRow
              key={layer.id}
              layer={layer}
              look={looks.get(layer.id) ?? {visible: layer.visible, opacity: layer.opacity, outline: 0}}
              why={skipped.get(layer.id) ?? null}
              onLook={patch => onLook(layer.id, patch)}
            />
          ))}
          <Heading title="↓ Derived from this scene's data" />
          {loading && !derived.length ? <ActivityIndicator className="py-4" color={colors.primary} /> : null}
          {error ? <Text className="px-4 py-2 text-xs text-destructive">{error.message}</Text> : null}
          {!loading && !error && !derived.length ? (
            <Text className="px-4 py-2 text-xs text-muted-foreground">Nothing was made from what this scene draws.</Text>
          ) : null}
          {derived.map(item => (
            <DerivedRow key={item.key} item={item} onAdd={() => add(item)} />
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}
