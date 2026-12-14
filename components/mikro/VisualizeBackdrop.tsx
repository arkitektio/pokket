import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import {
  AutoVisualizeDocument,
  type AutoVisualizeMutation,
  GetVisualizationOptionsDocument,
  type GetVisualizationOptionsQuery,
  VisualizationKind,
} from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { useMutation, useQuery } from '@/lib/mikro/funcs';
import { router } from 'expo-router';
import { Eye } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';

const NOUN: Record<VisualizationKind, string> = {
  [VisualizationKind.Chart]: 'chart',
  [VisualizationKind.Grid]: 'grid',
  [VisualizationKind.Scene]: 'scene',
};

/**
 * Where a dataset's scene would be when it has none, as orkestrator's
 * backdrop: what it is, what visualizing makes (the server's choice), and
 * the button. A scene appears in place once the dataset is fetched again; a
 * chart opens its page; a grid is the desktop's to show.
 */
export function VisualizeBackdrop({ lens, title, detail }: { lens: string | null | undefined; title: string; detail: string }) {
  const colors = useThemeColors();
  const [made, setMade] = React.useState<string | null>(null);
  const { data } = useQuery<GetVisualizationOptionsQuery>(GetVisualizationOptionsDocument, {
    variables: { lens: lens as string },
    skip: !lens,
  });
  const options = data?.visualizationOptions ?? [];
  const chosen = options.find((option) => option.chosen);
  const own = options.find((option) => option.own);
  const [visualize, { loading }] = useMutation<AutoVisualizeMutation>(AutoVisualizeDocument, {
    // Awaited, so the page holds the new scene when the button lets go.
    refetchQueries: ['GetArrayDataset'],
    awaitRefetchQueries: true,
    onCompleted: ({ autoVisualize }) => {
      if (autoVisualize.__typename === 'Chart') router.push(mikroRoute.chart(autoVisualize.id) as never);
      else if (autoVisualize.__typename === 'Grid') setMade(`Made the grid “${autoVisualize.name}”; grids are shown on the desktop.`);
    },
  });

  const sentence = !chosen
    ? (own?.reason ?? 'Not rendered in any scene yet. A scene composes it into a world, which is what the viewer draws.')
    : chosen.kind === VisualizationKind.Scene && chosen.own
      ? 'Not rendered in any scene yet. A scene composes it into a world, which is what the viewer draws.'
      : `It is not shown anywhere yet. Visualizing draws it as a ${NOUN[chosen.kind!]}${chosen.own ? '' : `, in ${chosen.world.name}`}.`;
  const nothing = options.length > 0 && !chosen;

  return (
    <View className="items-center gap-3 border-b border-border px-6 py-8">
      <Text className="text-center text-lg font-semibold">{title}</Text>
      <Text className="text-center font-mono text-xs text-muted-foreground">{detail}</Text>
      <Text className="text-center text-sm text-muted-foreground">{made ?? sentence}</Text>
      {lens ? (
        <Button
          disabled={loading || nothing}
          onPress={() => void visualize({ variables: { input: { lens } } }).catch(() => undefined)}
          className="flex-row gap-2"
        >
          <Eye size={16} color={colors.primaryForeground} />
          <Text>{loading ? 'Visualizing…' : chosen?.kind ? `Visualize as ${NOUN[chosen.kind]}` : 'Visualize'}</Text>
        </Button>
      ) : null}
    </View>
  );
}
