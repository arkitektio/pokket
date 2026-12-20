import {describe, expect, it} from '@jest/globals';
import {argsPlaced, argsShown, argsSingled, blokStarts} from '../assignBloks';

const tree = (children: unknown[]) => [{id: 'root', component: 'Blok', props: [{key: 'kind', static_value: 'assign'}], children}];
const ALL = ['image', 'exposure', 'gain', 'offset'];

describe("what an assign blok places", () => {
  it('is nothing without args or arg', () => {
    expect([...argsPlaced(tree([{id: 't', component: 'div'}]), ALL)]).toEqual([]);
  });
  it('is one argument for arg, and every other for args', () => {
    const blok = tree([
      {id: 'one', component: 'arg', props: [{key: 'key', static_value: 'exposure'}]},
      {id: 'rest', component: 'args', props: [{key: 'omit', static_value: 'gain offset'}]},
    ]);
    expect([...argsSingled(blok)]).toEqual(['exposure']);
    expect([...argsPlaced(blok, ALL)].sort()).toEqual(['exposure', 'image']);
  });
  it('is everything when the narrowing is computed', () => {
    const blok = tree([{id: 'rest', component: 'args', props: [{key: 'only', value_path: 'locals.keys'}]}]);
    expect([...argsPlaced(blok, ALL)].sort()).toEqual([...ALL].sort());
  });
});

describe('what args draws', () => {
  it('is narrowed, without the ones placed one by one', () => {
    expect(argsShown(ALL, new Set(['exposure']), {omit: ['gain']})).toEqual(['image', 'offset']);
    expect(argsShown(ALL, new Set(), {only: ['gain', 'image']})).toEqual(['image', 'gain']);
  });
});

describe('whether a blok starts the run itself', () => {
  it('is so for assign.start anywhere, or no chrome', () => {
    const button = {id: 'go', component: 'Button', props: [{key: 'onClick', util_call: {operation: 'assign.start', arguments: []}}]};
    expect(blokStarts(tree([{id: 'row', component: 'div', children: [button]}]))).toBe(true);
    expect(blokStarts([{id: 'root', component: 'Blok', props: [{key: 'chrome', static_value: 'none'}], children: []}])).toBe(true);
  });
  it('is not otherwise', () => {
    expect(blokStarts(tree([{id: 'rest', component: 'args'}]))).toBe(false);
  });
});
