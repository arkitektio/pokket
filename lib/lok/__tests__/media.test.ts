import { describe, expect, it } from '@jest/globals';
import { baseFromLokAlias, coordinationBase, resolveLokMedia } from '../mediaPaths';

describe("lok's media", () => {
  it('finds the server from the fakts route, behind a prefix too', () => {
    expect(coordinationBase('https://go.test/lok/f/')).toBe('https://go.test');
    expect(coordinationBase('https://host.test/lab/lok/f')).toBe('https://host.test/lab');
  });

  it('finds the server from the address lok is reached at', () => {
    expect(baseFromLokAlias({ host: 'lab.local', port: 8080, ssl: false, path: 'lok' } as never)).toBe('http://lab.local:8080');
    expect(baseFromLokAlias({ host: 'go.test', ssl: true, path: 'prefix/lok' } as never)).toBe('https://go.test/prefix');
  });

  it('puts the server in front of a signed path, and leaves full urls alone', () => {
    expect(resolveLokMedia('https://go.test', '/media/avatars/a.png?X-Amz-Signature=1')).toBe('https://go.test/media/avatars/a.png?X-Amz-Signature=1');
    expect(resolveLokMedia('https://go.test', 'media/a.png')).toBe('https://go.test/media/a.png');
    expect(resolveLokMedia(null, 'https://cdn.test/a.png')).toBe('https://cdn.test/a.png');
    expect(resolveLokMedia(null, 'data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
    expect(resolveLokMedia(null, '/media/a.png')).toBeNull();
    expect(resolveLokMedia('https://go.test', null)).toBeNull();
  });
});
