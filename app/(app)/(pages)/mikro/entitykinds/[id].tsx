import { MikroMissing, MikroScreen } from '@/components/mikro/states';
import { KindSheet } from '@/components/mikro/knowledge/KindSheet';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { NewEntitySheet } from '@/components/mikro/knowledge/NewEntitySheet';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import { type GetEntityKindQuery, useGetEntityKindQuery } from '@/lib/mikro/api/graphql';
import { CATEGORY_LABEL } from '@/lib/mikro/knowledge';
import { usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { useLocalSearchParams } from 'expo-router';
import { FileText, Plus, Tags } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

type Kind = NonNullable<GetEntityKindQuery['entityKind']>;

/** New in the dock; its schema and every kind as links at the top. */
function KindContext({ kind }: { kind: Kind }) {
  const [making, setMaking] = React.useState(false);
  const make = () => setMaking(true);
  useDockAction({ label: 'New', icon: Plus, run: make });
  usePageContext({
    kind: 'Kind',
    title: kind.label,
    actions: [
      { key: 'new', label: `New ${kind.label}`, short: 'New', description: 'Record one more', icon: Plus, run: make },
      {
        key: 'schema',
        label: 'Schema',
        description: `${kind.attributes.length} attributes, what it does and may hold`,
        icon: FileText,
        route: `/mikro/entitykinds/schema/${kind.id}`,
      },
      { key: 'kinds', label: 'Every kind', short: 'Kinds', description: 'Knowledge', icon: Tags, route: '/mikro/entitykinds' },
    ],
  });
  return <NewEntitySheet kind={kind} visible={making} onClose={() => setMaking(false)} />;
}

/** The kind, small: its glyph, name, how many, what category. */
function KindLine({ kind }: { kind: Kind }) {
  return (
    <View className="flex-row items-center gap-3 px-4 pb-1 pt-3">
      <KindTile kind={kind} size={40} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[22px] font-bold tracking-tight text-foreground">
          {kind.label}
        </Text>
        <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
          {[`${kind.entityCount} ${kind.entityCount === 1 ? 'entity' : 'entities'}`, CATEGORY_LABEL[kind.category], kind.description].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
}

/**
 * A kind of thing is its things: the table of them, front and centre, a
 * column per attribute (`KindSheet`). What it records and does, its schema,
 * is a page of its own, linked at the top.
 */
export default function EntityKindScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useGetEntityKindQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const kind = data?.entityKind;
  usePageTitle(kind?.label ?? null);
  return (
    <MikroScreen>
      {kind ? (
        <>
          <KindContext kind={kind} />
          <KindSheet kind={kind.id} attributes={kind.attributes} header={<KindLine kind={kind} />} />
        </>
      ) : (
        <MikroMissing loading={loading} error={error} what="kind" />
      )}
    </MikroScreen>
  );
}
