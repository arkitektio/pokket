import { BlokSceneFillProvider, BlokSceneInertProvider } from '@/components/blok/catalog/scene/host';
import { MaterializedBlokRenderer } from '@/components/blok/MaterializedBlokRenderer';
import { CanvasVisibleContext } from '@/lib/gpu/FiberCanvas';
import { useMaterializedBlokQuery } from '@/lib/rekuest/api/graphql';
import { useIsFocused } from 'expo-router';
import * as React from 'react';
import { View } from 'react-native';

/**
 * The agent's own 3D view behind its page: its default scene blok alone, not
 * the room it stands in (that is the space page's). A backdrop: the fingers
 * scroll the page, so nothing in it can be turned or run from here.
 */
export function AgentSceneBackdrop({ id, height }: { id: string; height: number }) {
  const focused = useIsFocused();
  const { data } = useMaterializedBlokQuery({ variables: { id } });
  const materialized = data?.materializedBlok;
  if (!materialized) return null;
  return (
    <View pointerEvents="none" style={{ height }} className="absolute inset-x-0 top-0 overflow-hidden">
      <CanvasVisibleContext.Provider value={focused}>
        <BlokSceneFillProvider value>
          <BlokSceneInertProvider value>
            <MaterializedBlokRenderer materializedBlok={materialized} fill />
          </BlokSceneInertProvider>
        </BlokSceneFillProvider>
      </CanvasVisibleContext.Provider>
    </View>
  );
}
