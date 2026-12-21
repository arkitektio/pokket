import { AdminScreen } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { DetailReleaseDocument, type DetailReleaseQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import { Plug } from 'lucide-react-native';
import * as React from 'react';

/** One release of an app, and the clients installed from it. */
export default function ReleaseScreen() {
  return (
    <DetailPage
      document={DetailReleaseDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: DetailReleaseQuery) => data.release}
      title={(release) => `${release.app.identifier} ${release.version}`}
      what="release"
    >
      {(release) => (
        <>
          <Heading title={`${release.app.identifier} ${release.version}`} />
          <FactsCard>
            <Fact label="App" value={release.app.identifier} />
            <Fact label="Version" value={release.version} />
            <Fact label="Clients" value={String(release.clients.length)} />
          </FactsCard>
          <Section
            title="Clients"
            items={release.clients}
            render={(client) => (
              <MikroRow key={client.id} href={`/team/clients/${client.id}`} icon={Plug} title={client.name} detail={[client.kind, client.user?.username].filter(Boolean).join(' · ')} />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
