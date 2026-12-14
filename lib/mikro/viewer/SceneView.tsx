import { MikroMissing } from '@/components/mikro/states';
import { CanvasVisibleContext } from '@/lib/gpu/FiberCanvas';
import {
  GetViewerChannelLensesDocument,
  GetViewerSceneDocument,
  type GetViewerChannelLensesQuery,
  type GetViewerSceneQuery,
  type ViewerChannelLensFragment,
} from '@/lib/mikro/api/graphql';
import { useQuery } from '@/lib/mikro/funcs';
import { useIsFocused } from 'expo-router';
import * as React from 'react';
import { ImageViewer } from './ImageViewer';
import { channelLensIds } from './model';

/**
 * A scene by id, drawn while its screen is focused (one viewer at a time
 * holds textures). `placeholder` stands in when nothing can be drawn.
 */
export function SceneView({
  id,
  compact = false,
  placeholder,
  onName,
}: {
  id: string;
  compact?: boolean;
  placeholder?: React.ReactNode;
  onName?: (name: string | null) => void;
}) {
  const focused = useIsFocused();
  const { data, loading, error } = useQuery<GetViewerSceneQuery>(GetViewerSceneDocument, {
    variables: { id },
    // A layer whose placement errors arrives as null rather than failing the scene.
    errorPolicy: 'all',
  });
  const scene = data?.scene;
  // Image layers name their channels' lenses by id: fetched before drawing.
  const ids = React.useMemo(() => (scene ? channelLensIds(scene) : []), [scene]);
  const lenses = useQuery<GetViewerChannelLensesQuery>(GetViewerChannelLensesDocument, {
    variables: { ids },
    skip: ids.length === 0,
    errorPolicy: 'all',
  });
  const channels = React.useMemo(
    () =>
      new Map(
        (lenses.data?.lenses ?? [])
          .filter((lens): lens is ViewerChannelLensFragment & { __typename: 'ArrayLens' } => lens.__typename === 'ArrayLens')
          .map(lens => [lens.id, lens]),
      ),
    [lenses.data],
  );
  React.useEffect(() => onName?.(scene?.name ?? null), [onName, scene?.name]);
  if (ids.length && lenses.loading) return <MikroMissing loading what="scene" />;
  if (!scene) return placeholder && !loading ? placeholder : <MikroMissing loading={loading} error={error} what="scene" />;
  if (!focused) return placeholder ?? null;
  return (
    <CanvasVisibleContext.Provider value={focused}>
      <ImageViewer scene={scene} channels={channels} compact={compact} placeholder={placeholder} />
    </CanvasVisibleContext.Provider>
  );
}
