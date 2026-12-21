import { MikroRow } from '@/components/mikro/MikroRow';
import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { PagedList } from '@/components/mikro/PagedList';
import { MikroScreen } from '@/components/mikro/states';
import { GetProtocolsDocument, type ListProtocolFragment } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { ClipboardList } from 'lucide-react-native';
import * as React from 'react';

/** What a protocol takes, in its role keys: "@mouse @buffer → @slice". */
const takes = (protocol: ListProtocolFragment) => {
  const roles = protocol.roles.filter((role) => !role.implicit).map((role) => `@${role.key}`);
  return [roles.join(' '), protocol.version ? `v${protocol.version.number}` : null].filter(Boolean).join(' · ');
};

/** Every protocol, by name: open one to read its steps, or to perform it. */
export default function ProtocolsScreen() {
  const [search, setSearch] = React.useState('');
  return (
    <MikroScreen>
      <SearchField placeholder="Search protocols" onSearch={setSearch} />
      <PagedList<ListProtocolFragment>
        key={search}
        document={GetProtocolsDocument}
        field="protocols"
        filters={search ? { search } : {}}
        ordering={[{ name: 'ASC' }]}
        renderItem={(protocol) => (
          <MikroRow href={mikroRoute.protocol(protocol.id)} icon={ClipboardList} title={protocol.name} detail={protocol.description || takes(protocol)} />
        )}
        what="protocols"
        empty={
          search
            ? { title: 'Nothing matches', description: `No protocol matches “${search}”.` }
            : { title: 'No protocols', description: 'Protocols are written on the desktop; perform them here.' }
        }
      />
    </MikroScreen>
  );
}
