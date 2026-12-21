import { DockSpacer } from '@/components/navigation/DockSpacer';
import { ParameterSheet, RoleSheet } from '@/components/mikro/protocols/FillSheets';
import { RoleRow, Section, ValueRow } from '@/components/mikro/protocols/parts';
import { ProtocolText } from '@/components/mikro/protocols/ProtocolText';
import { MikroMissing, MikroScreen } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import { type ProtocolParameterFragment, type ProtocolRoleFragment, useGetProtocolQuery, useRecordProtocolRunMutation } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import {
  askedOf,
  type Filled,
  hasSteps,
  isNoted,
  missingOf,
  type Noted,
  parameterProblem,
  parametersOf,
  participantsOf,
  pickLabel,
  roleDone,
  valueText,
} from '@/lib/mikro/protocols';
import { usePageTitle } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { Play } from 'lucide-react-native';
import * as React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { toast } from 'sonner-native';

type Protocol = NonNullable<ReturnType<typeof useGetProtocolQuery>['data']>['protocol'];

/** What fills a role, in words: "Mouse 12, Mouse 13". */
const filledText = (picks: Filled[string] | undefined) => (picks ?? []).map((pick) => (pick.type === 'new' ? `new ${pickLabel(pick)}` : pickLabel(pick))).join(', ');

function Perform({ protocol }: { protocol: NonNullable<Protocol> }) {
  const colors = useThemeColors();
  const spec = protocol.version;
  const document = spec?.document ?? protocol.document;
  const roles = React.useMemo(() => spec?.roles ?? protocol.roles, [spec, protocol.roles]);
  const parameters = React.useMemo(() => spec?.parameters ?? protocol.parameters, [spec, protocol.parameters]);
  const asked = React.useMemo(() => askedOf({ document, roles, parameters }), [document, roles, parameters]);
  const byKey = React.useMemo(() => new Map(roles.map((role) => [role.key, role])), [roles]);
  const parameterByKey = React.useMemo(() => new Map(parameters.map((parameter) => [parameter.key, parameter])), [parameters]);

  const [filled, setFilled] = React.useState<Filled>({});
  const [noted, setNoted] = React.useState<Noted>({});
  const [note, setNote] = React.useState('');
  const [roleOpen, setRoleOpen] = React.useState<ProtocolRoleFragment | null>(null);
  const [parameterOpen, setParameterOpen] = React.useState<ProtocolParameterFragment | null>(null);
  const [record, { loading }] = useRecordProtocolRunMutation();

  const needed = [...asked.roles, ...asked.extra];
  const missing = missingOf(needed, filled);
  const wrong = parameters.filter((parameter) => parameterProblem(parameter, noted[parameter.key]));
  const ready = missing.length === 0 && wrong.length === 0;

  const perform = React.useCallback(() => {
    if (!ready || loading) return;
    const now = new Date().toISOString();
    record({
      variables: {
        input: {
          protocol: protocol.id,
          start: now,
          end: now,
          note: note.trim() || undefined,
          parameters: parametersOf(parameters, noted),
          participants: participantsOf(filled),
        },
      },
    }).then(
      ({ data }) => {
        toast.success(`${protocol.name} recorded`);
        const id = data?.recordEvent?.id;
        if (id) router.replace(mikroRoute.run(id) as never);
        else router.back();
      },
      (error: Error) => toast.error(error.message),
    );
  }, [ready, loading, record, protocol.id, protocol.name, note, parameters, noted, filled]);

  useDockAction({ label: 'Perform', icon: Play, busy: loading, disabled: !ready, run: perform });

  const roleBadge = (key: string) => {
    const role = byKey.get(key);
    if (!role) return { label: key, warn: true };
    const picks = filled[key];
    const done = !!picks?.length && roleDone(role, picks);
    return { label: done ? filledText(picks) : key, done, onPress: () => setRoleOpen(role) };
  };
  const parameterBadge = (key: string) => {
    const parameter = parameterByKey.get(key);
    if (!parameter) return { label: key, warn: true };
    const value = noted[key];
    const done = isNoted(value) && !parameterProblem(parameter, value);
    return { label: done ? valueText(parameter, parameterValueOf(parameter, value)) : key, done, warn: !!parameterProblem(parameter, value), onPress: () => setParameterOpen(parameter) };
  };

  return (
    <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96}>
      <ScrollView className="flex-1 bg-background" keyboardShouldPersistTaps="handled">
        <View className="gap-1 px-4 pb-3 pt-3">
          <Text className="text-xs font-semibold uppercase tracking-wide text-primary">Perform</Text>
          <Text className="text-[24px] font-bold leading-8 tracking-tight text-foreground">{protocol.name}</Text>
          <Text className="text-[13px] text-muted-foreground">
            {asked.named ? 'Tap each badge in the steps to say what it was.' : 'Say what took part, and what you noted.'}
          </Text>
        </View>
        {hasSteps(document) ? (
          <View className="px-4">
            <ProtocolText document={document} role={roleBadge} parameter={parameterBadge} />
          </View>
        ) : null}

        <Section title={asked.named ? 'Takes part' : 'What took part'}>
          {needed.map((role) => {
            const picks = filled[role.key];
            return (
              <RoleRow
                key={role.key}
                role={role}
                value={filledText(picks)}
                done={!!picks?.length && roleDone(role, picks)}
                warn={!!picks?.length && !roleDone(role, picks)}
                onPress={() => setRoleOpen(role)}
              />
            );
          })}
          {asked.extra.length ? (
            <Text className="px-4 pt-1 text-xs text-muted-foreground">The steps leave {asked.extra.map((role) => `@${role.key}`).join(', ')} out, but a run needs it.</Text>
          ) : null}
        </Section>

        {asked.parameters.length ? (
          <Section title="Noted">
            {asked.parameters.map((parameter) => (
              <ValueRow
                key={parameter.key}
                name={parameter.key}
                label={parameter.label}
                value={valueText(parameter, parameterValueOf(parameter, noted[parameter.key]))}
                warn={!!parameterProblem(parameter, noted[parameter.key])}
                onPress={() => setParameterOpen(parameter)}
              />
            ))}
          </Section>
        ) : null}

        <Section title="Note">
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            placeholder="Anything that went differently"
            placeholderTextColor={colors.mutedForeground}
            style={{ color: colors.foreground, textAlignVertical: 'top' }}
            className="mx-4 min-h-[72px] rounded-xl border border-border bg-card px-3 py-2.5 text-base"
          />
        </Section>

        {missing.length ? (
          <View className="mx-4 mt-5 gap-1 rounded-xl bg-muted/60 px-3 py-2.5">
            <Text className="text-xs font-semibold text-muted-foreground">Still to say</Text>
            {missing.map((line) => (
              <Text key={line} className="text-xs text-muted-foreground">
                {line}
              </Text>
            ))}
          </View>
        ) : null}
        <DockSpacer extra={16} />
      </ScrollView>

      <RoleSheet
        role={roleOpen}
        visible={!!roleOpen}
        picks={roleOpen ? (filled[roleOpen.key] ?? []) : []}
        onChange={(picks) => roleOpen && setFilled((was) => ({ ...was, [roleOpen.key]: picks }))}
        onClose={() => setRoleOpen(null)}
      />
      <ParameterSheet
        parameter={parameterOpen}
        visible={!!parameterOpen}
        value={parameterOpen ? noted[parameterOpen.key] : undefined}
        onChange={(value) => parameterOpen && setNoted((was) => ({ ...was, [parameterOpen.key]: value }))}
        onClose={() => setParameterOpen(null)}
      />
    </KeyboardAvoidingView>
  );
}

/** A value as typed, shown as the server will take it (a number as a number). */
const parameterValueOf = (parameter: ProtocolParameterFragment, raw: unknown) => {
  const out = parametersOf([parameter], { [parameter.key]: raw });
  return out[parameter.key];
};

/**
 * Perform a protocol: its steps with every @role and #value a badge to tap,
 * each filled from what fits (the entities its kinds admit, or a new one for
 * what it makes) or noted as its type asks; then Perform in the dock records
 * the run, pinned to the version followed, and opens it.
 */
export default function PerformScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useGetProtocolQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  usePageTitle(data?.protocol ? `Perform ${data.protocol.name}` : 'Perform');
  return (
    <MikroScreen>
      {data?.protocol ? <Perform protocol={data.protocol} /> : <MikroMissing loading={loading} error={error} what="protocol" />}
    </MikroScreen>
  );
}
