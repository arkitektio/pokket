import { MikroMissing, MikroScreen } from '@/components/mikro/states';
import { CanvasVisibleContext } from '@/lib/gpu/FiberCanvas';
import { GetViewerSceneDocument, type GetViewerSceneQuery } from '@/lib/mikro/api/graphql';
import { useQuery } from '@/lib/mikro/funcs';
import { ImageViewer } from '@/lib/mikro/viewer/ImageViewer';
import { useTabTitle } from '@/lib/tabs/TabsProvider';
import { useIsFocused, useLocalSearchParams } from 'expo-router';

/** A scene drawn on the phone: its intensity layers as one plane. */
export default function SceneViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const focused = useIsFocused();
  const { data, loading, error } = useQuery<GetViewerSceneQuery>(GetViewerSceneDocument, {
    variables: { id },
    // A layer whose placement errors arrives as null rather than failing the scene.
    errorPolicy: 'all',
  });
  const scene = data?.scene;
  useTabTitle(scene ? scene.name : null);
  return (
    <MikroScreen>
      {scene ? (
        <CanvasVisibleContext.Provider value={focused}>
          <ImageViewer scene={scene} />
        </CanvasVisibleContext.Provider>
      ) : (
        <MikroMissing loading={loading} error={error} what="scene" />
      )}
    </MikroScreen>
  );
}
