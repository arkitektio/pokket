import { AdminScreen, LokList } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { ListServicesDocument, type ListServiceFragment } from '@/lib/lok/api/graphql';
import { Server } from 'lucide-react-native';
import * as React from 'react';

/** The kinds of service lok knows (mikro, rekuest…), each with its releases. */
export default function ServicesScreen() {
  return (
    <AdminScreen>
      <LokList<ListServiceFragment>
        document={ListServicesDocument}
        field="services"
        placeholder="Search services…"
        renderItem={(service) => <MikroRow href={`/team/services/${service.id}`} icon={Server} title={service.name} detail={service.identifier} />}
        what="services"
        empty={{ title: 'No services', description: 'No service registered with lok yet.' }}
      />
    </AdminScreen>
  );
}
