import { AdminScreen, LokList, LokRow } from '@/components/lok/parts';
import { ClientsDocument, type ListClientFragment } from '@/lib/lok/api/graphql';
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
          <LokRow
            href={`/team/clients/${client.id}`}
            square
            image={client.release?.logo?.presignedUrl ?? client.release?.app.logo?.presignedUrl}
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
