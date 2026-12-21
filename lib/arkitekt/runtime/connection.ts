import { ActiveFakts, Alias } from "../fakts/faktsSchema";
import { StoredArkitektSession } from "../fakts/sessionStorageSchema";
import {
  AliasRouter,
  ConnectedContext,
  EnhancedManifest,
  GetToken,
  Service,
  ServiceBuilder,
  ServiceBuilderMap,
  ServiceDefinition,
} from "../types";
import { normalizeToken } from "./auth";

export type AliasMap = Record<string, Alias>;
export type ServiceMap = Record<string, Service>;

/** What each service's client was built against: where it is, and what it talks to. */
const targets = new WeakMap<object, string>();

/** Build a service, or keep `previous` when it was built against the very same target. */
const buildOrKeep = (
  previous: Service | undefined,
  alias: Alias,
  router: AliasRouter | undefined,
  build: (routed: Alias) => Service,
): Service => {
  const routed = router ? router.resolve(alias) : alias;
  const target = JSON.stringify([alias, routed]);
  if (previous && targets.get(previous) === target) return previous;
  const service = build(routed);
  targets.set(service, target);
  return service;
};

export const buildServiceMap = ({
  map,
  manifest,
  aliasMap,
  fakts,
  getToken,
  router,
  previous,
}: {
  map: ServiceBuilderMap;
  manifest: EnhancedManifest;
  aliasMap: AliasMap;
  fakts: ActiveFakts;
  getToken: GetToken;
  router?: AliasRouter;
  previous?: Partial<ServiceMap>;
}): ServiceMap => {
  const services: ServiceMap = {};

  Object.keys(map).forEach((key) => {
    const definition: ServiceDefinition = map[key];
    const alias = aliasMap[key];

    if (!alias) {
      return;
    }

    services[key] = buildOrKeep(previous?.[key], alias, router, (routed) =>
      definition.builder({
        manifest,
        // What the client talks to; the stored map keeps the fakts' own alias.
        alias: routed,
        origin: alias,
        fakts,
        getToken,
      }),
    );
  });

  return services;
};

/**
 * The services of a login, as clients. `previous`: this login's connection so
 * far, whose services are kept where nothing about their address changed.
 * A new client means an empty cache and, for rekuest, a closed session that
 * drops the calls in flight, so a check that finds all well must not make one.
 */
export const instantiateConnection = <
  T extends ServiceBuilderMap,
  S extends ServiceBuilder,
>(
  storedSession: StoredArkitektSession,
  manifest: EnhancedManifest,
  serviceBuilderMap: T,
  selfServiceBuilder: S,
  getToken: GetToken,
  router?: AliasRouter,
  previous?: { serviceMap: object; selfService: unknown },
): ConnectedContext<T, S> => {
  const token = normalizeToken(storedSession.token);
  const serviceMap = buildServiceMap({
    map: serviceBuilderMap,
    manifest,
    aliasMap: storedSession.aliasMap.aliasMap,
    fakts: storedSession.fakts,
    getToken,
    router,
    previous: previous?.serviceMap as Partial<ServiceMap> | undefined,
  }) as ConnectedContext<T, S>["serviceMap"];

  const selfAlias = storedSession.fakts.self.alias;
  const selfService = buildOrKeep(previous?.selfService as Service | undefined, selfAlias, router, (routed) =>
    selfServiceBuilder({
      manifest,
      alias: routed,
      origin: selfAlias,
      fakts: storedSession.fakts,
      getToken,
    }),
  );

  return {
    endpoint: storedSession.endpoint,
    fakts: storedSession.fakts,
    manifest,
    serviceMap,
    aliasMap: storedSession.aliasMap.aliasMap as ConnectedContext<T, S>["aliasMap"],
    serviceInstanceMap: storedSession.fakts.instances,
    serviceBuilderMap,
    selfService: selfService as ReturnType<S>,
    token,
  };
};

type HeldServices = { serviceMap?: Record<string, unknown>; selfService?: unknown } | undefined;

/**
 * Close what the services of a replaced connection hold open beyond their
 * clients (rekuest's session socket), for every service the new connection no
 * longer carries. A service kept by identity (a connection patched to drop one
 * service keeps the others) is left alone; one that will not close is logged.
 */
export const disposeReplaced = (previous: HeldServices, next: HeldServices) => {
  if (!previous || previous === next) return;
  const kept = new Set<unknown>([...Object.values(next?.serviceMap ?? {}), next?.selfService]);
  const services = [...Object.values(previous.serviceMap ?? {}), previous.selfService] as (Service | undefined)[];
  for (const service of services) {
    if (!service || kept.has(service)) continue;
    try {
      service.dispose?.();
    } catch (error) {
      console.warn("[ArkitektProvider] a service did not close:", error);
    }
  }
};
