import { DockSpacer } from '@/components/navigation/DockSpacer';
import { LokScreen, Pill, relative } from '@/components/lok/parts';
import { Fact, FactsCard, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { MikroMissing } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import { MandatesDocument, useGetMandateQuery, useRevokeMandateMutation } from '@/lib/lok/api/graphql';
import { usePageTitle } from '@/lib/navigation';
import { useLocalSearchParams } from 'expo-router';
import { Plug, ShieldOff } from 'lucide-react-native';
import * as React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { toast } from 'sonner-native';

/**
 * One mandate, as orkestrator's page: which app may act, for whom, on what
 * (its subject and scopes), until when, and the clients it made. Revoke it
 * from the dock: every client it made stops working.
 */
function Mandate({ id }: { id: string }) {
  const { data, loading, error } = useGetMandateQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const mandate = data?.mandate;
  const [revoke] = useRevokeMandateMutation({ refetchQueries: [MandatesDocument] });
  const title = mandate ? mandate.label || mandate.agentIdentifier || mandate.subject.identifier : null;
  usePageTitle(title);

  useDockAction(
    mandate?.isLive
      ? {
          label: 'Revoke',
          destructive: true,
          icon: ShieldOff,
          run: () =>
            Alert.alert('Revoke this mandate?', `${title} can no longer act for ${mandate.grantor?.username ?? 'its grantor'}. Its ${mandate.clientCount} clients stop working.`, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Revoke',
                style: 'destructive',
                onPress: () =>
                  void revoke({ variables: { id } }).then(
                    () => toast.success('Revoked'),
                    (e: Error) => toast.error(e.message),
                  ),
              },
            ]),
        }
      : null,
  );

  if (!mandate) return <MikroMissing loading={loading} error={error} what="mandate" />;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <View className="gap-2 px-4 pb-3 pt-4">
        <View className="flex-row gap-1.5">{mandate.isLive ? <Pill tone="good" label="Standing" /> : <Pill tone="bad" label={mandate.revokedAt ? 'Revoked' : 'Expired'} />}</View>
        <Text selectable className="text-xl font-semibold text-foreground">
          {title}
        </Text>
        {mandate.keyPrefix ? <Text className="font-mono text-xs text-muted-foreground">{mandate.keyPrefix}…</Text> : null}
      </View>
      <FactsCard>
        <Fact label="Granted by" value={mandate.grantor?.username} />
        <Fact label="Acting app" value={mandate.agentIdentifier} />
        <Fact label="Acting user" value={mandate.agentUser?.username} />
        <Fact label="On device" value={mandate.agentDevice?.name ?? mandate.agentDevice?.deviceId} />
        <Fact label="For" value={[mandate.subject.identifier, mandate.subject.version].filter(Boolean).join(' ')} />
        <Fact label="Claimant" value={mandate.claimant} />
        <Fact label="Origin" value={mandate.origin} />
        <Fact label="Hub" value={mandate.hub?.name} />
        <Fact label="Made" value={relative(mandate.createdAt)} />
        <Fact label={mandate.revokedAt ? 'Revoked' : 'Expires'} value={relative(mandate.revokedAt ?? mandate.expiresAt)} />
        <Fact label="Clients" value={mandate.maxClients ? `${mandate.clientCount} of ${mandate.maxClients}` : String(mandate.clientCount)} />
      </FactsCard>
      {mandate.subject.scopes?.length ? (
        <View className="flex-row flex-wrap gap-1.5 px-4 pb-2">
          {mandate.subject.scopes.map((scope) => (
            <Pill key={scope} label={scope} />
          ))}
        </View>
      ) : null}
      <Section
        title="Clients it made"
        items={mandate.clients}
        render={(client) => <MikroRow key={client.id} href={`/team/clients/${client.id}`} icon={Plug} title={client.name} detail={client.node?.name ?? client.clientId} />}
      />
      <DockSpacer />
    </ScrollView>
  );
}

export default function MandateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LokScreen>
      <Mandate id={id} />
    </LokScreen>
  );
}
