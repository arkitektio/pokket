import { MikroScreen } from '@/components/mikro/states';
import { SceneView } from '@/lib/mikro/viewer/SceneView';
import { useTabTitle } from '@/lib/tabs/TabsProvider';
import { useLocalSearchParams } from 'expo-router';
import * as React from 'react';

/** A scene drawn on the phone: its intensity and annotation layers as one plane. */
export default function SceneViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = React.useState<string | null>(null);
  useTabTitle(name);
  return (
    <MikroScreen>
      <SceneView id={id} onName={setName} />
    </MikroScreen>
  );
}
