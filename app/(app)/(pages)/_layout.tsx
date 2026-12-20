import { ExitGuard } from '@/components/navigation/ExitGuard';
import { CloseButton } from '@/components/navigation/HeaderButtons';
import { MoreButton } from '@/components/navigation/MoreButton';
import { PageHeader } from '@/components/navigation/PageHeader';
import { mikroRoute } from '@/lib/mikro/format';
import { routeOf } from '@/lib/modules/catalog';
import { setPageOnShow } from '@/lib/navigation';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { type NativeStackHeaderProps } from 'expo-router/native-stack';
import * as React from 'react';

/** Tells navigation the route on show. Its own component, so that the page
 * Stack does not re-render (and recompute every screen's options) on each
 * navigation — only this does. */
function PageSync() {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const route = React.useMemo(() => routeOf(pathname, params), [pathname, params]);
  React.useEffect(() => setPageOnShow(route), [route]);
  return null;
}

/**
 * Pages the sidebar and search switch between, by screen name. The rest of
 * the stack is details pushed over one.
 */
const PAGES: Record<string, string> = {
  index: 'Home',
  notifications: 'Notifications',
  'mail/index': 'Mail',
  'bank/index': 'Bank',
  'tasks/index': 'Tasks',
  'actions/index': 'Actions',
  'agents/index': 'Agents',
  'bloks/index': 'Bloks',
  'spaces/index': 'Spaces',
  streams: 'Streams',
  'calls/index': 'Calls',
  'alpaka/index': 'Chat',
  'mikro/index': 'Mikro',
  'mikro/arraydatasets/index': 'Datasets',
  'mikro/lenses/index': 'Lenses',
  'mikro/folders/index': 'Folders',
  'mikro/files/index': 'Files',
  'mikro/scenes/index': 'Scenes',
  'mikro/tabledatasets/index': 'Tables',
  'mikro/charts/index': 'Charts',
  'mikro/annotations/index': 'Annotations',
  'mikro/entities/index': 'Entities',
  'mikro/entitykinds/index': 'Kinds',
  lokate: 'Lokate',
  phone: 'Phone',
  'wifi/index': 'Wi-Fi',
  provision: 'Provision',
  mesh: 'Mesh',
  'timeline/index': 'Timeline',
  settings: 'Settings',
  debug: 'Debug',
};

/**
 * A header in Home's look (`PageHeader`): the brand's light, the crumbs of
 * the way here, the page's name and, once there is something to go back to,
 * back. Search, the place and "…" are in the dock (`components/navigation/Dock`).
 */
// Stable across renders, so the Stack never sees new option factories.
const screenOptions = () => ({
  // On iOS 26 and later a header is otherwise see-through, with the page under it.
  headerTransparent: false,
  header: (props: NativeStackHeaderProps) => <PageHeader {...props} />,
});

/**
 * As in orkestrator, switching pages is instant: no slide-in, which only made
 * a tap in the sidebar feel slow. Details pushed over a page keep their
 * animation.
 */
const page = (title: string) => ({ title, animation: 'none' as const });

/**
 * The one page view. Choosing a place (the sidebar, search, a link from
 * outside) starts its history over; what is opened from there is pushed, and
 * back walks only that. A full-screen viewer comes up from below, closed by
 * its X rather than walked back through.
 */
export default function PagesLayout() {
  return (
    <>
      <PageSync />
      <ExitGuard />
      <Stack screenOptions={screenOptions}>
        {Object.entries(PAGES).map(([name, title]) => (
          <Stack.Screen key={name} name={name} options={name === 'index' ? { ...page(title), headerShown: false } : page(title)} />
        ))}
        <Stack.Screen name="mail/thread/[id]" options={{ title: '' }} />
        <Stack.Screen name="bank/transaction/[id]" options={{ title: 'Transaction' }} />
        <Stack.Screen name="tasks/[id]" options={{ title: 'Task' }} />
        <Stack.Screen name="actions/[id]" options={{ title: 'Action' }} />
        <Stack.Screen name="agents/[id]" options={{ title: 'Agent' }} />
        <Stack.Screen name="implementations/[id]" options={{ title: 'Action' }} />
        <Stack.Screen name="bloks/[id]" options={{ title: 'Blok' }} />
        <Stack.Screen name="spaces/[id]" options={{ title: 'Space' }} />
        <Stack.Screen name="calls/[id]" options={{ title: 'Call' }} />
        <Stack.Screen name="alpaka/rooms/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="mikro/arraydatasets/[id]" options={{ title: 'Dataset' }} />
        <Stack.Screen name="mikro/lenses/[id]" options={{ title: 'Lens' }} />
        <Stack.Screen name="mikro/folders/[id]" options={{ title: 'Folder' }} />
        <Stack.Screen name="mikro/files/[id]" options={{ title: 'File' }} />
        <Stack.Screen name="mikro/scenes/[id]" options={{ title: 'Scene' }} />
        <Stack.Screen
          name="mikro/scenes/view/[id]"
          options={({ route }) => ({
            title: 'Scene',
            // Not iOS's sheet: its swipe down would fight the viewer's pan.
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
            headerLeft: () => <CloseButton fallback={mikroRoute.scene((route.params as { id: string }).id)} />,
            // No search: on iOS it would open behind the viewer.
            headerRight: () => <MoreButton />,
          })}
        />
        <Stack.Screen name="mikro/tabledatasets/[id]" options={{ title: 'Table' }} />
        <Stack.Screen name="mikro/charts/[id]" options={{ title: 'Chart' }} />
        <Stack.Screen name="mikro/annotations/[id]" options={{ title: 'Annotation' }} />
        <Stack.Screen name="mikro/entities/[id]" options={{ title: 'Entity' }} />
        <Stack.Screen name="mikro/entitykinds/[id]" options={{ title: 'Kind' }} />
        {/* The graph pans under the finger: no swipe back over it. */}
        <Stack.Screen name="mikro/entitygraph/[kind]/[id]" options={{ title: 'Graph', gestureEnabled: false }} />
        <Stack.Screen name="stream/start" options={{ title: 'Stream This Camera' }} />
        <Stack.Screen name="stream/[id]" options={{ title: 'Stream' }} />
        <Stack.Screen name="wifi/eduroam" options={{ title: 'Eduroam' }} />
        <Stack.Screen name="wifi/standard" options={{ title: 'Standard Wi-Fi' }} />
        <Stack.Screen name="timeline/place/[id]" options={{ title: 'Place' }} />
        <Stack.Screen name="not-here" options={{ title: 'Not on the phone' }} />
      </Stack>
    </>
  );
}
