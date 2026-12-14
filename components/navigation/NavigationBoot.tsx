import { App } from '@/lib/app/App';
import { isProvisionalProfileId } from '@/lib/arkitekt/fakts/profileStorageSchema';
import { resetTo, setBootedFor } from '@/lib/navigation';
import { useRootNavigationState } from 'expo-router';
import * as React from 'react';

/**
 * Starts the page view over at Home whenever another organization goes live:
 * pages and ids belong to one organization. Mounted before the link and share
 * gates, so its reset lands before they open anything.
 */
export function NavigationBoot() {
  const profileId = App.useActiveProfileId();
  const connected = App.useIsConnected();
  // Navigating before the root navigator is up throws.
  const mounted = !!useRootNavigationState()?.key;
  const booted = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!mounted || !profileId || !connected || booted.current === profileId) return;
    const previous = booted.current;
    booted.current = profileId;
    // A first sign-in runs under a provisional id until lok names the login:
    // the same organization, so its pages stay.
    if (!(previous && isProvisionalProfileId(previous))) resetTo('/');
    setBootedFor(profileId);
  }, [mounted, profileId, connected]);

  return null;
}
