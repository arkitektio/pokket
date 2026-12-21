import { DetailPage } from '@/components/mikro/Detail';
import { MikroRow } from '@/components/mikro/MikroRow';
import { DIRECTION_ORDER, RoleRow, Section, ValueRow } from '@/components/mikro/protocols/parts';
import { ProtocolText } from '@/components/mikro/protocols/ProtocolText';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import { EventCategory, GetProtocolDocument, Ordering, type GetProtocolQuery, useGetProtocolRunsQuery } from '@/lib/mikro/api/graphql';
import { dayLabel, mikroRoute } from '@/lib/mikro/format';
import { hasSteps, roleSentence } from '@/lib/mikro/protocols';
import { showPage } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { ClipboardCheck, Play } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';
import { toast } from 'sonner-native';

type Protocol = NonNullable<GetProtocolQuery['protocol']>;

/** Perform, in the dock and in search. */
function ProtocolContext({ protocol }: { protocol: Protocol }) {
  const perform = React.useCallback(() => showPage(mikroRoute.perform(protocol.id)), [protocol.id]);
  useDockAction({ label: 'Perform', icon: Play, run: perform });
  usePageContext({
    kind: 'Protocol',
    title: protocol.name,
    actions: [{ key: 'perform', label: 'Perform', description: 'Fill its roles with what is at hand, and record it', icon: Play, run: perform }],
  });
  return null;
}

/** The last runs of it, newest first. */
function Runs({ protocol }: { protocol: Protocol }) {
  const { data } = useGetProtocolRunsQuery({
    variables: { filters: { protocol: protocol.id, category: [EventCategory.Procedure] }, ordering: [{ start: Ordering.Desc }], pagination: { limit: 20 } },
    fetchPolicy: 'cache-and-network',
  });
  const runs = data?.events ?? [];
  return (
    <Section title={`Runs${runs.length ? ` · ${runs.length}${runs.length === 20 ? '+' : ''}` : ''}`}>
      {runs.length ? (
        runs.map((run) => (
          <MikroRow
            key={run.id}
            href={mikroRoute.run(run.id)}
            icon={ClipboardCheck}
            title={run.participants.map((participant) => participant.entity.name).slice(0, 3).join(', ') || run.name || protocol.name}
            detail={[dayLabel(run.start ?? run.createdAt), run.creator?.preferredUsername, run.protocolVersion ? `v${run.protocolVersion.number}` : null]
              .filter(Boolean)
              .join(' · ')}
          />
        ))
      ) : (
        <Text className="px-4 text-sm text-muted-foreground">Not performed yet.</Text>
      )}
    </Section>
  );
}

/**
 * A protocol, as orkestrator's page: its steps, with the @roles a run fills
 * and the #values it notes as badges (tap one to hear what it takes), what
 * takes part, and its runs. Perform is in the dock.
 */
export default function ProtocolScreen() {
  return (
    <DetailPage document={GetProtocolDocument} pick={(data: GetProtocolQuery) => data.protocol} title={(protocol) => protocol.name} what="protocol">
      {(protocol) => {
        const spec = protocol.version;
        const document = spec?.document ?? protocol.document;
        const roles = (spec?.roles ?? protocol.roles).filter((role) => !role.implicit);
        const parameters = spec?.parameters ?? protocol.parameters;
        const byKey = new Map(roles.map((role) => [role.key, role]));
        const parameterByKey = new Map(parameters.map((parameter) => [parameter.key, parameter]));
        return (
          <View className="pb-10">
            <ProtocolContext protocol={protocol} />
            <View className="gap-1 px-4 pb-3 pt-3">
              <Text selectable className="text-[26px] font-bold leading-8 tracking-tight text-foreground">
                {protocol.name}
              </Text>
              <Text className="text-[13px] text-muted-foreground">
                {[spec ? `Version ${spec.number}` : null, protocol.creator?.preferredUsername, protocol.durationMinutes ? `${protocol.durationMinutes} min` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {protocol.description ? <Text className="pt-1 text-sm text-muted-foreground">{protocol.description}</Text> : null}
            </View>
            <View className="px-4">
              {hasSteps(document) ? (
                <ProtocolText
                  document={document}
                  role={(key) => {
                    const role = byKey.get(key);
                    return { label: key, onPress: () => toast(role ? `@${key}: ${roleSentence(role)}` : `@${key}`) };
                  }}
                  parameter={(key) => {
                    const parameter = parameterByKey.get(key);
                    return {
                      label: key,
                      onPress: () => toast([`#${key}`, parameter?.label, parameter?.unit ? `in ${parameter.unit}` : null].filter(Boolean).join(' · ')),
                    };
                  }}
                />
              ) : (
                <Text className="text-sm text-muted-foreground">No steps written yet. What takes part is below.</Text>
              )}
            </View>
            {roles.length ? (
              <Section title="Takes part">
                {DIRECTION_ORDER.flatMap((direction) =>
                  roles.filter((role) => role.direction === direction).map((role) => <RoleRow key={role.key} role={role} />),
                )}
              </Section>
            ) : null}
            {parameters.length ? (
              <Section title="Noted each time">
                {parameters.map((parameter) => (
                  <ValueRow key={parameter.key} name={parameter.key} label={parameter.label} value={parameter.unit ?? undefined} />
                ))}
              </Section>
            ) : null}
            <Runs protocol={protocol} />
          </View>
        );
      }}
    </DetailPage>
  );
}
