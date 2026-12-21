import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { BarcodeSymbology, Ordering, useGetEntitiesQuery, useIssueBarcodesMutation } from '@/lib/mikro/api/graphql';
import { codeText, labelOf } from '@/lib/mikro/codes';
import { codeSvg, LABEL_SIZES, type LabelSize, labelsHtml } from '@/lib/mikro/labels';
import { onceSheetGone } from '@/lib/onceSheetGone';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { toast } from 'sonner-native';
import { useKindBarcode } from './useKindBarcode';

type Entity = { id: string; name: string; reference?: string | null; kind: { id: string; label: string } };

const SIZE_KEY = 'pokket.labelSize';
/** Points in a millimetre: what iOS lays a page out in. */
const POINTS = 72 / 25.4;
const SHOWN = 100;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The size of label printed last: a lab has one printer. */
function useLabelSize() {
  const [size, setSize] = React.useState<LabelSize>(LABEL_SIZES[1]);
  React.useEffect(() => {
    let current = true;
    AsyncStorage.getItem(SIZE_KEY)
      .then((key) => {
        const kept = LABEL_SIZES.find((one) => one.key === key);
        if (current && kept) setSize(kept);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  const pick = (next: LabelSize) => {
    setSize(next);
    AsyncStorage.setItem(SIZE_KEY, next.key).catch(() => undefined);
  };
  return [size, pick] as const;
}

/** Hands labels to the phone's own printing, once the sheet they were asked for in is gone. */
async function print(html: string, size: LabelSize) {
  const page = size.sheet ? { width: 210, height: 297 } : size;
  try {
    await Print.printAsync({ html, width: Math.round(page.width * POINTS), height: Math.round(page.height * POINTS), margins: { top: 0, right: 0, bottom: 0, left: 0 } });
  } catch (error) {
    // iOS reports a print that was cancelled as one that failed.
    if (!/did not complete|cancel/i.test(messageOf(error))) toast.error(`Could not print: ${messageOf(error)}`);
  }
}

/** What the labels look like and how big they are, then Print. */
function Labels({ kind, entities, onClose }: { kind: string; entities: readonly Entity[]; onClose: () => void }) {
  const colors = useThemeColors();
  const { symbology: ofKind } = useKindBarcode(kind);
  const symbology = ofKind ?? BarcodeSymbology.DataMatrix;
  const [size, setSize] = useLabelSize();
  const [issue, { loading }] = useIssueBarcodesMutation({ refetchQueries: ['GetEntity', 'GetEntities'] });
  const first = entities[0];
  const missing = entities.filter((entity) => !entity.reference);

  const run = async () => {
    try {
      // Those made before their kind had codes get theirs now.
      const issued = missing.length ? (await issue({ variables: { input: { entities: missing.map((entity) => entity.id) } } })).data?.issueBarcodes : [];
      const references = new Map((issued ?? []).map((entity) => [entity.id, entity.reference]));
      const labels = entities.flatMap((entity) => {
        const reference = entity.reference ?? references.get(entity.id);
        return reference ? [{ name: entity.name, kind: entity.kind.label, reference }] : [];
      });
      if (labels.length < entities.length) throw new Error('Not every code may be shown to you');
      const html = labelsHtml(labels, size, symbology);
      onClose();
      onceSheetGone(() => void print(html, size));
    } catch (error) {
      toast.error(`Could not make the labels: ${messageOf(error)}`);
    }
  };

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerClassName="gap-4 px-3 pb-4">
        {/* Paper is white, whatever the app looks like. */}
        <View className="flex-row items-center gap-3 rounded-2xl bg-white p-4">
          <View style={{ width: 88, height: 88 }} className="items-center justify-center">
            {first.reference ? (
              <SvgXml xml={codeSvg(labelOf(first.reference), symbology)} width={88} height={88} />
            ) : (
              <Text className="text-center text-xs text-neutral-500">Its code is made as you print</Text>
            )}
          </View>
          <View className="min-w-0 flex-1">
            <Text numberOfLines={2} className="text-base font-bold text-black">
              {first.name}
            </Text>
            <Text numberOfLines={1} className="text-sm text-black">
              {first.kind.label}
            </Text>
            {first.reference ? (
              <Text numberOfLines={1} className="font-mono text-xs text-black">
                {codeText(first.reference)}
              </Text>
            ) : null}
          </View>
        </View>
        <View className="gap-1.5">
          <Text className="text-xs font-medium text-muted-foreground">Size</Text>
          <View className="flex-row flex-wrap gap-1.5">
            {LABEL_SIZES.map((option) => {
              const on = option.key === size.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => setSize(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-primary bg-primary' : 'border-border bg-background'}`}
                >
                  <Text className={`text-[13px] font-medium ${on ? 'text-primary-foreground' : 'text-foreground'}`}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text className="text-xs text-muted-foreground">{size.detail}. Pick the same paper in the print window, at 100%.</Text>
        </View>
      </ScrollView>
      <Button className="mx-3 mt-2 flex-row gap-2" disabled={loading} onPress={() => void run()}>
        {loading ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
        <Text>{entities.length === 1 ? 'Print' : `Print ${entities.length} labels`}</Text>
      </Button>
    </View>
  );
}

/** Labels for these things: their codes and names. */
export function PrintLabelsSheet({ kind, entities, visible, onClose }: { kind: string; entities: readonly Entity[]; visible: boolean; onClose: () => void }) {
  return (
    <PickerSheet visible={visible} title={entities.length === 1 ? 'Print label' : 'Print labels'} onClose={onClose}>
      {entities.length ? <Labels kind={kind} entities={entities} onClose={onClose} /> : null}
    </PickerSheet>
  );
}

function Pick({ kind, onNext }: { kind: string; onNext: (entities: Entity[]) => void }) {
  const colors = useThemeColors();
  const [term, setTerm] = React.useState('');
  const [picked, setPicked] = React.useState<ReadonlyMap<string, Entity>>(new Map());
  const { data, loading, error } = useGetEntitiesQuery({
    variables: { filters: { kind }, ordering: [{ createdAt: Ordering.Desc }], pagination: { limit: SHOWN } },
    fetchPolicy: 'cache-and-network',
  });
  const needle = term.trim().toLowerCase();
  const all = data?.entities ?? [];
  const shown = needle ? all.filter((entity) => entity.name.toLowerCase().includes(needle)) : all;
  const every = shown.length > 0 && shown.every((entity) => picked.has(entity.id));
  const change = (entities: readonly Entity[], on: boolean) =>
    setPicked((was) => {
      const next = new Map(was);
      for (const entity of entities) {
        if (on) next.set(entity.id, entity);
        else next.delete(entity.id);
      }
      return next;
    });
  return (
    <View className="flex-1">
      <PickerSearch value={term} onChangeText={setTerm} placeholder="Which ones?" />
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        {shown.length ? <PickerRow title={every ? 'None of them' : `All ${shown.length}`} tone="primary" onPress={() => change(shown, !every)} /> : null}
        {shown.map((entity) => (
          <PickerRow
            key={entity.id}
            title={entity.name}
            detail={entity.reference ? codeText(entity.reference) : 'No code yet: it gets one'}
            selected={picked.has(entity.id)}
            onPress={() => change([entity], !picked.has(entity.id))}
          />
        ))}
        {shown.length ? null : loading ? (
          <ActivityIndicator className="py-6" color={colors.primary} />
        ) : (
          <Text className="px-3 py-6 text-center text-sm text-muted-foreground">{error ? `Could not load them: ${error.message}` : 'Nothing here.'}</Text>
        )}
        {all.length === SHOWN ? <Text className="px-3 py-3 text-center text-xs text-muted-foreground">The {SHOWN} newest. Older ones print from their own page.</Text> : null}
      </ScrollView>
      <Button className="mx-3 mt-2" disabled={picked.size === 0} onPress={() => onNext([...picked.values()])}>
        <Text>{picked.size ? `Next (${picked.size})` : 'Pick some'}</Text>
      </Button>
    </View>
  );
}

/** Labels for a kind's things: which ones, then their size. */
export function PickLabelsSheet({ kind, visible, onClose }: { kind: { id: string; label: string }; visible: boolean; onClose: () => void }) {
  const [entities, setEntities] = React.useState<Entity[] | null>(null);
  const close = () => {
    setEntities(null);
    onClose();
  };
  return (
    <PickerSheet visible={visible} title={entities ? `Print ${entities.length === 1 ? 'label' : 'labels'}` : `Labels for ${kind.label}`} onClose={close}>
      {entities ? <Labels kind={kind.id} entities={entities} onClose={close} /> : <Pick kind={kind.id} onNext={setEntities} />}
    </PickerSheet>
  );
}
