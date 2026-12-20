import { DetailPage } from '@/components/mikro/Detail';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { CardList, FactRow, Heading, Tag } from '@/components/mikro/knowledge/Pieces';
import { PlacementRows } from '@/components/mikro/storage/EntityStorage';
import { SlotGrid } from '@/components/mikro/storage/SlotGrid';
import { StorageRow } from '@/components/mikro/storage/StorageRows';
import { Text } from '@/components/ui/text';
import { GetStorageDocument, type GetStorageQuery } from '@/lib/mikro/api/graphql';
import { dayLabel, mikroRoute } from '@/lib/mikro/format';
import { conditionsText, fillText, layoutText } from '@/lib/mikro/storage';
import { showDetail } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronRight, LayoutTemplate, Refrigerator } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Storage = NonNullable<GetStorageQuery['storage']>;

/** What search offers on a storage: the one it is in, the storages of its type, every storage. */
function StorageContext({ storage }: { storage: Storage }) {
  usePageContext({
    kind: 'Storage',
    title: storage.name,
    actions: [
      ...(storage.parent
        ? [{ key: 'parent', label: storage.parent.name, description: 'What it is in', icon: Refrigerator, route: mikroRoute.storage(storage.parent.id) }]
        : []),
      ...(storage.type
        ? [
            {
              key: 'type',
              label: `Every ${storage.type.name}`,
              description: 'Storages of its type',
              icon: LayoutTemplate,
              route: `/mikro/storages?type=${storage.type.id}&typeLabel=${encodeURIComponent(storage.type.name)}`,
            },
          ]
        : []),
      { key: 'all', label: 'All storage', description: 'From the top of the tree', icon: Refrigerator, route: '/mikro/storages' },
    ],
  });
  return null;
}

/**
 * One storage (orkestrator's `StoragePage`): where it sits, how it is kept,
 * and what is in it. One with slots is drawn as its grid; what sits outside
 * any slot is listed under it.
 */
export default function StorageScreen() {
  const colors = useThemeColors();
  return (
    <DetailPage document={GetStorageDocument} pick={(data: GetStorageQuery) => data.storage} title={(storage) => storage.name} what="storage">
      {(storage) => {
        const ancestors = storage.path.slice(0, -1);
        const looseStorages = storage.children.filter((child) => !child.parentSlot);
        const looseContents = storage.contents.filter((placement) => !placement.slot);
        const kept = conditionsText(storage.conditions);
        const empty = !storage.layout && !looseStorages.length && !looseContents.length;
        return (
          <View className="pb-10">
            <StorageContext storage={storage} />
            <View className="gap-3 px-4 pb-2 pt-3">
              {ancestors.length ? (
                <View className="flex-row flex-wrap items-center gap-1">
                  {ancestors.map((ancestor) => (
                    <Pressable key={ancestor.id} onPress={() => showDetail(mikroRoute.storage(ancestor.id))} className="flex-row items-center gap-1">
                      <Text className="text-[13px] text-muted-foreground">{ancestor.name}</Text>
                      <ChevronRight size={12} color={colors.mutedForeground} />
                    </Pressable>
                  ))}
                  {storage.parentSlot ? <Text className="text-[13px] text-muted-foreground">at {storage.parentSlot.label}</Text> : null}
                </View>
              ) : null}
              <View className="flex-row items-center gap-3.5">
                <KindTile icon={Refrigerator} size={54} />
                <View className="min-w-0 flex-1 gap-1">
                  <Text selectable numberOfLines={2} className="text-[26px] font-bold leading-8 tracking-tight text-foreground">
                    {storage.name}
                  </Text>
                  {storage.type ? <Text className="text-[13px] text-muted-foreground">{storage.type.name}</Text> : null}
                </View>
              </View>
              <View className="flex-row flex-wrap gap-1.5">
                {storage.layout ? <Tag>{layoutText(storage.layout)}</Tag> : null}
                {kept ? <Tag on>{kept}</Tag> : null}
                <Tag>{fillText(storage)}</Tag>
              </View>
              {storage.description ? <Text className="text-sm text-muted-foreground">{storage.description}</Text> : null}
            </View>

            {storage.layout ? (
              <>
                <Heading title="Slots" note={String(storage.layout.capacity)} />
                <SlotGrid storage={storage} />
              </>
            ) : null}

            {looseStorages.length ? (
              <>
                <Heading title="Inside" note={String(looseStorages.length)} />
                <CardList>
                  {looseStorages.map((child) => (
                    <StorageRow key={child.id} storage={child} card />
                  ))}
                </CardList>
              </>
            ) : null}

            {looseContents.length ? (
              <>
                <Heading title="Kept here" note={String(looseContents.length)} />
                <PlacementRows placements={looseContents} />
              </>
            ) : null}

            {empty ? <Text className="px-4 pt-6 text-sm text-muted-foreground">Nothing is kept here yet.</Text> : null}

            <Heading title="About" />
            <CardList>
              {[
                <FactRow key="made" label="Made" value={dayLabel(storage.createdAt)} />,
                storage.parent ? (
                  <FactRow
                    key="in"
                    label="In"
                    value={
                      <Text onPress={() => storage.parent && showDetail(mikroRoute.storage(storage.parent.id))} className="text-sm text-primary">
                        {storage.parent.name}
                        {storage.parentSlot ? ` · ${storage.parentSlot.label}` : ''}
                      </Text>
                    }
                  />
                ) : null,
              ].filter(Boolean)}
            </CardList>
          </View>
        );
      }}
    </DetailPage>
  );
}
