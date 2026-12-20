import { ApolloClient } from "@apollo/client";
import { useArkitektStore } from "../arkitekt/hooks";

/**
 * A search widget names the service to ask as its `ward`. Like orkestrator's
 * `useConnectionWards`, every service of the live connection that speaks
 * GraphQL is a ward, by its key: a service pokket has no screens for (kabinet,
 * kraph, elektro…) still answers its searches.
 */
export const wardService = (ward: string | null | undefined): string | null => ward || null;

/** The client to run a ward's searches on, or undefined while that service is not connected. */
export const useWardClient = (ward: string | null | undefined): ApolloClient<any> | undefined =>
  useArkitektStore((state) => {
    const key = wardService(ward);
    const client = key ? state.connection?.serviceMap?.[key]?.client : undefined;
    return client instanceof ApolloClient ? (client as ApolloClient<any>) : undefined;
  });
