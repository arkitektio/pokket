import { ApolloClient, ApolloLink, gql, InMemoryCache, Observable } from '@apollo/client';
import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create } from 'react-test-renderer';
import { createServiceHooks } from '../serviceHooks';

const mockReport = jest.fn();
jest.mock('../../debug/errorLog', () => ({ reportError: (...args: unknown[]) => mockReport(...args) }));

const Revoke = gql`
  mutation Revoke {
    revoke
  }
`;

describe("a service's mutation", () => {
  it('rejects when the server refuses, so nobody takes it for done', async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(() => new Observable((observer) => observer.error(new Error('refused')))),
    });
    const { useMutation } = createServiceHooks(() => ({ client }));
    let revoke!: () => Promise<unknown>;
    function Page() {
      const [run] = useMutation(Revoke);
      React.useEffect(() => {
        revoke = run;
      });
      return null;
    }
    act(() => void create(<Page />));
    const done = jest.fn();
    const failed = jest.fn();
    await act(async () => {
      await revoke().then(done, failed);
    });
    expect(done).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(mockReport).toHaveBeenCalledWith('graphql', expect.stringContaining('Revoke failed'), expect.anything());
  });
});
