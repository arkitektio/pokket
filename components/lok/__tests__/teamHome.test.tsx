import {describe, expect, it, jest} from '@jest/globals';
import * as React from 'react';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {shownTexts} from '@/components/blok/testing';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('sonner-native', () => ({toast: {info: jest.fn(), error: jest.fn(), success: jest.fn()}}));
jest.mock('expo-clipboard', () => ({setStringAsync: jest.fn(async () => true)}));
jest.mock('@/lib/dock', () => ({useDockAction: jest.fn(), useDockInset: () => 0}));
jest.mock('@/lib/lok/roles', () => ({useIsAdmin: () => true}));
jest.mock('@/lib/lok/media', () => ({useLokResolve: () => (key?: string | null) => (key ? `https://go.test${key}` : null)}));

const member = (id: string, username: string, roles: string[]) => ({
  id: `m${id}`,
  createdAt: '2026-12-01T00:00:00Z',
  roles: roles.map(identifier => ({id: identifier, identifier})),
  user: {id, username, firstName: null, lastName: null, profile: id === '2' ? {id: 'p2', avatar: {presignedUrl: '/media/ada.png?sig=1'}} : null},
});
const organization = {
  id: 'o1',
  name: 'Roos Lab',
  slug: 'roos-lab',
  description: 'Imaging people',
  roles: [
    {id: 'admin', identifier: 'admin', description: null, isAdminRole: true, isDefaultRole: false},
    {id: 'viewer', identifier: 'viewer', description: null, isAdminRole: false, isDefaultRole: true},
  ],
};
const mutation = () => [jest.fn(async () => ({data: {}})), {loading: false}];

jest.mock('@/lib/lok/api/graphql', () => ({
  PendingMembershipRequestsDocument: {},
  TeamInvitesDocument: {},
  useMyContextQuery: () => ({data: {mycontext: {organization: {id: 'o1', name: 'Roos Lab'}, user: {id: '1'}}}}),
  useOrganizationQuery: () => ({data: {organization}, refetch: jest.fn()}),
  usePendingMembershipRequestsQuery: () => ({
    data: {membershipRequests: [{id: 'r1', reason: 'New postdoc', status: 'PENDING', createdAt: '2026-12-20T00:00:00Z', user: {id: '9', username: 'newbie'}}]},
    refetch: jest.fn(),
  }),
  useTeamInvitesQuery: () => ({
    data: {invites: [{id: 'i1', createdAt: '2026-12-20T00:00:00Z', valid: true, status: 'PENDING', expiresAt: null, token: 't', inviteUrl: 'https://lab/invite/t', roles: [{id: 'viewer', identifier: 'viewer'}], acceptedBy: null}]},
    refetch: jest.fn(),
  }),
  useTeamCountsQuery: () => ({data: {members: {count: 2}, admins: {count: 1}}}),
  useNewMembersQuery: () => ({data: {organization: {id: 'o1', newMembers: [member('2', 'ada', ['viewer'])]}}}),
  useTeamMembersQuery: () => ({
    data: {organization: {id: 'o1', memberships: [member('1', 'jhnnsrs', ['admin']), member('2', 'ada', ['viewer'])]}, membershipStats: {count: 2}},
    loading: false,
  }),
  useApproveMembershipRequestMutation: mutation,
  useDeclineMembershipRequestMutation: mutation,
  useCancelInviteMutation: mutation,
  useCreateInviteMutation: mutation,
}));

import {TeamHome} from '../TeamHome';

/** Team's start page: the organization, what waits on an admin, who is new, everyone. */
describe('TeamHome', () => {
  it('shows the organization, requests, invites and members', async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <SafeAreaProvider initialMetrics={{frame: {x: 0, y: 0, width: 390, height: 800}, insets: {top: 0, left: 0, right: 0, bottom: 0}}}>
          <TeamHome />
        </SafeAreaProvider>,
      );
    });
    const texts = shownTexts(renderer!.root).join('\n');
    for (const expected of ['Roos Lab', '2 members', '1 admin', 'Needs you', 'newbie', 'Open invite', 'New this month', 'People', 'jhnnsrs', '@ada']) {
      expect(texts).toContain(expected);
    }
    const uris = renderer!.root.findAll(node => node.props?.source?.uri !== undefined).map(node => node.props.source.uri);
    expect(uris).toContain('https://go.test/media/ada.png?sig=1');
    act(() => renderer!.unmount());
  });
});
