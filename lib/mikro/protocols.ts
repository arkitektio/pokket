import {
  KindCategory,
  ParameterType,
  type ParticipantInput,
  type ProtocolParameterFragment,
  type ProtocolRoleFragment,
  RoleDirection,
} from '@/lib/mikro/api/graphql';

/**
 * A protocol's steps as orkestrator writes them (Plate's JSON): blocks of
 * text, where an inline `{type: "role", role}` is a badge for what a run
 * takes (@sample) and `{type: "parameter", parameter}` one for what it notes
 * (#volume). Block 0 is the title, `{type: "h1", title: true}`.
 */
export type RichNode = {
  type?: string;
  text?: string;
  children?: RichNode[];
  [key: string]: unknown;
};

export const nodesOf = (document: unknown): RichNode[] => (Array.isArray(document) ? (document as RichNode[]) : []);

/** The blocks after the title: the steps themselves. */
export const stepsOf = (document: unknown): RichNode[] => {
  const nodes = nodesOf(document);
  return nodes[0]?.title ? nodes.slice(1) : nodes;
};

export const plainText = (node: RichNode): string =>
  typeof node.text === 'string' ? node.text : (node.children ?? []).map(plainText).join('');

/** Whether the steps say anything at all. */
export const hasSteps = (document: unknown) => stepsOf(document).some((node) => plainText(node).trim() || node.type === 'img' || hasBadge(node));

const hasBadge = (node: RichNode): boolean =>
  node.type === 'role' || node.type === 'parameter' || (node.children ?? []).some(hasBadge);

const keysOf = (nodes: RichNode[], type: string, field: string, into = new Set<string>()) => {
  for (const node of nodes) {
    if (node.type === type && typeof node[field] === 'string') into.add(node[field] as string);
    if (node.children) keysOf(node.children, type, field, into);
  }
  return into;
};

/** The roles the steps name (@badges), in no order. */
export const mentionedRoles = (document: unknown) => keysOf(nodesOf(document), 'role', 'role');
/** The parameters the steps name (#badges). */
export const mentionedParameters = (document: unknown) => keysOf(nodesOf(document), 'parameter', 'parameter');

type Spec = { document: unknown; roles: readonly ProtocolRoleFragment[]; parameters: readonly ProtocolParameterFragment[] };

/**
 * What performing asks for, as orkestrator's record form (`asked.ts`): the
 * roles and parameters the steps name. Steps that name nothing ask for every
 * role and parameter. `extra` are the roles the steps leave out that a run
 * still needs (at least one), which the server would refuse a run without.
 */
export const askedOf = ({ document, roles, parameters }: Spec) => {
  const named = mentionedRoles(document);
  const namedParameters = mentionedParameters(document);
  const nothing = named.size === 0 && namedParameters.size === 0;
  const declared = roles.filter((role) => !role.implicit);
  const asked = nothing ? declared : declared.filter((role) => named.has(role.key));
  return {
    named: !nothing,
    roles: asked,
    extra: nothing ? [] : declared.filter((role) => !named.has(role.key) && role.min > 0),
    parameters: nothing ? parameters : parameters.filter((parameter) => namedParameters.has(parameter.key)),
  };
};

export const DIRECTION_LABEL: Record<RoleDirection, string> = {
  [RoleDirection.In]: 'Used up',
  [RoleDirection.Through]: 'Worked on',
  [RoleDirection.Out]: 'Made',
};

const CATEGORY_WORD: Record<KindCategory, [string, string]> = {
  [KindCategory.Specimen]: ['specimen', 'specimens'],
  [KindCategory.Reagent]: ['reagent', 'reagents'],
  [KindCategory.Structure]: ['structure', 'structures'],
};

/** What a role takes, in words: "one Mouse", "any number of reagents", "2 to 4 Slices". */
export const roleSentence = (role: ProtocolRoleFragment): string => {
  const kinds = role.kinds.map((kind) => kind.label);
  const singular = kinds.length
    ? kinds.join(' or ')
    : role.tags.length
      ? `${role.tags.join(' or ')} thing`
      : role.categories.length
        ? role.categories.map((category) => CATEGORY_WORD[category][0]).join(' or ')
        : 'thing';
  const plural = kinds.length
    ? kinds.join(' or ')
    : role.tags.length
      ? `${role.tags.join(' or ')} things`
      : role.categories.length
        ? role.categories.map((category) => CATEGORY_WORD[category][1]).join(' or ')
        : 'things';
  const { min, max } = role;
  if (max === 1) return min === 0 ? `at most one ${singular}` : `one ${singular}`;
  if (max == null) return min <= 0 ? `any number of ${plural}` : min === 1 ? `one or more ${plural}` : `${min} or more ${plural}`;
  if (min === max) return `${min} ${plural}`;
  return `${min} to ${max} ${plural}`;
};

/** The variables of `RoleEntityOptions` that keep a picker to what the role admits. */
export const admittedVariables = (role: ProtocolRoleFragment) => {
  if (role.kinds.length === 1 && !role.categories.length && !role.tags.length) return { kind: role.kinds[0].id };
  if (role.tags.length) return { admittedBy: { kinds: role.kinds.map((kind) => kind.id), categories: role.categories, tags: role.tags } };
  if (role.kinds.length) return { admittedBy: { kinds: role.kinds.map((kind) => kind.id) } };
  if (role.categories.length) return { category: role.categories };
  return {};
};

/** One thing filling a role: one that exists, or (a role that makes things) a new one. */
export type Pick =
  | { type: 'existing'; id: string; name: string; kind?: string }
  | { type: 'new'; name: string; kind: string; kindLabel: string };

export type Filled = Record<string, Pick[]>;
export type Noted = Record<string, unknown>;

export const pickLabel = (pick: Pick) => pick.name || (pick.type === 'new' ? `New ${pick.kindLabel}` : 'Unnamed');

/** Whether a role has as many as it needs, and no more. */
export const roleDone = (role: ProtocolRoleFragment, picks: readonly Pick[] | undefined) => {
  const n = picks?.length ?? 0;
  return n >= role.min && (role.max == null || n <= role.max);
};

/** Whether a noted value is there (zero and false are values). */
export const isNoted = (value: unknown) => value !== undefined && value !== null && value !== '';

/** What still keeps a run from being recorded, as the words a person needs. */
export const missingOf = (roles: readonly ProtocolRoleFragment[], filled: Filled): string[] =>
  roles.filter((role) => !role.implicit && !roleDone(role, filled[role.key])).map((role) => `@${role.key}: ${roleSentence(role)}`);

/** A typed value as the server takes it: numbers as numbers, the rest as given. */
export const parameterValue = (parameter: ProtocolParameterFragment, raw: unknown): unknown => {
  if (!isNoted(raw)) return undefined;
  if (parameter.type === ParameterType.Float || parameter.type === ParameterType.Int) {
    const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
    if (!Number.isFinite(n)) return undefined;
    return parameter.type === ParameterType.Int ? Math.round(n) : n;
  }
  return raw;
};

/** Why a value cannot be noted as typed, else null. */
export const parameterProblem = (parameter: ProtocolParameterFragment, raw: unknown): string | null => {
  if (!isNoted(raw)) return null;
  if (parameter.type === ParameterType.Float || parameter.type === ParameterType.Int) {
    const n = parameterValue(parameter, raw) as number | undefined;
    if (n === undefined) return 'Not a number';
    if (parameter.type === ParameterType.Int && !Number.isInteger(Number(String(raw).replace(',', '.')))) return 'A whole number';
    if (parameter.min != null && n < parameter.min) return `At least ${parameter.min}`;
    if (parameter.max != null && n > parameter.max) return `At most ${parameter.max}`;
  }
  return null;
};

/** A noted value in words, with its unit. */
export const valueText = (parameter: ProtocolParameterFragment | undefined, value: unknown): string => {
  if (!isNoted(value)) return '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  const choice = parameter?.choices?.find((option) => option.value === value);
  const text = choice ? (choice.label ?? choice.value) : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return parameter?.unit ? `${text} ${parameter.unit}` : text;
};

/** The participants of `RecordEventInput`, from what fills each role. */
export const participantsOf = (filled: Filled): ParticipantInput[] =>
  Object.entries(filled).flatMap(([role, picks]) =>
    picks.map((pick) =>
      pick.type === 'existing' ? { role, entity: pick.id } : { role, kind: pick.kind, ...(pick.name.trim() ? { name: pick.name.trim() } : {}) },
    ),
  );

/** The parameters of `RecordEventInput`: the typed values noted, by key. */
export const parametersOf = (parameters: readonly ProtocolParameterFragment[], noted: Noted) => {
  const out: Record<string, unknown> = {};
  for (const parameter of parameters) {
    const value = parameterValue(parameter, noted[parameter.key]);
    if (value !== undefined) out[parameter.key] = value;
  }
  return out;
};
