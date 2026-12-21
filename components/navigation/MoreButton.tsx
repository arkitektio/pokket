import { RunOnItem } from '@/components/actions/RunOn';
import { TalkAboutItem } from '@/components/alpaka/TalkAbout';
import { CallAboutItem } from '@/components/calls/CallAbout';
import { useShareLink } from '@/lib/deeplink/useShareLink';
import { pathOf } from '@/lib/modules/catalog';
import { usePageOnShow } from '@/lib/navigation';
import { usePageContextOf } from '@/lib/pageContext';
import { usePinHomeLink } from '@/lib/widgets/usePinHomeLink';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Ellipsis } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { ActionSheet } from './ActionSheet';
import { type MoreItem, type Report, useMoreItem } from './moreItems';

/** "Share link": the page on show, through the organization's front door. */
function ShareItem({ report }: { report: Report }) {
  const { route } = usePageOnShow();
  const { share } = useShareLink(route);
  useMoreItem(report, 'share', 'Share link', false, share);
  return null;
}

/** "Add to home screen": a widget that opens the page on show (Android, where the launcher lets apps place one). */
function HomeScreenItem({ report }: { report: Report }) {
  const { route, title } = usePageOnShow();
  // Kept under the page's path; the route has its query too (a filter, a date).
  const page = usePageContextOf(pathOf(route));
  const pin = usePinHomeLink();
  if (!pin) return null;
  return <HomeScreenEntry report={report} run={() => pin({ route, kind: page?.kind, title: page?.title ?? title })} />;
}

function HomeScreenEntry({ report, run }: { report: Report; run: () => void }) {
  useMoreItem(report, 'widget', 'Add to home screen', false, run);
  return null;
}

const ORDER = ['run', 'call', 'talk', 'share', 'widget'];

/** An entry runs once the menu's Modal is gone: iOS presents one sheet at a time (share, the run picker). */
const AFTER_MENU_MS = 400;

/**
 * The entries that apply to a page (run an action on it, call or chat about
 * it, share a link): `mounts` must be rendered for them to report themselves;
 * `shown` is what reported, in menu order. `pathname`: the page's, when it is
 * not the one rendering (search, over it).
 */
export function useMoreItems(pathname?: string) {
  const [items, setItems] = React.useState<Record<string, MoreItem>>({});
  const report = React.useCallback<Report>((key, item) => {
    setItems((prev) => {
      const had = prev[key];
      if (!item) {
        if (!had) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (had && had.label === item.label && had.busy === item.busy && had.run === item.run) return prev;
      return { ...prev, [key]: item };
    });
  }, []);
  const shown = ORDER.flatMap((key) => (items[key] ? [{ key, ...items[key] }] : []));
  const mounts = (
    <>
      <RunOnItem report={report} pathname={pathname} />
      <CallAboutItem report={report} pathname={pathname} />
      <TalkAboutItem report={report} pathname={pathname} />
      <ShareItem report={report} />
      <HomeScreenItem report={report} />
    </>
  );
  return { mounts, shown };
}

/**
 * What can be done about the page on show, behind one "…" in the header:
 * run an action on it, call or chat about it, share a link. Each entry is
 * mounted only where it applies and reports itself; the icon spins while one
 * is starting.
 */
export function MoreButton({
  variant = 'header',
  empty = null,
}: {
  /** `dock`: a square button of the dock's size, instead of a header icon. */
  variant?: 'header' | 'dock';
  /** Shown in its place while the page offers nothing. */
  empty?: React.ReactNode;
} = {}) {
  const colors = useThemeColors();
  const { mounts, shown } = useMoreItems();
  const [open, setOpen] = React.useState(false);
  const busy = shown.some((item) => item.busy);

  return (
    <>
      {mounts}
      {shown.length ? (
        <Pressable
          onPress={() => setOpen(true)}
          disabled={busy}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="More"
          className={
            variant === 'dock'
              ? 'h-12 w-12 items-center justify-center rounded-2xl active:bg-muted'
              : 'ml-3 active:opacity-70'
          }
        >
          {busy ? <ActivityIndicator size="small" color={colors.foreground} /> : <Ellipsis size={22} color={colors.foreground} />}
        </Pressable>
      ) : (
        empty
      )}
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        options={shown.map((item) => ({ label: item.label, disabled: item.busy, onPress: () => setTimeout(item.run, AFTER_MENU_MS) }))}
      />
    </>
  );
}
