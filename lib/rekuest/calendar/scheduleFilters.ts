import { AgentKind } from "@/lib/rekuest/api/graphql";

/** A Person or App filter's pinned choice: every agent on that side. Any other value is one agent's id. */
export const ALL = "all";
/** What "All apps" covers: apps people run, and server agents. */
const APP_KINDS = [AgentKind.Websocket, AgentKind.Webhook];

type CalendarFilter = { agentKinds?: AgentKind[]; involving?: string[] };

/**
 * The calendar queries for the Person, App and Thing filters.
 *
 * One person or app picked means the tasks that involve them (`involving`): run on them, booking
 * them, naming them in an arg, or depending on them. A person is in the work they are booked
 * for as much as in their own tasks. Person and App add up (a task is in either), so each is a
 * query of its own. A Thing narrows: it is added to every query, and the server keeps only
 * tasks that involve all the agents it is given.
 */
export const scheduleFilters = (person: string | null, app: string | null, thing: string | null = null): CalendarFilter[] => {
  const side = (value: string | null, kinds: AgentKind[]): CalendarFilter | null =>
    value === ALL ? { agentKinds: kinds } : value ? { involving: [value] } : null;
  const parts = [side(person, [AgentKind.Human]), side(app, APP_KINDS)].filter((part): part is CalendarFilter => part != null);
  const queries = parts.length === 0 ? [{}] : parts;
  if (!thing) return queries;
  return queries.map((query) => ({ ...query, involving: [...(query.involving ?? []), thing] }));
};
