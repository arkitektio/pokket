import { DockSpacer } from '@/components/navigation/DockSpacer';
import { FormSheet, Initials, LokScreen, Pill, relative, RoleChips } from '@/components/lok/parts';
import { Fact, FactsCard, SectionTitle } from '@/components/mikro/Facts';
import { MikroMissing } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { useDockAction } from '@/lib/dock';
import { useAddUserToOrganizationMutation, useMyContextQuery, useNotifyUserMutation, useOrganizationQuery, useTeamMemberDetailQuery } from '@/lib/lok/api/graphql';
import { useIsAdmin } from '@/lib/lok/roles';
import { showPage, usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { Bug, Building2, Copy, Send } from 'lucide-react-native';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { toast } from 'sonner-native';

/** Add someone to the organization you act in, with the roles picked. */
function AddSheet({ user, visible, onClose }: { user: { id: string; username: string }; visible: boolean; onClose: () => void }) {
  const { data: context } = useMyContextQuery();
  const organization = context?.mycontext.organization.id;
  const { data } = useOrganizationQuery({ variables: { id: organization ?? '' }, skip: !organization });
  const roles = data?.organization.roles ?? [];
  const [picked, setPicked] = React.useState<string[] | null>(null);
  const chosen = picked ?? roles.filter((role) => role.isDefaultRole).map((role) => role.identifier);
  const [add] = useAddUserToOrganizationMutation();
  return (
    <FormSheet
      visible={visible}
      title={`Add ${user.username}`}
      message={`To ${context?.mycontext.organization.name ?? 'this organization'}, with these roles.`}
      fields={[]}
      submitLabel="Add"
      onClose={onClose}
      onSubmit={async () => {
        await add({ variables: { input: { organization: organization ?? '', user: user.id, roles: chosen } } });
        toast.success(`${user.username} was added`);
      }}
    >
      <RoleChips
        roles={roles}
        picked={chosen}
        onToggle={(identifier) => setPicked(chosen.includes(identifier) ? chosen.filter((role) => role !== identifier) : [...chosen, identifier])}
      />
    </FormSheet>
  );
}

/**
 * A person, as orkestrator's user page: who they are and their roles here.
 * Message pushes a note to their phones; an admin can add them to the
 * organization.
 */
function Member({ id }: { id: string }) {
  const admin = useIsAdmin();
  const { data, loading, error } = useTeamMemberDetailQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const user = data?.user;
  const [notify] = useNotifyUserMutation();
  const [messaging, setMessaging] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const name = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : '';
  usePageTitle(user?.username ?? null);

  useDockAction(user ? { label: 'Message', icon: Send, run: () => setMessaging(true) } : null);
  const membership = user?.memberships[0];
  usePageContext(
    user
      ? {
          kind: 'Person',
          title: user.username,
          actions: [
            { key: 'copy', label: 'Copy username', short: 'Copy', icon: Copy, run: () => void Clipboard.setStringAsync(user.username).then(() => toast.success('Copied')) },
            { key: 'reports', label: 'Their bug reports', short: 'Reports', icon: Bug, route: `/team/bugreports?reporter=${user.id}` },
            ...(admin && !membership ? [{ key: 'add', label: 'Add to organization', short: 'Add', icon: Building2, run: () => setAdding(true) }] : []),
          ],
        }
      : null,
  );

  if (!user) return <MikroMissing loading={loading} error={error} what="person" />;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View className="items-center gap-2 px-4 pb-4 pt-6">
          <Initials name={name || user.username} url={user.profile?.avatar?.presignedUrl} size={84} />
          <Text className="text-2xl font-bold text-foreground">{user.profile?.name || name || user.username}</Text>
          <Text className="text-sm text-muted-foreground">@{user.username}</Text>
          {membership ? (
            <View className="flex-row flex-wrap justify-center gap-1.5 pt-1">
              {membership.roles.map((role) => (
                <Pill key={role.id} label={role.identifier} tone={role.identifier === 'admin' ? 'primary' : 'muted'} />
              ))}
            </View>
          ) : (
            <Pill tone="bad" label="Not in this organization" />
          )}
        </View>
        <FactsCard>
          <Fact label="Name" value={name} />
          <Fact label="Display name" value={user.profile?.name} />
          <Fact label="Email" value={user.email} />
          <Fact label="Joined" value={membership?.createdAt ? relative(membership.createdAt) : null} />
          <Fact label="User ID" value={user.id} />
        </FactsCard>
        {user.groups.length ? (
          <>
            <SectionTitle title="Groups" />
            <View className="flex-row flex-wrap gap-1.5 px-4">
              {user.groups.map((group) => (
                <Pill key={group.id} label={group.name} />
              ))}
            </View>
          </>
        ) : null}
        <Text onPress={() => showPage(`/team/bugreports?reporter=${user.id}`)} className="px-4 pt-6 text-sm font-medium text-primary">
          Bug reports by {user.username} ›
        </Text>
        <DockSpacer />
      </ScrollView>
      <FormSheet
        visible={messaging}
        title={`Message ${user.username}`}
        message="Pushed to the phones they signed in on."
        fields={[
          { key: 'title', label: 'Title', placeholder: 'Optional' },
          { key: 'message', label: 'Message', multiline: true, required: true },
        ]}
        submitLabel="Send"
        onClose={() => setMessaging(false)}
        onSubmit={async (values) => {
          await notify({ variables: { input: { user: user.id, title: values.title || undefined, message: values.message } } });
          toast.success('Sent');
        }}
      />
      {admin ? <AddSheet user={user} visible={adding} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LokScreen>
      <Member id={id} />
    </LokScreen>
  );
}
