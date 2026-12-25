import {describe, expect, it} from '@jest/globals';
import type {RunDependencyFragment} from '../../api/graphql';
import {mustName, pinsSent, startingPins, togglePick, unfilled} from '../places';

const place = (key: string, more: Partial<RunDependencyFragment> = {}): RunDependencyFragment => ({
  id: key,
  key,
  optional: false,
  autoResolvable: false,
  singular: true,
  ...more,
});
const reader = place('reader', {autoResolvable: true});
const hands = place('hands');
const plate = place('plate', {thing: {label: 'plate'}});
const cameras = place('cameras', {singular: false, minViableInstances: 2, maxViableInstances: 3});

describe('who a workflow works with', () => {
  it('leaves to rekuest what it may, and asks for the rest', () => {
    const pins = startingPins([reader, hands]);
    expect(pins).toEqual([{key: 'reader', autoResolve: true, mappedAgents: []}]);
    expect(unfilled([reader, hands], pins)).toBe('Pick who is “hands” first.');
    expect(unfilled([plate], [])).toBe('Pick which thing is “plate” first.');
    expect(unfilled([place('extra', {optional: true})], [])).toBeNull();
  });

  it('swaps the one there is room for, and gives the place back when it is let go', () => {
    const picked = togglePick(startingPins([reader]), reader, '1');
    expect(picked).toEqual([{key: 'reader', autoResolve: false, mappedAgents: [{key: 'reader', agent: '1'}]}]);
    expect(togglePick(picked, reader, '2')[0].mappedAgents).toEqual([{key: 'reader', agent: '2'}]);
    expect(togglePick(picked, reader, '1')).toEqual(startingPins([reader]));
    expect(togglePick(togglePick([], hands, '1'), hands, '1')).toEqual([]);
  });

  it('takes as many as there is room for, and says when they are too few', () => {
    const one = togglePick([], cameras, '1');
    expect(unfilled([cameras], one)).toBe('“cameras” needs at least 2.');
    const all = ['2', '3', '4'].reduce((pins, agent) => togglePick(pins, cameras, agent), one);
    expect(all[0].mappedAgents.map(({agent}) => agent)).toEqual(['1', '2', '3']);
    expect(unfilled([cameras], all)).toBeNull();
  });

  it('sends only what this implementation asks for', () => {
    expect(pinsSent([], startingPins([reader]))).toBeUndefined();
    expect(pinsSent([hands], togglePick(startingPins([reader]), hands, '9'))).toEqual([
      {key: 'hands', autoResolve: false, mappedAgents: [{key: 'hands', agent: '9'}]},
    ]);
  });

  it('names an implementation only where rekuest could not choose', () => {
    const at = (id: string, dependencies: RunDependencyFragment[], active = true) => ({id, dependencies, agent: {active}});
    expect(mustName([at('a', [reader]), at('b', [hands])], false)).toBeUndefined();
    expect(mustName([at('a', [hands], false), at('b', [hands]), at('c', [hands])], false)?.id).toBe('b');
    expect(mustName([at('a', []), at('b', [], false)], true)?.id).toBe('a');
    expect(mustName([at('a', []), at('b', [])], true)).toBeUndefined();
    expect(mustName([], false)).toBeUndefined();
  });
});
