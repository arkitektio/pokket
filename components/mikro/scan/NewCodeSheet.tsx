import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { NewEntityForm } from '@/components/mikro/knowledge/NewEntitySheet';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import { Ordering, useGetEntitiesQuery, useGetEntityKindsQuery } from '@/lib/mikro/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, ScrollView } from 'react-native';

const SHOWN = 40;

/** The term once typing pauses. */
const useSettled = (term: string) => {
  const [settled, setSettled] = React.useState(term);
  React.useEffect(() => {
    const timer = setTimeout(() => setSettled(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);
  return settled;
};

function Nothing({ loading, error, text }: { loading: boolean; error?: Error; text: string }) {
  const colors = useThemeColors();
  if (loading) return <ActivityIndicator className="py-6" color={colors.primary} />;
  return <Text className="px-3 py-6 text-center text-sm text-muted-foreground">{error ? `Could not load them: ${error.message}` : text}</Text>;
}

function PickKind({ onPick }: { onPick: (kind: { id: string; label: string }) => void }) {
  const [term, setTerm] = React.useState('');
  const search = useSettled(term);
  const { data, loading, error } = useGetEntityKindsQuery({
    variables: { filters: search ? { search } : {}, ordering: [{ label: Ordering.Asc }], pagination: { limit: SHOWN } },
    fetchPolicy: 'cache-and-network',
  });
  const kinds = data?.entityKinds ?? [];
  return (
    <>
      <PickerSearch value={term} onChangeText={setTerm} placeholder="What is it? A mouse, a slice, a reagent…" />
      <ScrollView keyboardShouldPersistTaps="handled">
        {kinds.map((kind) => (
          <PickerRow key={kind.id} leading={<KindTile kind={kind} size={28} />} title={kind.label} detail={kind.description} onPress={() => onPick(kind)} />
        ))}
        {kinds.length ? null : <Nothing loading={loading} error={error} text={search ? 'No kind has that in its name.' : 'No kinds yet. Make one on the desktop.'} />}
      </ScrollView>
    </>
  );
}

/** A new thing with the scanned code on it: what kind, then its name. */
export function NewWithCodeSheet({ code, visible, onClose }: { code: string; visible: boolean; onClose: () => void }) {
  const [kind, setKind] = React.useState<{ id: string; label: string } | null>(null);
  const close = () => {
    setKind(null);
    onClose();
  };
  return (
    <PickerSheet visible={visible} title={kind ? `New ${kind.label}` : 'New, with this code'} onClose={close}>
      {kind ? <NewEntityForm kind={kind} code={code} onDone={close} /> : <PickKind onPick={setKind} />}
    </PickerSheet>
  );
}

function PickEntity({ onPick }: { onPick: (entity: { id: string; name: string }) => void }) {
  const [term, setTerm] = React.useState('');
  const search = useSettled(term);
  // Only what has no code yet: a code is given once.
  const { data, loading, error } = useGetEntitiesQuery({
    variables: { filters: { reference: { isNull: true }, ...(search ? { search } : {}) }, ordering: [{ createdAt: Ordering.Desc }], pagination: { limit: SHOWN } },
    fetchPolicy: 'cache-and-network',
  });
  const entities = data?.entities ?? [];
  return (
    <>
      <PickerSearch value={term} onChangeText={setTerm} placeholder="Which one?" />
      <ScrollView keyboardShouldPersistTaps="handled">
        {entities.map((entity) => (
          <PickerRow key={entity.id} leading={<KindTile kind={entity.kind} size={28} />} title={entity.name} detail={entity.kind.label} onPress={() => onPick(entity)} />
        ))}
        {entities.length ? null : <Nothing loading={loading} error={error} text={search ? 'Nothing without a code has that in its name.' : 'Everything has a code already.'} />}
      </ScrollView>
    </>
  );
}

/** Something there is already, to put the scanned code on. */
export function PickEntitySheet({ visible, onPick, onClose }: { visible: boolean; onPick: (entity: { id: string; name: string }) => void; onClose: () => void }) {
  return (
    <PickerSheet visible={visible} title="Put this code on" onClose={onClose}>
      <PickEntity onPick={onPick} />
    </PickerSheet>
  );
}
