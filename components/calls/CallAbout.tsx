import { type Report, useMoreItem } from '@/components/navigation/moreItems';
import { App } from '@/lib/app/App';
import { type CallStructure, structureForRoute } from '@/lib/lovekit/call/structures';
import { useStartCall } from '@/lib/lovekit/call/useStartCall';
import { usePageOnShow } from '@/lib/navigation';
import { usePathname } from 'expo-router';
import * as React from 'react';
import { toast } from 'sonner-native';

function CallItem({ structure, report }: { structure: CallStructure & { label: string }; report: Report }) {
  const { title } = usePageOnShow();
  const { start, starting, error } = useStartCall();

  React.useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  // The page's own title when it has given one (a thread's subject), else
  // "Task 42": what the call is named after.
  const label = title ?? structure.label;
  useMoreItem(report, 'call', 'Call about this', starting, () =>
    void start([{ identifier: structure.identifier, id: structure.object, label }]),
  );
  return null;
}

/**
 * "Call about this" in the header's "…" menu, on pages that show something a
 * call can be about — orkestrator's `CallAboutAction`. Not offered where the
 * organization has no lovekit or no media server.
 */
export function CallAboutItem({ report, pathname: of }: { report: Report; pathname?: string }) {
  const current = usePathname();
  // Search opens over the page: it names the page's path, not its own.
  const pathname = of ?? current;
  const lovekit = App.usePotentialService('lovekit');
  const livekit = App.usePotentialService('livekit');
  const structure = React.useMemo(() => structureForRoute(pathname), [pathname]);
  if (!structure || !lovekit || !livekit) return null;
  return <CallItem structure={structure} report={report} />;
}
