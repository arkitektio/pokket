import { AdminScreen, LokList } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { ClientsDocument, type ListClientFragment } from '@/lib/lok/api/graphql';
import { Plug } from 'lucide-react-native';
import * as React from 'react';

/** Every client registered with lok: an installed release of an app, for someone. */
export default function ClientsScreen() {
  return (
    <AdminScreen>
      <LokList<ListClientFragment>
        document={ClientsDocument}
        field="clients"
        placeholder="Search clients…"
        renderItem={(client) => (
          <MikroRow
            href={`/team/clients/${client.id}`}
            icon={Plug}
            title={client.name}
            detail={[client.release ? `${client.release.app.identifier} ${client.release.version}` : null, client.kind, client.user?.username].filter(Boolean).join(' · ')}
          />
        )}
        what="clients"
        empty={{ title: 'No clients', description: 'No app was installed yet.' }}
      />
    </AdminScreen>
  );
}
