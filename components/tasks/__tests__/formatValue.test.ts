import { describe, expect, it } from "@jest/globals";
import { formatValue, structureOf, variantFor } from "../formatValue";

describe("formatValue", () => {
  it("shows plain values as they are", () => {
    expect(formatValue("hello")).toBe("hello");
    expect(formatValue(3)).toBe("3");
    expect(formatValue([1, 2])).toBe("1, 2");
    expect(formatValue(null)).toBe("—");
  });

  it("sums up a dict without JSON outside debug mode", () => {
    expect(formatValue({ a: 1, b: "x" })).toBe("a: 1 · b: x");
    expect(formatValue({ a: 1, b: 2, c: 3, d: 4 })).toBe("a: 1 · b: 2 · c: 3 · +1");
    expect(formatValue({ nested: { x: 1 } })).toBe("1 field");
    expect(formatValue([{ x: 1 }, { x: 2 }])).toBe("2 items");
  });

  it("shows JSON in debug mode", () => {
    expect(formatValue({ a: 1 }, undefined, true)).toBe('{\n "a": 1\n}');
  });
});

describe('the variant of a union a value is', () => {
  const union = {
    key: 'u',
    kind: 'UNION' as any,
    children: [
      { key: '0', kind: 'STRUCTURE' as any, identifier: '@mikro/lens' },
      { key: '1', kind: 'INT' as any },
      { key: '2', kind: 'LIST' as any },
      { key: '3', kind: 'STRING' as any },
    ],
  };
  it('is a structure by its identifier', () => {
    expect(variantFor(union, { __identifier: '@mikro/lens', object: '3' })?.key).toBe('0');
  });
  it('is anything else by its shape, before a structure', () => {
    expect(variantFor(union, 4)?.key).toBe('1');
    expect(variantFor(union, [1])?.key).toBe('2');
    expect(variantFor(union, 'x')?.key).toBe('3');
    expect(variantFor(union, true)).toBeUndefined();
  });
});

describe('the structure a value names', () => {
  it('is a wrapped one whatever its id', () => {
    expect(structureOf({ __identifier: '@x/y', object: 'abc' })).toEqual({ identifier: '@x/y', id: 'abc' });
  });
  it('is a bare id on a structure or memory structure port', () => {
    expect(structureOf('5', { key: 'p', kind: 'MEMORY_STRUCTURE' as any, identifier: '@a/b' })).toEqual({ identifier: '@a/b', id: '5' });
    expect(structureOf(5, { key: 'p', kind: 'STRUCTURE' as any, identifier: '@a/b' })).toEqual({ identifier: '@a/b', id: '5' });
  });
  it('is nothing for anything else', () => {
    expect(structureOf('5', { key: 'p', kind: 'STRING' as any })).toBeNull();
    expect(structureOf({ a: 1 })).toBeNull();
  });
});
