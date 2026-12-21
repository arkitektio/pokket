import { AdminScreen, LokList } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { ListServiceInstancesDocument, type ListServiceInstanceFragment } from '@/lib/lok/api/graphql';
import { Boxes } from 'lucide-react-native';
import * as React from 'react';

/** The services running for this organization: each a release of a service, at some address. */
export default function InstancesScreen() {
  return (
    <AdminScreen>
      <LokList<ListServiceInstanceFragment>
        document={ListServiceInstancesDocument}
        field="serviceInstances"
        placeholder="Search instances…"
        renderItem={(instance) => (
          <MikroRow
            href={`/team/instances/${instance.id}`}
            icon={Boxes}
            title={instance.release?.service.name ?? `Instance ${instance.id}`}
            detail={instance.release ? `${instance.release.service.identifier} ${instance.release.version}` : undefined}
          />
        )}
        what="instances"
        empty={{ title: 'No instances', description: 'No service is deployed yet.' }}
      />
    </AdminScreen>
  );
}
