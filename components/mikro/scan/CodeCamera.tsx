import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { selectHaptic } from '@/lib/motion';
import { type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { Flashlight, FlashlightOff, ZoomIn, ZoomOut } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, View } from 'react-native';

/** Data Matrix (ECC 200) on tubes, QR codes, and the barcodes labels and boxes carry. */
const TYPES: BarcodeType[] = ['datamatrix', 'qr', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'upc_a', 'itf14', 'pdf417', 'aztec'];

/** How far it zooms in for a small code, of what the camera can. */
const ZOOM = Platform.OS === 'ios' ? 0.02 : 0.25;

const Message = ({ children }: { children: React.ReactNode }) => (
  <View className="flex-1 items-center justify-center gap-4 bg-black px-8">{children}</View>
);

function Round({ label, on, onPress, children }: { label: string; on: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      className={`h-12 w-12 items-center justify-center rounded-full active:opacity-70 ${on ? 'bg-white/40' : 'bg-black/50'}`}
    >
      {children}
    </Pressable>
  );
}

/**
 * The camera, reading codes: `onCode` gets what one says, once, and nothing
 * more until `paused` goes back to false. Its light and a zoom help with the
 * small codes on tubes. White on the picture in either appearance.
 */
export function CodeCamera({ paused, onCode }: { paused: boolean; onCode: (code: string) => void }) {
  const focused = useIsFocused();
  const [permission, ask] = useCameraPermissions();
  const [torch, setTorch] = React.useState(false);
  const [zoomed, setZoomed] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  // The camera reports a code many times a second, some after it was told to stop.
  const taken = React.useRef(false);
  React.useEffect(() => {
    if (!paused) taken.current = false;
  }, [paused]);

  // Asked for on arrival: this page is nothing without it.
  const mayAsk = permission?.status === 'undetermined';
  React.useEffect(() => {
    if (mayAsk) void ask().catch(() => undefined);
  }, [mayAsk, ask]);

  if (!permission || mayAsk) return <Message><ActivityIndicator color="white" /></Message>;
  if (!permission.granted) {
    return (
      <Message>
        <Text className="text-center text-white">Orkestrator may not use the camera, which it reads codes with.</Text>
        <Button onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings())}>
          <Text>{permission.canAskAgain ? 'Allow the camera' : 'Open the settings'}</Text>
        </Button>
      </Message>
    );
  }
  if (failure) return <Message><Text className="text-center text-white">The camera did not start: {failure}</Text></Message>;

  return (
    <View className="flex-1 bg-black">
      {focused ? (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          enableTorch={torch}
          zoom={zoomed ? ZOOM : 0}
          barcodeScannerSettings={{ barcodeTypes: TYPES }}
          onBarcodeScanned={
            paused
              ? undefined
              : ({ data }) => {
                  if (taken.current || !data.trim()) return;
                  taken.current = true;
                  selectHaptic();
                  onCode(data);
                }
          }
          onMountError={({ message }) => setFailure(message)}
        />
      ) : null}
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <View className={`h-60 w-60 rounded-3xl border-2 ${paused ? 'border-white/25' : 'border-white/80'}`} />
      </View>
      <View className="absolute right-4 top-4 gap-3">
        <Round label="Light" on={torch} onPress={() => setTorch((was) => !was)}>
          {torch ? <FlashlightOff size={20} color="white" /> : <Flashlight size={20} color="white" />}
        </Round>
        <Round label="Zoom in, for small codes" on={zoomed} onPress={() => setZoomed((was) => !was)}>
          {zoomed ? <ZoomOut size={20} color="white" /> : <ZoomIn size={20} color="white" />}
        </Round>
      </View>
    </View>
  );
}
