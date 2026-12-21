import { DockSpacer } from '@/components/navigation/DockSpacer';
import { ElektroScreen } from '@/components/elektro/states';
import { describeElektroDataset, describeExperiment, describeNeuronModel } from '@/components/elektro/rows';
import { MikroRow } from '@/components/mikro/MikroRow';
import { HomeEmpty, HomeError, HomeLoading, HomeSection, ModuleHome } from '@/components/navigation/ModuleHome';
import { useElektroHomeQuery } from '@/lib/elektro/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

function Rows({ children }: { children: React.ReactNode }) {
  return <View className="border-t border-border">{children}</View>;
}

/**
 * What is new in elektro, under its pages: the newest datasets, neuron
 * models and experiments — orkestrator's elektro home. Each title opens its full page.
 */
function Recent({ query: { data, loading, error, refetch } }: { query: ReturnType<typeof useElektroHomeQuery> }) {
  if (!data) {
    if (loading) return <HomeLoading />;
    return <HomeError what="elektro" error={error ?? { message: 'No answer from elektro.' }} onRetry={() => void refetch()} />;
  }
  if (!data.arrayDatasets.length && !data.neuronModels.length && !data.experiments.length) {
    return (
      <HomeEmpty title="Nothing recorded or modelled yet">
        Upload recordings or build a neuron model on the desktop and it shows up here.
      </HomeEmpty>
    );
  }

  return (
    <>
      {data.arrayDatasets.length ? (
        <HomeSection title="Recent datasets" more="/elektro/arraydatasets">
          <Rows>
            {data.arrayDatasets.map((dataset) => (
              <MikroRow key={dataset.id} {...describeElektroDataset(dataset)} />
            ))}
          </Rows>
        </HomeSection>
      ) : null}
      {data.neuronModels.length ? (
        <HomeSection title="Recent neuron models" more="/elektro/neuronmodels">
          <Rows>
            {data.neuronModels.map((model) => (
              <MikroRow key={model.id} {...describeNeuronModel(model)} />
            ))}
          </Rows>
        </HomeSection>
      ) : null}
      {data.experiments.length ? (
        <HomeSection title="Recent experiments" more="/elektro/experiments">
          <Rows>
            {data.experiments.map((experiment) => (
              <MikroRow key={experiment.id} {...describeExperiment(experiment)} />
            ))}
          </Rows>
        </HomeSection>
      ) : null}
    </>
  );
}

/** Elektro's front door: where to go, then what is new. */
function HomeContent() {
  const colors = useThemeColors();
  const query = useElektroHomeQuery({ fetchPolicy: 'cache-and-network' });
  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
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
      <ModuleHome moduleKey="elektro">
        <Recent query={query} />
      </ModuleHome>
      <DockSpacer />
    </ScrollView>
  );
}

export default function ElektroHomeScreen() {
  return (
    <ElektroScreen>
      <HomeContent />
    </ElektroScreen>
  );
}
