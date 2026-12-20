import { type Report, useMoreItem } from '@/components/navigation/moreItems';
import { useTalkAbout } from '@/lib/alpaka/chat/useTalkAbout';
import { App } from '@/lib/app/App';
import { type CallStructure, objectForRoute, structureLabel } from '@/lib/lovekit/call/structures';
import { usePageOnShow } from '@/lib/navigation';
import { usePathname } from 'expo-router';
import * as React from 'react';
import { toast } from 'sonner-native';

function TalkItem({ object, report }: { object: CallStructure; report: Report }) {
  const { title } = usePageOnShow();
  const { talk, opening, error } = useTalkAbout();

  React.useEffect(() => {
    if (error) toast.error(`Could not start a chat: ${error}`);
  }, [error]);

  // The page's own title when it has given one (a thread's subject), else
  // "Task 42": what the chat is named after.
  const label = title ?? structureLabel(object);
  useMoreItem(report, 'talk', 'Talk about this', opening, () => void talk({ ...object, label }));
  return null;
}

/**
 * "Talk about this" in the header's "…" menu, on pages that show an object —
 * orkestrator's Alpaka section of an object's menu. Not on a chat's own page,
 * or where the organization has no alpaka.
 */
export function TalkAboutItem({ report, pathname: of }: { report: Report; pathname?: string }) {
  const current = usePathname();
  // Search opens over the page: it names the page's path, not its own.
  const pathname = of ?? current;
  const alpaka = App.usePotentialService('alpaka');
  const object = React.useMemo(() => objectForRoute(pathname), [pathname]);
  if (!object || !alpaka || object.identifier === '@alpaka/room') return null;
  return <TalkItem object={object} report={report} />;
}
