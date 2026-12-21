import { DockSpacer } from '@/components/navigation/DockSpacer';
import { ActionSheet } from '@/components/navigation/ActionSheet';
import { MikroLoadingState } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import {
  PendingMembershipRequestsDocument,
  TeamInvitesDocument,
  useApproveMembershipRequestMutation,
  useCancelInviteMutation,
  useCreateInviteMutation,
  useDeclineMembershipRequestMutation,
  useMyContextQuery,
  useNewMembersQuery,
  useOrganizationQuery,
  usePendingMembershipRequestsQuery,
  useTeamCountsQuery,
  useTeamInvitesQuery,
  useTeamMembersQuery,
  type MembershipRequestFragment,
  type OrganizationFragment,
  type TeamInviteFragment,
  type TeamMemberFragment,
} from '@/lib/lok/api/graphql';
import { useDockAction } from '@/lib/dock';
import { useIsAdmin } from '@/lib/lok/roles';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as Clipboard from 'expo-clipboard';
import { Link2, ShieldCheck, UserPlus } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, Share, View } from 'react-native';
import { toast } from 'sonner-native';
import { FormSheet, Initials, Pill, RoleChips, SearchBox, relative, useSettled } from './parts';

const PAGE = 40;
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

const fullName = (user: { username: string; firstName?: string | null; lastName?: string | null }) =>
  [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username;

const memberRoute = (id: string) => `/team/members/${id}`;

/** One member: picture, name, roles. Opens their page. */
function MemberRow({ membership, me }: { membership: TeamMemberFragment; me?: string | null }) {
  const user = membership.user;
  return (
    <Pressable
      onPress={() => showPage(memberRoute(user.id))}
      accessibilityRole="link"
      className="flex-row items-center gap-3 border-b border-border/60 px-4 py-2.5 active:bg-muted"
    >
      <Initials name={fullName(user)} url={user.profile?.avatar?.presignedUrl} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[15px] font-medium text-foreground">
          {fullName(user)}
          {user.id === me ? <Text className="text-xs text-muted-foreground">  you</Text> : null}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          @{user.username}
        </Text>
      </View>
      <View className="max-w-[45%] flex-row flex-wrap justify-end gap-1">
        {membership.roles.slice(0, 3).map((role) => (
          <Pill key={role.id} label={role.identifier} tone={role.identifier === 'admin' ? 'primary' : 'muted'} />
        ))}
      </View>
    </Pressable>
  );
}

/** A heading over a part of the page; `right` sits at its end. */
function Heading({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View className="flex-row items-baseline justify-between px-4 pb-2 pt-5">
      <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
      {right}
    </View>
  );
}

/** Someone asking to join: tap to let them in or turn them away. */
function RequestRow({ request, roles }: { request: MembershipRequestFragment; roles: OrganizationFragment['roles'] }) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  const refetchQueries = [PendingMembershipRequestsDocument];
  const [approve] = useApproveMembershipRequestMutation({ refetchQueries });
  const [decline] = useDeclineMembershipRequestMutation({ refetchQueries });
  const fallback = roles.filter((role) => role.isDefaultRole).map((role) => role.identifier);
  const answer = (run: () => Promise<unknown>, done: string) =>
    run().then(
      () => toast.success(done),
      (e: Error) => toast.error(e.message),
    );
  return (
    <>
      <Pressable onPress={() => setOpen(true)} className="mx-4 mb-2 flex-row items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 active:opacity-80">
        <UserPlus size={16} color={colors.primary} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-sm text-foreground">
            <Text className="font-semibold">{request.user.username}</Text> asks to join
          </Text>
          {request.reason ? (
            <Text numberOfLines={2} className="text-xs text-muted-foreground">
              {request.reason}
            </Text>
          ) : null}
          <Text className="text-[11px] text-muted-foreground">{relative(request.createdAt)}</Text>
        </View>
      </Pressable>
      <ActionSheet
        visible={open}
        title={`${request.user.username} asks to join`}
        message={request.reason ?? undefined}
        options={[
          {
            label: fallback.length ? `Let in as ${fallback.join(', ')}` : 'Let in',
            onPress: () => void answer(() => approve({ variables: { input: { id: request.id, roles: fallback } } }), `${request.user.username} is in`),
          },
          { label: 'Open their page', onPress: () => showPage(memberRoute(request.user.id)) },
          { label: 'Turn away', destructive: true, onPress: () => void answer(() => decline({ variables: { input: { id: request.id } } }), 'Request declined') },
        ]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const shareInvite = (url: string) => void Share.share({ message: url, url });
const copyInvite = (url: string) => void Clipboard.setStringAsync(url).then(() => toast.success('Invite link copied'));

/** An invite nobody took yet: what it grants, until when; share, copy or take it back. */
function InviteRow({ invite }: { invite: TeamInviteFragment }) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  const [cancel] = useCancelInviteMutation({ refetchQueries: [TeamInvitesDocument] });
  const roles = invite.roles.map((role) => role.identifier).join(' · ');
  return (
    <>
      <Pressable onPress={() => setOpen(true)} className="mx-4 mb-2 flex-row items-start gap-3 rounded-2xl border border-border bg-card p-3 active:opacity-80">
        <Link2 size={16} color={colors.mutedForeground} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-sm text-foreground">
            <Text className="font-semibold">Open invite</Text>
            {roles ? <Text className="text-muted-foreground"> · {roles}</Text> : null}
          </Text>
          <Text numberOfLines={1} className="font-mono text-[11px] text-muted-foreground">
            {invite.inviteUrl}
          </Text>
          <Text className="text-[11px] text-muted-foreground">
            {invite.expiresAt ? `Expires ${relative(invite.expiresAt)}` : `Made ${relative(invite.createdAt)}`}
          </Text>
        </View>
      </Pressable>
      <ActionSheet
        visible={open}
        title="Open invite"
        message={invite.inviteUrl}
        options={[
          { label: 'Share link', onPress: () => shareInvite(invite.inviteUrl) },
          { label: 'Copy link', onPress: () => copyInvite(invite.inviteUrl) },
          {
            label: 'Cancel invite',
            destructive: true,
            onPress: () =>
              void cancel({ variables: { id: invite.id } }).then(
                () => toast.success('Invite cancelled'),
                (e: Error) => toast.error(e.message),
              ),
          },
        ]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const EXPIRIES = [
  { days: 1, label: 'A day' },
  { days: 7, label: 'A week' },
  { days: 30, label: 'A month' },
];

/** Make an invite: the roles it grants and how long it holds; then share its link. */
function InviteSheet({ organization, visible, onClose }: { organization: OrganizationFragment; visible: boolean; onClose: () => void }) {
  const [roles, setRoles] = React.useState<string[]>(() => organization.roles.filter((role) => role.isDefaultRole).map((role) => role.identifier));
  const [days, setDays] = React.useState(7);
  const [create] = useCreateInviteMutation({ refetchQueries: [TeamInvitesDocument] });
  const toggle = (identifier: string) =>
    setRoles((was) => (was.includes(identifier) ? was.filter((role) => role !== identifier) : [...was, identifier]));
  return (
    <FormSheet
      visible={visible}
      title="Invite to the team"
      message="Anyone with the link can join with these roles."
      fields={[]}
      submitLabel="Make link"
      onClose={onClose}
      onSubmit={async () => {
        const { data } = await create({ variables: { input: { organization: organization.id, roles, expiresInDays: days } } });
        const url = data?.createInvite.inviteUrl;
        return url ? () => shareInvite(url) : undefined;
      }}
    >
      <Text className="text-xs font-medium text-muted-foreground">Roles</Text>
      <RoleChips roles={organization.roles} picked={roles} onToggle={toggle} />
      <Text className="text-xs font-medium text-muted-foreground">Holds for</Text>
      <View className="flex-row gap-1.5">
        {EXPIRIES.map((option) => (
          <Pressable
            key={option.days}
            onPress={() => setDays(option.days)}
            className={`h-9 justify-center rounded-full border px-3.5 ${days === option.days ? 'border-primary bg-primary' : 'border-border bg-background'}`}
          >
            <Text className={`text-[13px] font-medium ${days === option.days ? 'text-primary-foreground' : 'text-foreground'}`}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </FormSheet>
  );
}

/** Everyone in the organization, a page at a time; searched by name, narrowed to a role. */
function People({ organization, me }: { organization: OrganizationFragment; me?: string | null }) {
  const colors = useThemeColors();
  const [typed, setTyped] = React.useState('');
  const search = useSettled(typed).trim();
  const [role, setRole] = React.useState<string | null>(null);
  const [limit, setLimit] = React.useState(PAGE);
  const filters = { ...(search ? { search } : {}), ...(role ? { role } : {}) };
  const { data: latest, previousData, loading } = useTeamMembersQuery({
    variables: { organization: organization.id, filters, offset: 0, limit },
    fetchPolicy: 'cache-and-network',
  });
  // While more are on their way, the ones there stay.
  const data = latest ?? previousData;
  const members = data?.organization.memberships ?? [];
  const count = data?.membershipStats.count ?? 0;
  return (
    <View>
      <SearchBox value={typed} onChange={setTyped} placeholder="Search members…" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingBottom: 8 }}>
        {[{ id: null, identifier: 'Everyone', isAdminRole: false }, ...organization.roles].map((option) => {
          const on = role === option.id;
          return (
            <Pressable
              key={option.id ?? 'all'}
              onPress={() => {
                setRole(option.id);
                setLimit(PAGE);
              }}
              className={`h-8 flex-row items-center gap-1 rounded-full border px-3 ${on ? 'border-primary bg-primary' : 'border-border bg-card'}`}
            >
              {option.isAdminRole ? <ShieldCheck size={12} color={on ? colors.primaryForeground : colors.primary} /> : null}
              <Text className={`text-[12px] font-medium ${on ? 'text-primary-foreground' : 'text-foreground'}`}>{option.identifier}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View className="border-t border-border/60">
        {members.map((membership) => (
          <MemberRow key={membership.id} membership={membership} me={me} />
        ))}
      </View>
      {!loading && members.length === 0 ? <Text className="px-4 py-6 text-sm text-muted-foreground">Nobody matches.</Text> : null}
      {members.length < count ? (
        <Pressable onPress={() => setLimit((was) => was + PAGE)} className="mx-4 my-3 h-11 items-center justify-center rounded-full border border-border active:opacity-70">
          <Text className="text-sm font-medium text-foreground">Show more ({count - members.length})</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Who joined in the last 30 days, newest first, sideways. Nothing new draws nothing. */
function NewMembers({ organization }: { organization: string }) {
  const [since] = React.useState(() => new Date(Date.now() - MONTH_MS).toISOString());
  const { data } = useNewMembersQuery({ variables: { organization, since, limit: 10 }, fetchPolicy: 'cache-and-network' });
  const members = data?.organization.newMembers ?? [];
  if (!members.length) return null;
  return (
    <>
      <Heading title="New this month" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
        {members.map((membership) => (
          <Pressable key={membership.id} onPress={() => showPage(memberRoute(membership.user.id))} className="w-20 items-center gap-1.5 active:opacity-70">
            <Initials name={fullName(membership.user)} url={membership.user.profile?.avatar?.presignedUrl} size={52} />
            <Text numberOfLines={1} className="text-xs text-foreground">
              {membership.user.firstName || membership.user.username}
            </Text>
            <Text className="text-[10px] text-muted-foreground">{relative(membership.createdAt)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );
}

/**
 * Team's start page, after orkestrator's TeamHomePage: the organization you
 * act in, what waits on an admin (people asking to join, invites nobody took),
 * who is new, then everyone and their roles. An admin invites from the dock.
 */
export function TeamHome() {
  const admin = useIsAdmin();
  const { data: context } = useMyContextQuery();
  const organizationId = context?.mycontext.organization.id;
  const me = context?.mycontext.user.id;
  const { data, refetch } = useOrganizationQuery({ variables: { id: organizationId ?? '' }, skip: !organizationId, fetchPolicy: 'cache-and-network' });
  const organization = data?.organization;
  const { data: requested, refetch: refetchRequests } = usePendingMembershipRequestsQuery({ skip: !organizationId || !admin, fetchPolicy: 'cache-and-network' });
  const { data: open, refetch: refetchInvites } = useTeamInvitesQuery({
    variables: { filters: { valid: true, grantsCollaborations: false }, pagination: { offset: 0, limit: 50 } },
    skip: !organizationId || !admin,
    fetchPolicy: 'cache-and-network',
  });
  const { data: totals } = useTeamCountsQuery({ variables: { admins: { isAdmin: true } }, skip: !organization, fetchPolicy: 'cache-and-network' });
  const [inviting, setInviting] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const colors = useThemeColors();

  useDockAction(admin && organization ? { label: 'Invite', icon: UserPlus, run: () => setInviting(true) } : null);

  if (!organization) return <MikroLoadingState message="Loading your team…" />;

  const requests = requested?.membershipRequests ?? [];
  const invites = open?.invites ?? [];
  const members = totals?.members.count ?? 0;
  const admins = totals?.admins.count ?? 0;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetch(), admin ? refetchRequests() : null, admin ? refetchInvites() : null]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center gap-3 px-4 pt-4">
          <Initials name={organization.name} url={organization.profile?.avatar?.presignedUrl ?? organization.avatar?.presignedUrl} size={52} square />
          <View className="min-w-0 flex-1">
            <Text numberOfLines={2} className="text-2xl font-bold text-foreground">
              {organization.name}
            </Text>
            <Text className="font-mono text-xs text-muted-foreground">{organization.slug}</Text>
          </View>
        </View>
        {organization.description ? <Text className="px-4 pt-2 text-sm text-muted-foreground">{organization.description}</Text> : null}
        <View className="flex-row gap-2 px-4 pt-3">
          <Pill label={`${members} ${members === 1 ? 'member' : 'members'}`} />
          {admins ? <Pill tone="primary" label={`${admins} ${admins === 1 ? 'admin' : 'admins'}`} /> : null}
        </View>

        {admin && (requests.length || invites.length) ? (
          <>
            <Heading title="Needs you" />
            {requests.map((request) => (
              <RequestRow key={request.id} request={request} roles={organization.roles} />
            ))}
            {invites.map((invite) => (
              <InviteRow key={invite.id} invite={invite} />
            ))}
          </>
        ) : null}

        <NewMembers organization={organization.id} />

        <Heading title="People" />
        <People organization={organization} me={me} />
        <DockSpacer />
      </ScrollView>
      {admin ? <InviteSheet organization={organization} visible={inviting} onClose={() => setInviting(false)} /> : null}
    </>
  );
}
