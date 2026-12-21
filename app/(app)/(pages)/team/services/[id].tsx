import { AdminScreen } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Heading, Section } from '@/components/mikro/Facts';
import { Line } from '@/components/elektro/Line';
import { GetServiceDocument, type GetServiceQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import * as React from 'react';

/** One kind of service and the releases of it lok has seen. */
export default function ServiceScreen() {
  return (
    <DetailPage
      document={GetServiceDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: GetServiceQuery) => data.service}
      title={(service) => service.name}
      what="service"
    >
      {(service) => (
        <>
          <Heading title={service.name} detail={service.identifier} />
          <Section title="Releases" items={service.releases} render={(release) => <Line key={release.id} title={release.version} detail={service.identifier} />} />
        </>
      )}
    </DetailPage>
  );
}
