import { AdminScreen } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { DetailAppDocument, type DetailAppQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import { Tag } from 'lucide-react-native';
import * as React from 'react';

/** One app and its releases. */
export default function AppScreen() {
  return (
    <DetailPage
      document={DetailAppDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: DetailAppQuery) => data.app}
      title={(app) => app.identifier}
      what="app"
    >
      {(app) => (
        <>
          <Heading title={app.identifier} detail={`${app.releases.length} ${app.releases.length === 1 ? 'release' : 'releases'}`} />
          <Section title="Releases" items={app.releases} render={(release) => <MikroRow key={release.id} href={`/team/releases/${release.id}`} icon={Tag} title={release.version} />} />
        </>
      )}
    </DetailPage>
  );
}
