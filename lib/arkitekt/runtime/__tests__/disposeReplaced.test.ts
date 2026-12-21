import {describe, expect, it, jest} from '@jest/globals';
import {disposeReplaced, instantiateConnection} from '../connection';

const service = () => ({client: {}, dispose: jest.fn()});

describe('a replaced connection', () => {
  it("closes the services it no longer carries, and leaves the ones it keeps open", () => {
    const rekuest = service();
    const mikro = service();
    const lok = service();
    const before = {serviceMap: {rekuest, mikro}, selfService: lok};
    // A failed check drops mikro: the others stay, by identity.
    const patched = {serviceMap: {rekuest}, selfService: lok};
    disposeReplaced(before, patched);
    expect(mikro.dispose).toHaveBeenCalledTimes(1);
    expect(rekuest.dispose).not.toHaveBeenCalled();
    expect(lok.dispose).not.toHaveBeenCalled();

    // Rebuilt whole, or signed out: every service of it goes.
    disposeReplaced(patched, undefined);
    expect(rekuest.dispose).toHaveBeenCalledTimes(1);
    expect(lok.dispose).toHaveBeenCalledTimes(1);
  });

  it('closes the rest when one will not close', () => {
    const broken = {client: {}, dispose: jest.fn(() => {
      throw new Error('stuck');
    })};
    const other = service();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    disposeReplaced({serviceMap: {broken, other}}, {serviceMap: {}});
    expect(other.dispose).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('a connection made again for the same login', () => {
  const alias = (host: string) => ({id: host, host, port: 80, ssl: false, challenge: 'ht'});
  const session = (mikro: string) =>
    ({
      endpoint: {},
      token: {access_token: 'a'},
      fakts: {self: {alias: alias('lok')}, instances: {}},
      aliasMap: {aliasMap: {rekuest: alias('rekuest'), mikro: alias(mikro)}},
    }) as never;
  const map = {rekuest: {builder: () => service()}, mikro: {builder: () => service()}} as never;
  const make = (mikro: string, router?: unknown, previous?: unknown) =>
    instantiateConnection(session(mikro), {} as never, map, (() => service()) as never, (() => undefined) as never, router as never, previous as never);

  it('keeps every client whose address did not change', () => {
    const first = make('mikro');
    const again = make('mikro', undefined, first);
    expect(again.serviceMap).toEqual(first.serviceMap);
    expect((again.serviceMap as Record<string, unknown>).rekuest).toBe((first.serviceMap as Record<string, unknown>).rekuest);
    expect(again.selfService).toBe(first.selfService);
  });

  it('makes a new one where the address, or its route through the mesh, moved', () => {
    const route = (port: number) => ({resolve: (a: {host: string}) => (a.host === 'rekuest' ? {...a, host: '127.0.0.1', port} : a)});
    const first = make('mikro', route(1));
    const again = make('elsewhere', route(2), first);
    expect((again.serviceMap as Record<string, unknown>).rekuest).not.toBe((first.serviceMap as Record<string, unknown>).rekuest);
    expect((again.serviceMap as Record<string, unknown>).mikro).not.toBe((first.serviceMap as Record<string, unknown>).mikro);
    expect(again.selfService).toBe(first.selfService);
  });
});
