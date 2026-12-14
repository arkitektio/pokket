import { MikroMissing } from '@/components/mikro/states';
import { CanvasVisibleContext } from '@/lib/gpu/FiberCanvas';
import { GetViewerSceneDocument, type GetViewerSceneQuery } from '@/lib/mikro/api/graphql';
import { useQuery } from '@/lib/mikro/funcs';
import { useIsFocused } from 'expo-router';
import * as React from 'react';
import { ImageViewer } from './ImageViewer';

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
  React.useEffect(() => onName?.(scene?.name ?? null), [onName, scene?.name]);
  if (!scene) return placeholder && !loading ? placeholder : <MikroMissing loading={loading} error={error} what="scene" />;
  if (!focused) return placeholder ?? null;
  return (
    <CanvasVisibleContext.Provider value={focused}>
      <ImageViewer scene={scene} compact={compact} placeholder={placeholder} />
    </CanvasVisibleContext.Provider>
  );
}
