import { AdminScreen } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { DetailClientDocument, type DetailClientQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import { Boxes } from 'lucide-react-native';
import * as React from 'react';

/** One client: the release it runs, whose it is, and the service instances it is mapped to. */
export default function ClientScreen() {
  return (
    <DetailPage
      document={DetailClientDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: DetailClientQuery) => data.client}
      title={(client) => client.name}
      what="client"
    >
      {(client) => (
        <>
          <Heading title={client.name} detail={client.release ? `${client.release.app.identifier} ${client.release.version}` : null} />
          <FactsCard>
            <Fact label="Kind" value={client.kind} />
            <Fact label="Of" value={client.user?.username} />
            <Fact label="Client ID" value={client.clientId} />
          </FactsCard>
          <Section
            title="Services it uses"
            items={client.mappings}
            render={(mapping) => (
              <MikroRow
                key={mapping.id}
                href={`/team/instances/${mapping.instance.id}`}
                icon={Boxes}
                title={mapping.key}
                detail={mapping.instance.release ? `${mapping.instance.release.service.name} ${mapping.instance.release.version}` : undefined}
              />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
