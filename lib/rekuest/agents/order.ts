/** What ordering an agent needs: the fields the list fragment carries. */
type Orderable = { active: boolean; connected: boolean; blocked?: boolean; lastSeen?: string | null; name: string };

const seen = (agent: Orderable): number => {
  const time = agent.lastSeen ? new Date(agent.lastSeen).getTime() : NaN;
  return Number.isNaN(time) ? -Infinity : time;
};

/**
 * Rekuest's order: blocked agents last, connected ones first, then active
 * ones, then the most recently seen, then by name. The server orders agents
 * by `lastSeen` only, so the rest happens here.
 */
export const byActivity = (a: Orderable, b: Orderable): number =>
  Number(Boolean(a.blocked)) - Number(Boolean(b.blocked)) ||
  Number(b.connected) - Number(a.connected) ||
  Number(b.active) - Number(a.active) ||
  seen(b) - seen(a) ||
  a.name.localeCompare(b.name);

/** Which section an agent is listed in: as rekuest tells them apart, without dots. */
const sectionOf = (agent: Orderable): string =>
  agent.blocked ? 'Blocked' : agent.connected ? 'Online' : agent.active ? 'Recently active' : 'Offline';

const SECTIONS = ['Online', 'Recently active', 'Offline', 'Blocked'];

/** The agents in sections (online, recently active, offline, blocked), each in `byActivity` order. Empty sections are left out. */
export const agentSections = <T extends Orderable>(agents: readonly T[]): { title: string; data: T[] }[] => {
  const sorted = [...agents].sort(byActivity);
  return SECTIONS.map((title) => ({ title, data: sorted.filter((agent) => sectionOf(agent) === title) })).filter(
    (section) => section.data.length > 0,
  );
};
