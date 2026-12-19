import { Dock } from '@/components/navigation/Dock';
import { runPendingNavigation } from '@/lib/navigation';
import { Slot, useNavigation } from 'expo-router';
import * as React from 'react';
import { View } from 'react-native';

/**
 * The app's frame: one page view, the dock under it. The dock takes the
 * sidebar's place — search, the place on show, and what can be done about
 * the page — and search grows out of it to switch places.
 */
export default function AppFrame() {
  const navigation = useNavigation();
  // Where search's picks are carried out: here the page view has focus, so
  // a navigation lands in it, not in the root stack beside the app.
  React.useEffect(() => navigation.addListener('focus', runPendingNavigation), [navigation]);

  return (
    <View className="flex-1 bg-background">
      <View className="flex-1">
        <Slot />
      </View>
      <Dock />
    </View>
  );
}
