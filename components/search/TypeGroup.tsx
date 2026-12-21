import { ActivityIndicator, View } from 'react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { SearchItem, SearchRow, SearchSectionHeader } from './SearchRow';

export type EntityPick = {
  identifier: string;
  id: string;
  label: string;
  description?: string;
  route: string;
};

export type Props = { term: string; onPick: (pick: EntityPick) => void };
export type TypeProps = Props & { kindId?: string };

export const toItem = (pick: EntityPick, icon: SearchItem['icon'], onPick: Props['onPick']): SearchItem => ({
  key: `entity:${pick.identifier}:${pick.id}`,
  title: pick.label,
  description: pick.description,
  icon,
  onSelect: () => onPick(pick),
});

export function Group({ title, items, loading }: { title: string; items: SearchItem[]; loading: boolean }) {
  const colors = useThemeColors();
  if (items.length === 0 && !loading) return null;
  return (
    <View>
      <SearchSectionHeader title={title} />
      {items.length === 0 ? (
        <ActivityIndicator className="py-3" color={colors.mutedForeground} />
      ) : (
        items.map((item) => <SearchRow key={item.key} item={item} />)
      )}
    </View>
  );
}

type Row = { id: string; href: string; icon: SearchItem['icon']; title: string; detail?: string };

/** One kind of thing, as its list query finds it. */
export function TypeGroup({ title, identifier, rows, loading, onPick }: { title: string; identifier: string; rows: Row[]; loading: boolean; onPick: Props['onPick'] }) {
  const items = rows.map((row) => toItem({ identifier, id: row.id, label: row.title, description: row.detail, route: row.href }, row.icon, onPick));
  return <Group title={title} items={items} loading={loading} />;
}
