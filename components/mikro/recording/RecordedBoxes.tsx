import { RecordedDrawings } from '@/components/mikro/recording/RecordedDrawings';
import { Fold, Heading, Row } from '@/components/mikro/recording/Rows';
import { TimingDiagram } from '@/components/mikro/recording/Timing';
import { Text } from '@/components/ui/text';
import { ofChannel } from '@/lib/mikro/recording/oneChannel';
import { momentText } from '@/lib/mikro/recording/moment';
import type { Relation } from '@/lib/mikro/recording/reading';
import { recordedParts } from '@/lib/mikro/recording/recorded';
import { groupRecorded, shownAt, type Read, type RecordedGroup, type RecordedPosition } from '@/lib/mikro/recording/recordedGroups';
import {
  answerText,
  calculatedRows,
  combinedText,
  guessText,
  knownByText,
  ranText,
  roleText,
  saysMore,
  secondsText,
  settingName,
  untilReadText,
  type Answer,
  type PartReading,
  type RecordedLike,
  type RoutineReading,
  type SettingReading,
  type Statement,
} from '@/lib/mikro/recording/recordingAt';
import { useRecordingAt } from '@/lib/mikro/recording/useRecording';
import * as React from 'react';
import { View } from 'react-native';

/**
 * What a dataset's recording says at these positions, of one channel
 * (orkestrator's `RecordedBoxes`): what recorded it, drawn as it was set there.
 * A tap on a part says how it was set; the timing and all of it as text are
 * folded away.
 */

/** Nothing is said of what was held while the read ran, or nobody knows. */
const RELATION: Record<Relation, string | null> = {
  AROUND: null,
  TOGETHER: null,
  UNKNOWN: null,
  PARALLEL: 'alongside',
  BEFORE: 'before',
  AFTER: 'after',
};

const knownNote = (answer: Answer) => (answer.knownBy ? knownByText(answer.knownBy) : null);

/** How long something was held or ran, marked where that is a guess. */
const lastedText = (duration: Answer): string =>
  [`for ${answerText({ name: 'duration', answer: duration })}`, guessText(duration) && knownByText(duration.knownBy!)].filter(Boolean).join(', ');

const joined = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(' · ') || null;

const Setting = ({ setting }: { setting: SettingReading }) => (
  <Row label={settingName(setting.name)} value={answerText(setting)} note={knownNote(setting.answer)} why={setting.answer.reason} />
);

/** What the machine says came of a part's settings, which nobody set. */
const CameTo = ({ one }: { one: Statement }) => (
  <Row label={one.of ? `${one.name}, ${one.of}` : one.name} value={answerText(one)} note={joined(knownNote(one.answer), 'stated')} why={one.answer.reason} />
);

const Part = ({ part: { name, relation, role, duration, untilRead, settings, stated } }: { part: PartReading }) => (
  <View className="gap-0.5">
    <Heading about={joined(untilRead ? untilReadText(untilRead) : RELATION[relation], duration && lastedText(duration), role && roleText(role))}>{name}</Heading>
    {settings.map((setting) => (
      <Setting key={setting.name} setting={setting} />
    ))}
    {stated.map((one) => (
      <CameTo key={`${one.kind}|${one.name}|${one.of}`} one={one} />
    ))}
  </View>
);

/** What was gone about, in its own words: how the parts were set is said with the parts. */
const Routine = ({ routine }: { routine: RoutineReading }) => {
  const { name, parts, description, duration, found } = routine;
  return (
    <View className="gap-0.5">
      <Heading about={joined(ranText(routine), duration && lastedText(duration))}>{name}</Heading>
      {found.flatMap((one) =>
        one.settings.map((setting) => (
          <Setting key={`${one.part}|${setting.name}`} setting={{ ...setting, name: `found ${settingName(setting.name)}, ${one.part}` }} />
        )),
      )}
      {parts.length > 0 ? <Row label="with" value={parts.join(', ')} /> : null}
      {description ? <Text className="text-xs text-muted-foreground">{description}</Text> : null}
    </View>
  );
};

const Reads = ({ read: { recordedBy, start, after, duration, repeats, combined, calculated, needs, untimed } }: { read: Read }) => (
  <View className="gap-0.5">
    <Heading>Recorded</Heading>
    {recordedBy !== null ? <Row label="by" value={recordedBy} /> : null}
    {start ? <Row label="at" value={momentText(start)} /> : after !== null ? <Row label="after" value={secondsText(after)} /> : null}
    {duration ? <Row label="for" value={answerText({ name: 'duration', answer: duration })} note={knownNote(duration)} why={duration.reason} /> : null}
    {untimed ? <Row label="how long" value="not in the file" /> : null}
    {repeats > 1 ? <Row label="repeated" value={`${repeats} times`} /> : null}
    {combined.length > 0 ? <Row label="reads" value={combinedText(combined)} /> : null}
    {needs.length > 0 ? <Row label="only some of" value={needs.join(', ')} /> : null}
    {calculated.map((one, place) => (
      <View key={place} className="gap-0.5">
        <Heading>Calculated from what was read</Heading>
        {calculatedRows(one).map(([label, value]) => (
          <Row key={label} label={label} value={value} />
        ))}
      </View>
    ))}
  </View>
);

/** Whether there is nothing to say of a part but that it was there. */
const isBare = ({ settings, stated, duration, untilRead, relation, role }: PartReading) =>
  !settings.length && !stated.length && !duration && !untilRead && !RELATION[relation] && !role;

/** All that is said in a box, in words. */
function AsText({ group }: { group: RecordedGroup<null> }) {
  const told = group.parts.filter((part) => !isBare(part));
  const said = new Set(told.map(({ name }) => name));
  const bare = [...new Set(group.parts.filter(isBare).map(({ name }) => name))].filter((name) => !said.has(name));
  return (
    <View className="gap-2">
      {group.reads.map((read, place) => (
        <Reads key={place} read={read} />
      ))}
      {told.map((part, place) => (
        <Part key={place} part={part} />
      ))}
      {bare.length > 0 ? <Row label="also in use" value={bare.join(', ')} /> : null}
      {group.routines.map((routine) => (
        <Routine key={routine.block} routine={routine} />
      ))}
      {group.stated.length > 0 ? (
        <View className="gap-0.5">
          <Heading>Stated by the machine</Heading>
          {group.stated.map((one, place) => (
            <Setting key={place} setting={{ ...one, name: [one.name, one.about, RELATION[one.relation]].filter(Boolean).join(', ') }} />
          ))}
        </View>
      ) : null}
      {group.unused.length > 0 ? <Row label="not used" value={group.unused.join(', ')} /> : null}
    </View>
  );
}

const hasText = ({ reads, parts, routines, stated, unused }: RecordedGroup<null>) => [reads, parts, routines, stated, unused].some((said) => said.length > 0);

/** `channel`: the only one told about, of several; its name stands above already. */
export function RecordedBoxes({ dataset, positions, channel = null }: { dataset: RecordedLike; positions: readonly RecordedPosition<null>[]; channel?: number | null }) {
  const [timed, setTimed] = React.useState(false);
  const [worded, setWorded] = React.useState<boolean | null>(null);
  const told = React.useMemo(() => ofChannel(positions, channel), [positions, channel]);
  const at = React.useMemo(() => told.map((position) => position.at), [told]);
  const answers = useRecordingAt(dataset, at);
  const names = React.useMemo(() => new Map(recordedParts(dataset.recordedWith).map(({ id, name }) => [id, name])), [dataset]);
  const groups = React.useMemo(() => {
    const all = groupRecorded(
      told,
      told.map((position, index) => shownAt(dataset, position.at, answers[index] ?? [])),
    );
    // A picture first; what several of them share has none of its own.
    return all.sort((a, b) => Number(b.drawings.length > 0) - Number(a.drawings.length > 0));
  }, [told, answers, dataset]);
  // Without a picture the words are all there is.
  const isWorded = worded ?? !groups.some(({ drawings }) => drawings.length > 0);
  return (
    <View className="gap-3">
      {groups.map((group, index) => (
        <View key={index} className="gap-2 rounded-xl border border-border bg-background/60 p-3">
          {channel === null && group.channels.length > 0 ? (
            <View className="flex-row flex-wrap gap-1">
              {group.channels.map((one) => (
                <View key={one.index} className="rounded-full bg-primary/15 px-2.5 py-0.5">
                  <Text className="text-xs font-semibold text-foreground">{one.label ?? `channel ${one.index}`}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {group.drawings.length > 0 ? <RecordedDrawings drawings={group.drawings} /> : null}
          {group.timing ? (
            <Fold title="Timing" open={timed} onOpenChange={setTimed}>
              <TimingDiagram timing={group.timing} names={names} />
            </Fold>
          ) : null}
          {hasText(group) ? (
            <Fold title="As text" open={isWorded} onOpenChange={setWorded}>
              <AsText group={group} />
            </Fold>
          ) : null}
        </View>
      ))}
      {saysMore(dataset) ? (
        <Text className="text-xs text-muted-foreground">There is something in this recording that this version cannot show. Update to see all of it.</Text>
      ) : null}
    </View>
  );
}
