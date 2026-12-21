import * as React from "react";
import type { Alias } from "../arkitekt/fakts/faktsSchema";
import { App } from "../app/App";
import { baseFromLokAlias, coordinationBase, resolveLokMedia } from "./mediaPaths";

/**
 * Resolves lok media paths for this connection: through the address lok is
 * reached at (on the mesh too), else the sign-in's own server.
 */
export const useLokResolve = () => {
  const connection = App.useConnection();
  // lok is the connection's own service: reached at its alias, kept beside the others.
  const alias = (connection?.selfService as { alias?: Alias } | undefined)?.alias ?? (connection?.aliasMap as Record<string, Alias | undefined> | undefined)?.lok;
  const endpoint = connection?.endpoint?.base_url;
  const base = React.useMemo(() => {
    try {
      if (alias) return baseFromLokAlias(alias);
      return endpoint ? coordinationBase(endpoint) : null;
    } catch {
      return null;
    }
  }, [alias, endpoint]);
  return React.useCallback((key: string | null | undefined) => resolveLokMedia(base, key), [base]);
};
