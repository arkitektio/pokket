import { describe, expect, it, jest } from '@jest/globals';
import { KindCategory, ParameterType, type ProtocolParameterFragment, type ProtocolRoleFragment, RoleDirection } from '../api/graphql';
import {
  admittedVariables,
  askedOf,
  hasSteps,
  mentionedParameters,
  mentionedRoles,
  missingOf,
  parameterProblem,
  parametersOf,
  participantsOf,
  roleSentence,
  stepsOf,
  valueText,
} from '../protocols';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('sonner-native', () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));


const kind = (id: string, label: string) => ({ id, key: label.toLowerCase(), label, category: KindCategory.Specimen });

const role = (key: string, over: Partial<ProtocolRoleFragment> = {}): ProtocolRoleFragment => ({
  key,
  direction: RoleDirection.Through,
  kinds: [],
  categories: [],
  tags: [],
  min: 1,
  max: 1,
  implicit: false,
  parameters: [],
  ...over,
});

const parameter = (key: string, type = ParameterType.Float, over: Partial<ProtocolParameterFragment> = {}): ProtocolParameterFragment => ({
  key,
  type,
  label: null,
  description: null,
  unit: null,
  min: null,
  max: null,
  choices: null,
  ...over,
});

const document = [
  { type: 'h1', title: true, children: [{ text: 'Slice a brain' }] },
  {
    type: 'p',
    children: [
      { text: 'Cut ' },
      { type: 'role', role: 'brain', children: [{ text: '' }] },
      { text: ' at ' },
      { type: 'parameter', parameter: 'thickness', children: [{ text: '' }] },
    ],
  },
];

describe('protocol documents', () => {
  it('drops the title block and finds the badges', () => {
    expect(stepsOf(document)).toHaveLength(1);
    expect([...mentionedRoles(document)]).toEqual(['brain']);
    expect([...mentionedParameters(document)]).toEqual(['thickness']);
    expect(hasSteps(document)).toBe(true);
    expect(hasSteps([document[0]])).toBe(false);
    expect(hasSteps(null)).toBe(false);
  });

  it('asks for the named roles, and the unnamed ones a run needs', () => {
    const roles = [role('brain'), role('slice', { direction: RoleDirection.Out, min: 1, max: null }), role('buffer', { min: 0 }), role('applied', { implicit: true, min: 0, max: null })];
    const asked = askedOf({ document, roles, parameters: [parameter('thickness'), parameter('temperature')] });
    expect(asked.named).toBe(true);
    expect(asked.roles.map((r) => r.key)).toEqual(['brain']);
    expect(asked.extra.map((r) => r.key)).toEqual(['slice']);
    expect(asked.parameters.map((p) => p.key)).toEqual(['thickness']);
  });

  it('asks for everything when the steps name nothing', () => {
    const roles = [role('brain'), role('applied', { implicit: true, min: 0, max: null })];
    const asked = askedOf({ document: [], roles, parameters: [parameter('t')] });
    expect(asked.named).toBe(false);
    expect(asked.roles.map((r) => r.key)).toEqual(['brain']);
    expect(asked.parameters).toHaveLength(1);
  });
});

describe('roles', () => {
  it('says what a role takes', () => {
    expect(roleSentence(role('m', { kinds: [kind('1', 'Mouse')] }))).toBe('one Mouse');
    expect(roleSentence(role('r', { categories: [KindCategory.Reagent], min: 0, max: null }))).toBe('any number of reagents');
    expect(roleSentence(role('s', { kinds: [kind('2', 'Slice')], min: 2, max: 4 }))).toBe('2 to 4 Slice');
    expect(roleSentence(role('x', { min: 1, max: null }))).toBe('one or more things');
  });

  it('keeps a picker to what a role admits', () => {
    expect(admittedVariables(role('m', { kinds: [kind('1', 'Mouse')] }))).toEqual({ kind: '1' });
    expect(admittedVariables(role('r', { categories: [KindCategory.Reagent] }))).toEqual({ category: [KindCategory.Reagent] });
    expect(admittedVariables(role('t', { tags: ['buffer'] }))).toEqual({ admittedBy: { kinds: [], categories: [], tags: ['buffer'] } });
    expect(admittedVariables(role('k', { kinds: [kind('1', 'A'), kind('2', 'B')] }))).toEqual({ admittedBy: { kinds: ['1', '2'] } });
    expect(admittedVariables(role('any'))).toEqual({});
  });

  it('tells what is still missing', () => {
    const roles = [role('brain'), role('slice', { min: 2, max: null })];
    expect(missingOf(roles, { brain: [{ type: 'existing', id: '1', name: 'B1' }] })).toEqual(['@slice: 2 or more things']);
  });
});

describe('recording', () => {
  it('builds participants: existing ones by id, new ones by kind', () => {
    expect(
      participantsOf({
        brain: [{ type: 'existing', id: '7', name: 'Brain 7' }],
        slice: [
          { type: 'new', name: ' S1 ', kind: '3', kindLabel: 'Slice' },
          { type: 'new', name: '', kind: '3', kindLabel: 'Slice' },
        ],
      }),
    ).toEqual([
      { role: 'brain', entity: '7' },
      { role: 'slice', kind: '3', name: 'S1' },
      { role: 'slice', kind: '3' },
    ]);
  });

  it('types the values noted', () => {
    const specs = [parameter('thickness'), parameter('count', ParameterType.Int), parameter('ok', ParameterType.Bool), parameter('who', ParameterType.String)];
    expect(parametersOf(specs, { thickness: '0,5', count: '3', ok: false, who: '' })).toEqual({ thickness: 0.5, count: 3, ok: false });
    expect(parameterProblem(parameter('t', ParameterType.Float, { min: 1 }), '0.5')).toBe('At least 1');
    expect(parameterProblem(parameter('n', ParameterType.Int), '1.5')).toBe('A whole number');
    expect(parameterProblem(parameter('n'), 'abc')).toBe('Not a number');
    expect(valueText(parameter('t', ParameterType.Float, { unit: 'µm' }), 300)).toBe('300 µm');
  });
});
