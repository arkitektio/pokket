import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { PagedList } from '@/components/mikro/PagedList';
import { MikroScreen } from '@/components/mikro/states';
import { StorageTypeRow } from '@/components/mikro/storage/StorageRows';
import { GetStorageTypesDocument, type ListStorageTypeFragment } from '@/lib/mikro/api/graphql';
import { showPage } from '@/lib/navigation';
import * as React from 'react';

/** The storage types: templates ("9 × 9 cryobox", "5-shelf rack") whose layout and conditions a storage copies. */
export default function StorageTypesScreen() {
  const [search, setSearch] = React.useState('');
  return (
    <MikroScreen>
      <SearchField placeholder="Search storage types" onSearch={setSearch} />
      <PagedList<ListStorageTypeFragment>
        key={search}
        document={GetStorageTypesDocument}
        field="storageTypes"
        filters={search ? { search } : undefined}
        renderItem={(type) => (
          <StorageTypeRow type={type} onPress={() => showPage(`/mikro/storages?type=${type.id}&typeLabel=${encodeURIComponent(type.name)}`)} />
        )}
        what="storage types"
        empty={
          search
            ? { title: 'Nothing matches', description: `No storage type has “${search}” in its name.` }
            : { title: 'No storage types', description: 'Storage types are declared on the desktop.' }
        }
      />
    </MikroScreen>
  );
}
