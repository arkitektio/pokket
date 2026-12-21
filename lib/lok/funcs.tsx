import { useSelfService } from "../arkitekt/hooks";
import { createServiceHooks } from "../arkitekt/serviceHooks";

export type { LazyQueryHookOptions, MutationHookOptions, QueryHookOptions, SubscriptionHookOptions } from "@apollo/client";

export const ServiceName = "lok";

export const { useMutation, useQuery, useSubscription, useLazyQuery } = createServiceHooks(useSelfService);
