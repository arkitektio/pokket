import { Text } from '@/components/ui/text';
import type { InView } from '@/lib/mikro/recording/inView';
import { askedAt, codeText, recordingCode, viewText, type CodeLine, type Token, type TokenKind } from '@/lib/mikro/recording/codeLines';
import type { RecordedLike } from '@/lib/mikro/recording/recordingAt';
import { useRecordingAt } from '@/lib/mikro/recording/useRecording';
import { MONO, useSchematicPalette } from '@/lib/mikro/schematics/palette';
import { wavelengthToColor } from '@/lib/mikro/schematics/lightpath/lightPathModel';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as Clipboard from 'expo-clipboard';
import { Braces, X } from 'lucide-react-native';
import * as React from 'react';
import { FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** A recording as code (orkestrator's `RecordingCode`), in a sheet of its own. */

const PAINT: Record<TokenKind, string> = {
  word: 'text-spectrum-violet',
  part: 'text-spectrum-blue',
  name: 'text-foreground/80',
  number: 'text-spectrum-orange',
  text: 'text-spectrum-green',
  axis: 'text-spectrum-cyan',
  note: 'italic text-muted-foreground',
  plain: 'text-muted-foreground',
};

function Painted({ token }: { token: Token }) {
  const palette = useSchematicPalette();
  return (
    <>
      {token.nm !== undefined ? <Text style={{ color: palette.resolve(wavelengthToColor(token.nm)) }}>● </Text> : null}
      <Text className={PAINT[token.kind]} style={{ fontFamily: MONO, fontSize: 12 }}>
        {token.text}
      </Text>
    </>
  );
}

/** What has no part in what is looked at stands back; what a value came to there follows its line. */
const Line = ({ line: { indent, tokens, live, now, made } }: { line: CodeLine }) => (
  <View
    style={{ paddingLeft: 12 + indent * 16 }}
    className={`flex-row items-center border-l-2 py-0.5 pr-4 ${live ? '' : 'opacity-35'} ${made ? 'border-primary bg-primary/10' : 'border-transparent'}`}
  >
    <Text style={{ fontFamily: MONO, fontSize: 12, lineHeight: 18 }}>
      {tokens.map((token, index) => (
        <Painted key={index} token={token} />
      ))}
    </Text>
    {now !== null ? (
      <Text className="ml-3 rounded bg-foreground/10 px-1.5 text-foreground" style={{ fontFamily: MONO, fontSize: 11 }}>
        {now}
      </Text>
    ) : null}
  </View>
);

function Plan({ dataset, view, onClose }: { dataset: RecordedLike; view: InView; onClose: () => void }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = React.useState(false);
  const positions = React.useMemo(() => askedAt(view), [view]);
  const answers = useRecordingAt(dataset, positions);
  const lines = React.useMemo(() => recordingCode(dataset, view, answers.flat()), [dataset, view, answers]);
  return (
    <View style={{ paddingBottom: insets.bottom + 12, height: '80%' }} className="rounded-t-2xl border-t border-border bg-card">
      <View className="flex-row items-center gap-4 px-4 pb-2 pt-3">
        <View className="flex-1">
          <Text className="text-base font-semibold text-card-foreground">Recording</Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {viewText(view) || 'All of it'}
          </Text>
        </View>
        <Pressable onPress={() => void Clipboard.setStringAsync(codeText(lines)).then(() => setCopied(true))} hitSlop={8} accessibilityRole="button" className="active:opacity-60">
          <Text className="text-xs font-medium text-primary">{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="active:opacity-60">
          <X size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <ScrollView horizontal className="flex-1" contentContainerStyle={{ minWidth: '100%' }}>
        <FlatList data={lines} keyExtractor={(line) => line.key} renderItem={({ item }) => <Line line={item} />} initialNumToRender={40} />
      </ScrollView>
    </View>
  );
}

const ALL: InView = {};

/** Opens the recording as code: of what is in view, or of the whole dataset. */
export function CodeButton({ dataset, view = ALL }: { dataset: RecordedLike; view?: InView }) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        className="flex-row items-center gap-1.5 self-start rounded-full border border-border bg-card px-3 py-1.5 active:opacity-70"
      >
        <Braces size={13} color={colors.foreground} />
        <Text className="text-xs font-medium text-foreground">Show as code</Text>
      </Pressable>
      <Modal transparent visible={open} animationType="slide" onRequestClose={close}>
        <Pressable className="flex-1" onPress={close} accessibilityLabel="Close the recording" />
        {open ? <Plan dataset={dataset} view={view} onClose={close} /> : null}
      </Modal>
    </>
  );
}
