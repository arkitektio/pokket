import { CategoryTabs } from '@/components/mikro/knowledge/CategoryTabs';
import { KindCard } from '@/components/mikro/knowledge/KnowledgeCards';
import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { PagedList } from '@/components/mikro/PagedList';
import { MikroScreen } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { GetEntityKindsDocument, KindCategory, type ListEntityKindFragment } from '@/lib/mikro/api/graphql';
import { CATEGORY_HINT, CATEGORY_PLURAL } from '@/lib/mikro/knowledge';
import * as React from 'react';
import { View } from 'react-native';

/** The kinds of things, one category at a time, as cards: orkestrator's knowledge page. */
export default function EntityKindsScreen() {
  const [category, setCategory] = React.useState<KindCategory>(KindCategory.Specimen);
  const [search, setSearch] = React.useState('');
  return (
    <MikroScreen>
      <SearchField placeholder="Search kinds" onSearch={setSearch} />
      <View className="gap-2 px-4 pt-3">
        <CategoryTabs active={category} onSelect={setCategory} />
        <Text className="px-1 text-xs text-muted-foreground">{CATEGORY_HINT[category]}</Text>
      </View>
      <PagedList<ListEntityKindFragment>
        key={`${category}|${search}`}
        document={GetEntityKindsDocument}
        field="entityKinds"
        filters={{ category: [category], ...(search ? { search } : {}) }}
        ordering={[{ label: 'ASC' }]}
        columns={2}
        renderItem={(kind) => <KindCard kind={kind} />}
        what="kinds"
        empty={
          search
            ? { title: 'Nothing matches', description: `No kind matches “${search}”.` }
            : { title: `No ${CATEGORY_PLURAL[category].toLowerCase()}`, description: 'Kinds of things are made on the desktop.' }
        }
      />
    </MikroScreen>
  );
}
