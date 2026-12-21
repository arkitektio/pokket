import {
  type ApolloClient,
  type FetchResult,
  type MutationFunctionOptions,
  useLazyQuery as useApolloLazyQuery,
  useMutation as useApolloMutation,
  useQuery as useApolloQuery,
  useSubscription as useApolloSubscription,
} from "@apollo/client";
import type { DocumentNode } from "graphql";
import * as React from "react";
import { reportError } from "../debug/errorLog";

/** The operation's name, so a reported failure says which query or mutation it was. */
const operationName = (doc: DocumentNode): string => {
  for (const definition of doc.definitions) if (definition.kind === "OperationDefinition" && definition.name) return definition.name.value;
  return "anonymous";
};

const report = (doc: unknown, error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  reportError("graphql", `${operationName(doc as DocumentNode)} failed: ${message}`, error instanceof Error ? error.stack : undefined);
};

type Execute = (options?: MutationFunctionOptions) => Promise<FetchResult>;

/**
 * Apollo's hooks against one service's client: what the generated hooks of
 * `lib/<service>/api/graphql.ts` import from `lib/<service>/funcs`.
 *
 * A mutation that fails REJECTS: whoever ran it says so in its own words, and
 * must not go on as if it had worked. So no `onError` is ever given to
 * Apollo here: with one, it resolves, and "Revoked" showed on a mandate that
 * still stood. Failures go to the error log (Settings) besides.
 */
export const createServiceHooks = (useServiceClient: () => { client: unknown }) => {
  const useClient = () => useServiceClient().client as ApolloClient<object>;

  const useMutation = ((doc, options) => {
    const [run, result] = useApolloMutation(doc, { ...options, client: useClient() });
    const execute = React.useCallback<Execute>(
      async (given) => {
        try {
          return await (run as unknown as Execute)(given);
        } catch (error) {
          report(doc, error);
          throw error;
        }
      },
      [run, doc],
    );
    return [execute, result];
  }) as typeof useApolloMutation;

  const useQuery = ((doc, options) =>
    useApolloQuery(doc, {
      ...options,
      client: useClient(),
      onError: (error) => {
        report(doc, error);
        options?.onError?.(error);
      },
    })) as typeof useApolloQuery;

  const useSubscription = ((doc, options) => useApolloSubscription(doc, { ...options, client: useClient() })) as typeof useApolloSubscription;

  const useLazyQuery = ((doc, options) => useApolloLazyQuery(doc, { ...options, client: useClient() })) as typeof useApolloLazyQuery;

  return { useMutation, useQuery, useSubscription, useLazyQuery };
};
