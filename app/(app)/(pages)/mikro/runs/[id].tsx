import { DetailPage } from '@/components/mikro/Detail';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { DIRECTION_ORDER, Section, ValueRow } from '@/components/mikro/protocols/parts';
import { ProtocolText } from '@/components/mikro/protocols/ProtocolText';
import { Text } from '@/components/ui/text';
import { EventCategory, GetProtocolRunDocument, type GetProtocolRunQuery } from '@/lib/mikro/api/graphql';
import { dayLabel, mikroRoute } from '@/lib/mikro/format';
import { DIRECTION_LABEL, hasSteps, valueText } from '@/lib/mikro/protocols';
import { showDetail } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronRight, ClipboardList } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Run = NonNullable<GetProtocolRunQuery['event']>;

const EVENT_WORD: Record<EventCategory, string> = {
  [EventCategory.Procedure]: 'Run',
  [EventCategory.Measurement]: 'Measurement',
  [EventCategory.Occurrence]: 'Occurrence',
};

function RunContext({ run }: { run: Run }) {
  usePageContext({
    kind: EVENT_WORD[run.category],
    title: run.protocol?.name ?? run.name,
    actions: run.protocol
      ? [{ key: 'protocol', label: run.protocol.name, description: 'The protocol it followed', icon: ClipboardList, route: mikroRoute.protocol(run.protocol.id) }]
      : [],
  });
  return null;
}

/**
 * A run of a protocol, as orkestrator's procedure page: the steps of the
 * version it followed with every @role badge replaced by what filled it (tap
 * to open it) and every #value by what was noted, then who took part, by role.
 */
export default function RunScreen() {
  const colors = useThemeColors();
  return (
    <DetailPage
      document={GetProtocolRunDocument}
      pick={(data: GetProtocolRunQuery) => data.event}
      title={(run) => run.protocol?.name ?? run.name ?? 'Run'}
      what="run"
    >
      {(run) => {
        // The steps of the version it followed; that version's, if it had none, are the protocol's now.
        const spec = run.protocolVersion && hasSteps(run.protocolVersion.document) ? run.protocolVersion : (run.protocol?.version ?? run.protocolVersion);
        const parameters = spec?.parameters ?? [];
        const parameterByKey = new Map(parameters.map((parameter) => [parameter.key, parameter]));
        const values = (run.parameters ?? {}) as Record<string, unknown>;
        const byRole = new Map<string, Run['participants']>();
        for (const participant of run.participants) byRole.set(participant.role, [...(byRole.get(participant.role) ?? []), participant]);
        const roles = [...(spec?.roles ?? [])].sort((p, q) => DIRECTION_ORDER.indexOf(p.direction) - DIRECTION_ORDER.indexOf(q.direction));
        const unlisted = [...byRole.keys()].filter((key) => !roles.some((role) => role.key === key));
        return (
          <View className="pb-10">
            <RunContext run={run} />
            <View className="gap-1 px-4 pb-3 pt-3">
              <Text className="text-xs font-semibold uppercase tracking-wide text-primary">{EVENT_WORD[run.category]}</Text>
              <Text selectable className="text-[24px] font-bold leading-8 tracking-tight text-foreground">
                {run.protocol?.name ?? run.name}
              </Text>
              <Text className="text-[13px] text-muted-foreground">
                {[dayLabel(run.start ?? run.createdAt), run.creator?.preferredUsername, run.protocolVersion ? `version ${run.protocolVersion.number}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {run.note ? <Text className="pt-1 text-sm text-foreground">{run.note}</Text> : null}
            </View>
            {spec && hasSteps(spec.document) ? (
              <View className="px-4">
                <ProtocolText
                  document={spec.document}
                  role={(key) => {
                    const filled = byRole.get(key) ?? [];
                    return {
                      label: filled.length ? filled.map((participant) => participant.entity.name).join(', ') : key,
                      done: filled.length > 0,
                      onPress: filled.length === 1 ? () => showDetail(mikroRoute.entity(filled[0].entity.id)) : undefined,
                    };
                  }}
                  parameter={(key) => {
                    const text = valueText(parameterByKey.get(key), values[key]);
                    return { label: text || key, done: !!text };
                  }}
                />
              </View>
            ) : null}
            <Section title="Took part">
              {[...roles.map((role) => role.key), ...unlisted].flatMap((key) =>
                (byRole.get(key) ?? []).map((participant) => (
                  <Pressable
                    key={participant.id}
                    onPress={() => showDetail(mikroRoute.entity(participant.entity.id))}
                    className="flex-row items-center gap-3 px-4 py-2.5 active:bg-muted"
                  >
                    <KindTile kind={participant.entity.kind} size={30} />
                    <View className="min-w-0 flex-1">
                      <Text numberOfLines={1} className="text-[15px] font-medium text-foreground">
                        {participant.entity.name}
                      </Text>
                      <Text numberOfLines={1} className="text-xs text-muted-foreground">
                        {[`@${participant.role}`, participant.direction ? DIRECTION_LABEL[participant.direction].toLowerCase() : null, participant.entity.kind.label]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={colors.mutedForeground} />
                  </Pressable>
                )),
              )}
            </Section>
            {Object.keys(values).length ? (
              <Section title="Noted">
                {Object.entries(values).map(([key, value]) => (
                  <ValueRow key={key} name={key} label={parameterByKey.get(key)?.label} value={valueText(parameterByKey.get(key), value)} />
                ))}
              </Section>
            ) : null}
          </View>
        );
      }}
    </DetailPage>
  );
}
