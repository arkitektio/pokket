import {describe, expect, it, jest} from '@jest/globals';
import * as React from 'react';
import {act} from 'react-test-renderer';

jest.mock('sonner-native', () => ({toast: {error: jest.fn(), success: jest.fn(), info: jest.fn()}}));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose
const {renderInSession} = require('@/components/rekuest/testing') as typeof import('@/components/rekuest/testing');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose
const {createFakeSession} = require('../session/testing') as typeof import('../session/testing');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose
const {useTaskFollower} = require('../useTaskStream') as typeof import('../useTaskStream');

const event = (id: string, kind: string, seq: number) => ({id, task: '9', kind, created_at: '2026-11-25T10:02:00Z', task_seq: seq});

describe('following a task this app started', () => {
  it('hears each of its events once, its end included, off its own topic', async () => {
    const {session, feeds} = createFakeSession();
    let follow: ReturnType<typeof useTaskFollower> | undefined;
    function Follower() {
      const start = useTaskFollower();
      React.useEffect(() => {
        follow = start;
      });
      return null;
    }
    const renderer = await renderInSession(<Follower />, session);
    const heard: string[] = [];
    follow?.('9', ({kind}) => heard.push(kind));
    follow?.('10', () => undefined);
    expect(feeds.map(feed => feed.topic)).toEqual(['task:9', 'task:10']);

    feeds[0].resync({task: null, events: [event('1', 'STARTED', 1)], task_seq: 1});
    feeds[0].data(event('2', 'YIELD', 2));
    // Back after a gap too long to replay: the whole of it.
    feeds[0].resync({task: null, events: [event('1', 'STARTED', 1), event('2', 'YIELD', 2), event('3', 'DENIED', 3)], task_seq: 3}, 'session_expired');
    expect(heard).toEqual(['STARTED', 'YIELD', 'DENIED']);
    expect(feeds.map(feed => feed.closed)).toEqual([true, false]);

    // The component leaves: nothing is followed any more.
    await act(async () => renderer.unmount());
    expect(feeds.map(feed => feed.closed)).toEqual([true, true]);
  });
});
