import { AcquiredFeed } from '@/components/mikro/AcquiredFeed';
import { MikroRow } from '@/components/mikro/MikroRow';
import { describeFolder } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { DockSpacer } from '@/components/navigation/DockSpacer';
import { HomeSection, ModuleHome } from '@/components/navigation/ModuleHome';
import { useMikroAcquiredQuery, useMikroHomeQuery } from '@/lib/mikro/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useToday } from '@/lib/useToday';
import * as React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

function Pinned({ query: { data } }: { query: ReturnType<typeof useMikroHomeQuery> }) {
  if (!data?.pinned.length) return null;
  return (
    <HomeSection title="Pinned folders" more="/mikro/folders">
      <View className="border-t border-border">
        {data.pinned.map((folder) => (
          <MikroRow key={folder.id} {...describeFolder(folder)} />
        ))}
      </View>
    </HomeSection>
  );
}

/**
 * Mikro's front door, about what the instruments acquired: the newest
 * acquisition big, Mikro's pages, then the rest by day, then pinned folders.
 */
function HomeContent() {
  const colors = useThemeColors();
  const acquired = useMikroAcquiredQuery({ fetchPolicy: 'cache-and-network' });
  const home = useMikroHomeQuery({ fetchPolicy: 'cache-and-network' });
  const [refreshing, setRefreshing] = React.useState(false);
  const today = useToday();
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([acquired.refetch(), home.refetch()]);
    } catch {
      // The error shows on the page.
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
    >
      <ModuleHome moduleKey="mikro" description="What your instruments acquired, newest first.">
        <AcquiredFeed query={acquired} today={today} filters />
        <Pinned query={home} />
      </ModuleHome>
      <DockSpacer />
    </ScrollView>
  );
}

export default function MikroScreenHome() {
  return (
    <MikroScreen>
      <HomeContent />
    </MikroScreen>
  );
}
