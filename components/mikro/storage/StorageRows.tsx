import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import type { ListStorageFragment, ListStorageTypeFragment } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { conditionsText, fillText, layoutText, pathText } from '@/lib/mikro/storage';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronRight, LayoutTemplate, Refrigerator } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/**
 * A storage as a row: its name, where it sits when it is deep in the tree
 * (`showPath`, for a search), its slots and how it is kept, and how full it is.
 */
export function StorageRow({ storage, showPath = false, card = false }: { storage: ListStorageFragment; showPath?: boolean; card?: boolean }) {
  const colors = useThemeColors();
  const facts = [storage.type?.name, layoutText(storage.layout), conditionsText(storage.conditions)].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => showDetail(mikroRoute.storage(storage.id))}
      className={`flex-row items-center gap-3 px-4 py-3 active:bg-muted ${card ? '' : 'border-b border-border'}`}
    >
      <KindTile icon={Refrigerator} size={36} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[15px] font-semibold text-foreground">
          {storage.name}
        </Text>
        {showPath && storage.path.length > 1 ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            in {pathText(storage.path.slice(0, -1))}
          </Text>
        ) : null}
        {facts ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {facts}
          </Text>
        ) : null}
      </View>
      <Text className="text-xs tabular-nums text-muted-foreground">{fillText(storage)}</Text>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

/** A storage type (a template: "9 × 9 cryobox") as a row; it opens the storages made from it. */
export function StorageTypeRow({ type, onPress }: { type: ListStorageTypeFragment; onPress: () => void }) {
  const colors = useThemeColors();
  const facts = [layoutText(type.layout) ?? 'No slots', conditionsText(type.conditions)].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 border-b border-border px-4 py-3 active:bg-muted">
      <KindTile icon={LayoutTemplate} size={36} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[15px] font-semibold text-foreground">
          {type.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {facts}
        </Text>
        {type.description ? (
          <Text numberOfLines={2} className="text-xs text-muted-foreground">
            {type.description}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}
