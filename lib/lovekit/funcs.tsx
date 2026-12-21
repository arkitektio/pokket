import { useService } from "../arkitekt/provider";
import { createServiceHooks } from "../arkitekt/serviceHooks";

export type { LazyQueryHookOptions, MutationHookOptions, QueryHookOptions, SubscriptionHookOptions } from "@apollo/client";

export const ServiceName = "lovekit";

export const { useMutation, useQuery, useSubscription, useLazyQuery } = createServiceHooks(() => useService(ServiceName));
