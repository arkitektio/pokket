import type { ApolloClient } from "@apollo/client";
import * as React from "react";
import { useService } from "@/lib/arkitekt/hooks";
import { useDatalayer } from "@/lib/datalayer/useDatalayer";
import { mediaUrl, signedMediaUrl } from "./access";

export const useMikroClient = (): ApolloClient<any> => useService("mikro").client as ApolloClient<any>;

/**
 * The url of a media object, or null while it is being signed, when there is
 * no object, or when the deployment has no datalayer. Callers draw their
 * fallback for null.
 */
export const useMediaUrl = (media: { key: string } | null | undefined): string | null => {
  const client = useMikroClient();
  const datalayer = useDatalayer();
  const key = media?.key;
  // Signed before: there at once, without drawing the fallback first.
  const known = key && datalayer ? signedMediaUrl({ key }, client, datalayer) : null;
  // Kept with the object it is for, so a tile reused for another picture never shows the last one.
  const [signed, setSigned] = React.useState<{ key: string; url: string } | null>(null);

  React.useEffect(() => {
    if (!key || !datalayer || known) return;
    let live = true;
    mediaUrl({ key }, client, datalayer)
      .then((url) => live && setSigned({ key, url }))
      .catch((e) => console.warn("[mikro] could not sign a media url", e));
    return () => {
      live = false;
    };
  }, [key, client, datalayer, known]);

  return known ?? (signed && signed.key === key && datalayer ? signed.url : null);
};
