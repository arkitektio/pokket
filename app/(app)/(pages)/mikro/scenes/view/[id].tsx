import { MikroScreen } from '@/components/mikro/states';
import { SceneView } from '@/lib/mikro/viewer/SceneView';
import { usePageTitle } from '@/lib/navigation';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as React from 'react';

/** A scene drawn on the phone: its intensity and annotation layers as one plane. */
export default function SceneViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = React.useState<string | null>(null);
  usePageTitle(name);
  return (
    <MikroScreen>
      <Stack.Screen options={{ title: name ?? 'Scene' }} />
      <SceneView id={id} onName={setName} />
    </MikroScreen>
  );
}
