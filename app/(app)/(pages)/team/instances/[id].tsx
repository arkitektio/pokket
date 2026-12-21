import { AdminScreen, Pill } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section, SectionTitle } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetServiceInstanceDocument, type GetServiceInstanceQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import { Plug, User } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

/** One deployed service: its release, where it is reached, who may and may not use it, and the clients mapped to it. */
export default function InstanceScreen() {
  return (
    <DetailPage
      document={GetServiceInstanceDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: GetServiceInstanceQuery) => data.serviceInstance}
      title={(instance) => instance.release.service.name}
      what="instance"
    >
      {(instance) => (
        <>
          <Heading title={instance.release.service.name} detail={`${instance.release.service.identifier} ${instance.release.version}`} />
          {instance.aliases.length ? (
            <>
              <SectionTitle title="Reached at" />
              <FactsCard>
                {instance.aliases.map((alias, index) => (
                  <Fact key={index} label={alias.kind} value={`${alias.ssl ? 'https' : 'http'}://${alias.host}${alias.port ? `:${alias.port}` : ''}`} />
                ))}
              </FactsCard>
            </>
          ) : null}
          {instance.allowedGroups.length || instance.deniedGroups.length ? (
            <View className="flex-row flex-wrap gap-1.5 px-4 pb-2">
              {instance.allowedGroups.map((group) => (
                <Pill key={`a${group.id}`} tone="good" label={`${group.name} may`} />
              ))}
              {instance.deniedGroups.map((group) => (
                <Pill key={`d${group.id}`} tone="bad" label={`${group.name} may not`} />
              ))}
            </View>
          ) : null}
          <Section title="Allowed" items={instance.allowedUsers} render={(user) => <MikroRow key={user.id} href={`/team/members/${user.id}`} icon={User} title={user.username} />} />
          <Section title="Denied" items={instance.deniedUsers} render={(user) => <MikroRow key={user.id} href={`/team/members/${user.id}`} icon={User} title={user.username} />} />
          <Section
            title="Clients mapped to it"
            items={instance.mappings}
            render={(mapping) => <MikroRow key={mapping.id} href={`/team/clients/${mapping.client.id}`} icon={Plug} title={mapping.client.name} detail={mapping.key} />}
          />
        </>
      )}
    </DetailPage>
  );
}
