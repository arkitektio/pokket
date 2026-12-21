import { MikroRow } from '@/components/mikro/MikroRow';
import { describeEntity } from '@/components/mikro/rows';
import { CodeCamera } from '@/components/mikro/scan/CodeCamera';
import { NewWithCodeSheet, PickEntitySheet } from '@/components/mikro/scan/NewCodeSheet';
import { MikroScreen } from '@/components/mikro/states';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { rememberPendingLink } from '@/lib/deeplink/pending';
import { type ListEntityFragment, useGetEntitiesLazyQuery, useGetEntityQuery, useSetEntityReferenceMutation } from '@/lib/mikro/api/graphql';
import { codeText, linkIn, referenceOf, referencesOf } from '@/lib/mikro/codes';
import { mikroRoute } from '@/lib/mikro/format';
import { onceSheetGone } from '@/lib/onceSheetGone';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toast } from 'sonner-native';

type Found =
  | { kind: 'looking'; code: string }
  | { kind: 'link'; code: string }
  | { kind: 'held'; code: string; entities: ListEntityFragment[] }
  | { kind: 'free'; code: string }
  | { kind: 'failed'; code: string; message: string };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What is under the picture: what to do, or what the code turned out to be. */
function Panel({ title, detail, children }: { title: string; detail?: string; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-3 rounded-t-3xl border-t border-border bg-card px-5 pt-5">
      <View className="gap-1">
        <Text numberOfLines={2} className="text-lg font-semibold text-card-foreground">
          {title}
        </Text>
        {detail ? <Text className="text-sm text-muted-foreground">{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Scanner({ entity }: { entity?: string }) {
  const colors = useThemeColors();
  const [found, setFound] = React.useState<Found | null>(null);
  const [sheet, setSheet] = React.useState<'new' | 'existing' | null>(null);
  const [find] = useGetEntitiesLazyQuery({ fetchPolicy: 'network-only' });
  const [give, { loading: giving }] = useSetEntityReferenceMutation({ refetchQueries: ['GetEntity', 'GetEntities'] });
  const { data } = useGetEntityQuery({ variables: { id: entity ?? '' }, skip: !entity });
  const target = entity ? { id: entity, name: data?.entity?.name ?? 'it' } : null;

  const again = () => setFound(null);

  const onCode = async (code: string) => {
    // A shared link is a page, not a label; while labelling, a label may say anything.
    const link = target ? null : linkIn(code);
    if (link) {
      setFound({ kind: 'link', code });
      rememberPendingLink(link);
      return;
    }
    setFound({ kind: 'looking', code });
    try {
      const result = await find({ variables: { filters: { reference: { inList: referencesOf(code) } }, pagination: { limit: 10 } } });
      if (result.error) throw result.error;
      const entities = result.data?.entities ?? [];
      if (entities.length === 1 && !target) {
        router.replace(mikroRoute.entity(entities[0].id) as never);
        return;
      }
      setFound(entities.length ? { kind: 'held', code, entities } : { kind: 'free', code });
    } catch (error) {
      setFound({ kind: 'failed', code, message: messageOf(error) });
    }
  };

  /** Asked first: the server lets a code be given once, and never changed. */
  const label = (code: string, to: { id: string; name: string }) =>
    Alert.alert(`Give ${to.name} this code?`, `“${codeText(referenceOf(code))}”\n\nIt stays its code for good: it cannot be changed later.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Give it',
        onPress: () => {
          give({ variables: { input: { entity: to.id, reference: referenceOf(code) } } }).then(
            () => {
              toast.success(`${to.name} has its code`);
              if (entity && router.canGoBack()) router.back();
              else router.replace(mikroRoute.entity(to.id) as never);
            },
            (error: unknown) => toast.error(`Could not give it the code: ${messageOf(error)}`),
          );
        },
      },
    ]);

  const says = found ? codeText(referenceOf(found.code)) : '';
  return (
    <View className="flex-1 bg-black">
      <CodeCamera paused={!!found} onCode={(code) => void onCode(code)} />
      {!found ? (
        <Panel
          title={target ? `Scan the label for ${target.name}` : 'Point it at a code'}
          detail={target ? 'It must not be on anything else yet.' : 'A QR code, a Data Matrix or a barcode. What it is on opens.'}
        />
      ) : found.kind === 'looking' ? (
        <Panel title={says}>
          <ActivityIndicator color={colors.primary} />
        </Panel>
      ) : found.kind === 'link' ? (
        // The gate opens it, or asks first when it is another organization's.
        <Panel title="A link to a page" detail="It opens once its organization is the one you are in.">
          <Button variant="outline" onPress={again}>
            <Text>Scan another</Text>
          </Button>
        </Panel>
      ) : found.kind === 'failed' ? (
        <Panel title={says} detail={`Could not look it up: ${found.message}`}>
          <Button onPress={() => void onCode(found.code)}>
            <Text>Try again</Text>
          </Button>
          <Button variant="outline" onPress={again}>
            <Text>Scan another</Text>
          </Button>
        </Panel>
      ) : found.kind === 'held' ? (
        <Panel title={says} detail={target ? 'This code is taken: it is on' : 'This code is on more than one thing:'}>
          <View className="-mx-5 border-t border-border">
            {found.entities.map((held) => (
              <MikroRow key={held.id} {...describeEntity(held)} />
            ))}
          </View>
          <Button variant="outline" onPress={again}>
            <Text>Scan another</Text>
          </Button>
        </Panel>
      ) : target ? (
        <Panel title={says} detail="Free: nothing has this code yet.">
          <Button disabled={giving} onPress={() => label(found.code, target)}>
            <Text>Give it to {target.name}</Text>
          </Button>
          <Button variant="outline" disabled={giving} onPress={again}>
            <Text>Scan another</Text>
          </Button>
        </Panel>
      ) : (
        <Panel title={says} detail="Nothing has this code yet.">
          <Button disabled={giving} onPress={() => setSheet('new')}>
            <Text>Make something new with it</Text>
          </Button>
          <Button variant="outline" disabled={giving} onPress={() => setSheet('existing')}>
            <Text>Put it on something there is</Text>
          </Button>
          <Button variant="ghost" disabled={giving} onPress={again}>
            <Text>Scan another</Text>
          </Button>
        </Panel>
      )}
      <NewWithCodeSheet code={found?.code ?? ''} visible={sheet === 'new'} onClose={() => setSheet(null)} />
      <PickEntitySheet
        visible={sheet === 'existing'}
        onClose={() => setSheet(null)}
        onPick={(picked) => {
          setSheet(null);
          if (found) onceSheetGone(() => label(found.code, picked));
        }}
      />
    </View>
  );
}

/**
 * Find a thing by the code on it: a QR code, a Data Matrix, a barcode. One
 * nothing has yet can go on a new thing or one there is; a shared link opens
 * its page. With `?entity=`, the code scanned is that entity's.
 */
export default function ScanScreen() {
  const { entity } = useLocalSearchParams<{ entity?: string }>();
  return (
    <MikroScreen>
      <Scanner key={entity ?? ''} entity={entity} />
    </MikroScreen>
  );
}
