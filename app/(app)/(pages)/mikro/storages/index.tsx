import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { PagedList } from '@/components/mikro/PagedList';
import { MikroScreen } from '@/components/mikro/states';
import { StorageRow } from '@/components/mikro/storage/StorageRows';
import { Text } from '@/components/ui/text';
import { GetStoragesDocument, type ListStorageFragment } from '@/lib/mikro/api/graphql';
import { switchPlace } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useLocalSearchParams } from 'expo-router';
import { LayoutTemplate, X } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/**
 * Storage, from the top of the tree: the rooms and freezers in no other. A
 * search looks through the whole tree and says where each hit sits; from a
 * storage type, the storages made from it.
 */
export default function StoragesScreen() {
  const colors = useThemeColors();
  const { type, typeLabel } = useLocalSearchParams<{ type?: string; typeLabel?: string }>();
  const [search, setSearch] = React.useState('');
  usePageContext({
    kind: 'Knowledge',
    title: 'Storage',
    actions: [{ key: 'types', label: 'Storage types', description: 'The templates storages are made from', icon: LayoutTemplate, route: '/mikro/storagetypes' }],
  });
  const filters = type ? { type, ...(search ? { search } : {}) } : search ? { search } : { root: true };
  return (
    <MikroScreen>
      <SearchField placeholder="Search storage" onSearch={setSearch} />
      {type ? (
        <View className="flex-row px-4 pt-3">
          <Pressable
            onPress={() => switchPlace('/mikro/storages')}
            className="flex-row items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 py-1 pl-3 pr-2"
          >
            <Text className="text-xs font-medium text-primary">Made as {typeLabel ?? 'this type'}</Text>
            <X size={12} color={colors.primary} />
          </Pressable>
        </View>
      ) : null}
      <PagedList<ListStorageFragment>
        key={`${type ?? ''}|${search}`}
        document={GetStoragesDocument}
        field="storages"
        filters={filters}
        ordering={[{ name: 'ASC' }]}
        renderItem={(storage) => <StorageRow storage={storage} showPath={!!search || !!type} />}
        what="storage"
        empty={
          search
            ? { title: 'Nothing matches', description: `No storage has “${search}” in its name.` }
            : { title: 'No storage yet', description: 'Add the freezers and rooms things are kept in on the desktop, then the racks and boxes inside them.' }
        }
      />
    </MikroScreen>
  );
}
