import { PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import { BehaviourType, useCreateEntityMutation } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { codeText, referenceOf } from '@/lib/mikro/codes';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { toast } from 'sonner-native';

type Kind = { id: string; label: string; behaviours?: readonly { type: BehaviourType }[] };

/** A new thing of a kind: its name, and a code if it has one (a tube's label, an animal's tag). It opens once made. */
export function NewEntitySheet({ kind, visible, onClose }: { kind: Kind; visible: boolean; onClose: () => void }) {
  return (
    <PickerSheet visible={visible} title={`New ${kind.label}`} onClose={onClose}>
      <NewEntityForm kind={kind} onDone={onClose} />
    </PickerSheet>
  );
}

export function NewEntityForm({
  kind,
  code,
  onDone,
}: {
  kind: Kind;
  /** What was scanned off its label. */
  code?: string;
  onDone: () => void;
}) {
  const colors = useThemeColors();
  const [name, setName] = React.useState('');
  const scanned = code ? codeText(referenceOf(code)) : '';
  const [reference, setReference] = React.useState(scanned);
  const [create, { loading }] = useCreateEntityMutation({ refetchQueries: ['GetEntityKind', 'GetKindEntities', 'GetEntities'] });
  const barcoded = kind.behaviours?.some((behaviour) => behaviour.type === BehaviourType.Barcoded);
  const ready = name.trim().length > 0 && !loading;
  const make = async () => {
    // Left as scanned: the code itself, with what of it cannot be seen (a separator).
    const label = code && reference === scanned ? code : reference;
    const result = await create({ variables: { input: { kind: kind.id, name: name.trim(), reference: label.trim() ? referenceOf(label) : undefined } } }).catch(
      (error: Error) => void toast.error(`Could not create it: ${error.message}`),
    );
    const made = result?.data?.createEntity;
    if (!made) return;
    onDone();
    showDetail(mikroRoute.entity(made.id));
  };
  const field = 'rounded-xl border border-border bg-background px-3 py-3 text-base';
  return (
    <View className="gap-3 px-3">
      <View className="gap-1">
        <Text className="text-xs text-muted-foreground">Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          autoFocus
          placeholder={`Which ${kind.label.toLowerCase()}`}
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="next"
          style={{ color: colors.foreground }}
          className={field}
        />
      </View>
      <View className="gap-1">
        <Text className="text-xs text-muted-foreground">Code (optional)</Text>
        <TextInput
          value={reference}
          onChangeText={setReference}
          placeholder={barcoded ? 'Leave it empty: it gets its own' : 'What its label or tag says'}
          placeholderTextColor={colors.mutedForeground}
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => ready && void make()}
          style={{ color: colors.foreground }}
          className={field}
        />
      </View>
      <Pressable
        onPress={() => void make()}
        disabled={!ready}
        accessibilityRole="button"
        className={`mt-2 h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-primary ${ready ? 'active:opacity-80' : 'opacity-40'}`}
      >
        {loading ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
        <Text className="text-[15px] font-semibold text-primary-foreground">Make {kind.label}</Text>
      </Pressable>
    </View>
  );
}
