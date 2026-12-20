import { describe, expect, it } from '@jest/globals';
import { agentSections, byActivity } from '../order';

const agent = (name: string, active: boolean, connected: boolean, lastSeen: string | null = null, blocked = false) => ({
  name,
  active,
  connected,
  blocked,
  lastSeen,
});

describe('agent order', () => {
  it('puts connected agents first, then active ones, then the most recently seen, blocked ones last', () => {
    const agents = [
      agent('old', false, false, '2026-01-01T00:00:00Z'),
      agent('idle', true, false, '2026-10-01T00:00:00Z'),
      agent('recent', true, true, '2026-10-16T10:00:00Z'),
      agent('earlier', true, true, '2026-10-16T08:00:00Z'),
      agent('never', false, false),
      agent('barred', true, true, '2026-10-16T11:00:00Z', true),
    ];
    expect([...agents].sort(byActivity).map((a) => a.name)).toEqual(['recent', 'earlier', 'idle', 'old', 'never', 'barred']);
  });

  it('splits them into online, recently active, offline and blocked, leaving out an empty section', () => {
    expect(
      agentSections([
        agent('a', true, true),
        agent('b', false, false),
        agent('c', true, false),
        agent('d', true, true, null, true),
      ]).map((s) => [s.title, s.data.length]),
    ).toEqual([
      ['Online', 1],
      ['Recently active', 1],
      ['Offline', 1],
      ['Blocked', 1],
    ]);
    expect(agentSections([agent('b', false, false)]).map((s) => s.title)).toEqual(['Offline']);
  });
});
