import { DockSpacer } from '@/components/navigation/DockSpacer';
import { FormSheet, LokScreen, Pill, relative } from '@/components/lok/parts';
import { Fact, FactsCard, SectionTitle } from '@/components/mikro/Facts';
import { MikroMissing } from '@/components/mikro/states';
import { ActionSheet } from '@/components/navigation/ActionSheet';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import {
  CollaborationLinksDocument,
  CollaborationsDocument,
  useCollaborationLinksQuery,
  useCollaborationsQuery,
  useDeleteCollaborationMutation,
  useRevokeCollaborationLinkMutation,
  useShareCollaborationMutation,
  useUpdateCollaborationMutation,
  type CollaborationLinkFragment,
} from '@/lib/lok/api/graphql';
import { usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { Link2, Pencil, Trash2 } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { toast } from 'sonner-native';

/** What a link grants, as orkestrator's share dialog offers it. */
const ACCESS = [
  { key: 'view', label: 'Can view', roles: [] as string[] },
  { key: 'annotate', label: 'Can view and annotate', roles: ['editor'] },
] as const;
const EXPIRY = [
  { key: 7, label: '7 days' },
  { key: 30, label: '30 days' },
  { key: 0, label: 'Never' },
] as const;

function Choice<K extends string | number>({ options, value, onChange }: { options: readonly { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {options.map((option) => (
        <Pressable
          key={String(option.key)}
          onPress={() => onChange(option.key)}
          className={`h-9 justify-center rounded-full border px-3.5 ${value === option.key ? 'border-primary bg-primary' : 'border-border bg-background'}`}
        >
          <Text className={`text-[13px] font-medium ${value === option.key ? 'text-primary-foreground' : 'text-foreground'}`}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A link made for the collaboration: what it grants, how often it was used; share, copy or revoke it. */
function LinkRow({ link }: { link: CollaborationLinkFragment }) {
  const [open, setOpen] = React.useState(false);
  const [revoke] = useRevokeCollaborationLinkMutation({ refetchQueries: [CollaborationLinksDocument] });
  const roles = (link.collaborations ?? []).flatMap((granted) => granted.roles);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} className="mx-4 mb-2 gap-1 rounded-2xl border border-border bg-card p-3 active:opacity-80">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Pill tone={link.valid ? 'good' : 'muted'} label={link.valid ? 'Valid' : 'No longer valid'} />
          <Pill label={roles.length ? `Can ${roles.join(', ')}` : 'Can view'} />
          <Pill label={link.maxUses ? `${link.uses} of ${link.maxUses} uses` : `${link.uses} uses`} />
        </View>
        <Text numberOfLines={1} className="font-mono text-[11px] text-muted-foreground">
          {link.inviteUrl}
        </Text>
        {link.expiresAt ? <Text className="text-[11px] text-muted-foreground">Expires {relative(link.expiresAt)}</Text> : null}
      </Pressable>
      <ActionSheet
        visible={open}
        title="Link"
        message={link.inviteUrl}
        options={[
          { label: 'Share link', onPress: () => void Share.share({ message: link.inviteUrl, url: link.inviteUrl }) },
          { label: 'Copy link', onPress: () => void Clipboard.setStringAsync(link.inviteUrl).then(() => toast.success('Copied')) },
          {
            label: 'Revoke link',
            destructive: true,
            onPress: () =>
              void revoke({ variables: { id: link.id } }).then(
                () => toast.success('Revoked: who accepted it lost access too'),
                (e: Error) => toast.error(e.message),
              ),
          },
        ]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/**
 * One collaboration, as orkestrator's page: what it is, and the links that
 * share it. Share makes a new link (view, or view and annotate; how long it
 * holds); rename and delete are a swipe up on the dock away.
 */
function Collaboration({ id }: { id: string }) {
  const { data, loading, error } = useCollaborationsQuery({ variables: { filters: { ids: [id] } }, fetchPolicy: 'cache-and-network' });
  const collaboration = data?.collaborations[0];
  const { data: linked } = useCollaborationLinksQuery({ variables: { collaboration: collaboration?.key }, skip: !collaboration, fetchPolicy: 'cache-and-network' });
  const [share] = useShareCollaborationMutation({ refetchQueries: [CollaborationLinksDocument] });
  const [update] = useUpdateCollaborationMutation({ refetchQueries: [CollaborationsDocument] });
  const [remove] = useDeleteCollaborationMutation({ refetchQueries: [CollaborationsDocument] });
  const [sharing, setSharing] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [access, setAccess] = React.useState<(typeof ACCESS)[number]['key']>('view');
  const [expiry, setExpiry] = React.useState<(typeof EXPIRY)[number]['key']>(30);
  usePageTitle(collaboration?.name ?? null);

  useDockAction(collaboration ? { label: 'Share', icon: Link2, run: () => setSharing(true) } : null);
  usePageContext(
    collaboration
      ? {
          kind: 'Collaboration',
          title: collaboration.name,
          actions: [
            { key: 'rename', label: 'Rename', icon: Pencil, run: () => setRenaming(true) },
            {
              key: 'delete',
              label: 'Delete collaboration',
              short: 'Delete',
              icon: Trash2,
              run: () =>
                Alert.alert('Delete this collaboration?', 'Everyone it was shared with loses it.', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () =>
                      void remove({ variables: { id: collaboration.lokId } }).then(
                        () => router.back(),
                        (e: Error) => toast.error(e.message),
                      ),
                  },
                ]),
            },
          ],
        }
      : null,
  );

  if (!collaboration) return <MikroMissing loading={loading} error={error} what="collaboration" />;
  const links = linked?.invites ?? [];
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View className="gap-1 px-4 pb-3 pt-4">
          <Text selectable className="text-xl font-semibold text-foreground">
            {collaboration.name}
          </Text>
          {collaboration.description ? <Text className="text-sm text-muted-foreground">{collaboration.description}</Text> : null}
        </View>
        <FactsCard>
          <Fact label="Made by" value={collaboration.createdBy?.username} />
          <Fact label="Made" value={relative(collaboration.createdAt)} />
          <Fact label="Key" value={collaboration.key} />
        </FactsCard>
        <SectionTitle title={links.length ? 'Links' : 'No links yet'} />
        {links.map((link) => (
          <LinkRow key={link.id} link={link} />
        ))}
        <DockSpacer />
      </ScrollView>
      <FormSheet
        visible={sharing}
        title="Share by link"
        message="Whoever opens it and signs in gets this collaboration, and nothing else of the organization."
        fields={[{ key: 'maxUses', label: 'How many may use it', placeholder: 'Any number' }]}
        submitLabel="Make link"
        onClose={() => setSharing(false)}
        onSubmit={async (values) => {
          const roles = ACCESS.find((option) => option.key === access)?.roles ?? [];
          const uses = Number.parseInt(values.maxUses, 10);
          const { data: made } = await share({
            variables: {
              input: {
                collaborations: [{ collaboration: collaboration.key, roles: [...roles] }],
                expiresInDays: expiry || null,
                maxUses: Number.isFinite(uses) && uses > 0 ? uses : null,
                allowMesh: true,
              },
            },
          });
          const url = made?.createInvite.inviteUrl;
          return url ? () => void Share.share({ message: url, url }) : undefined;
        }}
      >
        <Choice options={ACCESS} value={access} onChange={setAccess} />
        <Text className="text-xs font-medium text-muted-foreground">Holds for</Text>
        <Choice options={EXPIRY} value={expiry} onChange={setExpiry} />
      </FormSheet>
      <FormSheet
        visible={renaming}
        title="Rename"
        fields={[
          { key: 'name', label: 'Name', initial: collaboration.name, required: true },
          { key: 'description', label: 'Description', initial: collaboration.description ?? '', multiline: true },
        ]}
        submitLabel="Save"
        onClose={() => setRenaming(false)}
        onSubmit={(values) =>
          update({ variables: { input: { id: collaboration.lokId, name: values.name.trim(), description: values.description.trim() || null } } })
        }
      />
    </>
  );
}

export default function CollaborationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LokScreen>
      <Collaboration id={id} />
    </LokScreen>
  );
}
