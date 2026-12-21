import { DockSpacer } from '@/components/navigation/DockSpacer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Text } from '@/components/ui/text';
import { App, Guard } from '@/lib/app/App';
import {
    Transport,
    useDeclareStreamsMutation,
    usePublisherConnectionMutation,
    type StreamFragment,
} from '@/lib/lovekit/api/graphql';
import {
    AudioSession,
    LiveKitRoom,
    useConnectionState,
    useLocalParticipant,
    useRoomContext,
    VideoTrack,
} from '@livekit/react-native';
import { Link, Stack } from 'expo-router';
import { ConnectionState, Track, type RoomConnectOptions } from 'livekit-client';
import type { LivekitClient } from '@/lib/livekit/client';
import { connectOptionsFor } from '@/lib/livekit/useMediaPath';
import * as React from 'react';
import { ActivityIndicator, ScrollView, TextInput, View } from 'react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const colors = useThemeColors();
  return (
    <Card className="border-border bg-card">
      <CardContent className="items-center py-8">
        <View className="mb-3 rounded-full bg-primary/10 p-4">
          <IconSymbol
            name="antenna.radiowaves.left.and.right"
            size={24}
            color={colors.primary}
          />
        </View>
        <Text className="text-center text-lg font-semibold text-card-foreground">{title}</Text>
        <Text className="mt-2 text-center text-sm text-muted-foreground">{description}</Text>
      </CardContent>
    </Card>
  );
}

function LoadingState({ message }: { message: string }) {
  const colors = useThemeColors();
  return (
    <View className="items-center justify-center py-16">
      <ActivityIndicator size="large" color={colors.primary} />
      <Text className="mt-4 text-sm text-muted-foreground">{message}</Text>
    </View>
  );
}

function LocalCameraPreview() {
  const { localParticipant, cameraTrack, isCameraEnabled, lastCameraError } =
    useLocalParticipant();

  const trackRef = React.useMemo(() => {
    if (!cameraTrack) {
      return undefined;
    }

    return {
      participant: localParticipant,
      publication: cameraTrack,
      source: Track.Source.Camera,
    };
  }, [cameraTrack, localParticipant]);

  return (
    <View className="flex-1 bg-black">
      {trackRef ? (
        <VideoTrack trackRef={trackRef} style={{ width: '100%', height: '100%' }} mirror />
      ) : (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-sm text-white/80">
            {isCameraEnabled ? 'Starting camera preview...' : 'Camera preview will appear once the room connects.'}
          </Text>
        </View>
      )}
      {lastCameraError ? (
        <View className="absolute bottom-28 left-4 right-4 rounded-2xl bg-black/65 px-4 py-3">
          <Text className="text-sm text-red-300">Camera error: {lastCameraError.message}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The key this phone's camera is declared under: the name of the track it publishes. */
const CAMERA = 'camera';

/**
 * Turns the camera on once the room is joined, published under the stream's key: lovekit
 * finds a stream by the track of that name, so the default name would leave it offline.
 */
function PublishCamera({ onError }: { onError: (message: string) => void }) {
  const room = useRoomContext();
  const state = useConnectionState();

  React.useEffect(() => {
    if (state !== ConnectionState.Connected) return;
    room.localParticipant
      .setCameraEnabled(true, undefined, { name: CAMERA })
      .catch((error: unknown) => onError(error instanceof Error ? error.message : 'Could not start the camera'));
  }, [room, state, onError]);

  return null;
}

function BroadcasterRoom({
  stream,
  token,
  connectOptions,
  startedAt,
  roomError,
  onRoomError,
  onStop,
}: {
  stream: StreamFragment;
  token: string;
  /** How media reaches LiveKit: the mesh's media bridge when LiveKit is only on the mesh. */
  connectOptions: RoomConnectOptions;
  startedAt: number | null;
  roomError: string | null;
  onRoomError: (message: string) => void;
  onStop: () => void;
}) {
  const livekit = App.useService('livekit');
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!startedAt) {
      return;
    }

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [startedAt]);

  const liveDuration = React.useMemo(() => {
    if (!startedAt) {
      return '00:00';
    }

    const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
    const minutes = Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');

    return `${minutes}:${seconds}`;
  }, [now, startedAt]);

  React.useEffect(() => {
    void AudioSession.startAudioSession();

    return () => {
      void AudioSession.stopAudioSession();
    };
  }, []);

  return (
    <View className="flex-1 bg-black">
      <LiveKitRoom
        token={token}
        serverUrl={(livekit.client as LivekitClient).url}
        connect
        connectOptions={connectOptions}
        video={false}
        onError={(error) => {
          onRoomError(error.message);
        }}
      >
        <PublishCamera onError={onRoomError} />
        <LocalCameraPreview />
      </LiveKitRoom>

      <View className="absolute left-4 right-4 top-14 flex-row items-start justify-between">
        <View className="max-w-[70%] gap-2">
          <View className="self-start rounded-full bg-red-600/95 px-3 py-1.5">
            <Text className="text-xs font-semibold text-white">LIVE {liveDuration}</Text>
          </View>
          <View className="self-start rounded-2xl bg-black/60 px-3 py-2">
            <Text className="text-sm font-medium text-white">{stream.title}</Text>
          </View>
        </View>

        <Link href={`/stream/${stream.id}`} asChild>
          <Button variant="outline" className="rounded-full border-white/30 bg-black/50 px-4">
            <Text className="text-sm font-medium text-white">Viewer</Text>
          </Button>
        </Link>
      </View>

      <View className="absolute bottom-10 left-4 right-4 gap-3">
        {roomError ? (
          <View className="rounded-2xl bg-black/65 px-4 py-3">
            <Text className="text-sm text-red-300">{roomError}</Text>
          </View>
        ) : null}

        <View className="flex-row items-center justify-center gap-3">
          <Button variant="outline" className="rounded-full border-white/30 bg-black/50 px-5" onPress={onStop}>
            <Text className="text-sm font-medium text-white">Stop</Text>
          </Button>
        </View>
      </View>
    </View>
  );
}

function StartStreamContent() {
  const colors = useThemeColors();
  const [declareStreams] = useDeclareStreamsMutation();
  const [publisherConnection] = usePublisherConnectionMutation();
  const livekit = App.useService('livekit');
  const [connectOptions, setConnectOptions] = React.useState<RoomConnectOptions>({});
  const [title, setTitle] = React.useState("This phone's camera");
  const [stream, setStream] = React.useState<StreamFragment | null>(null);
  const [token, setToken] = React.useState<string | null>(null);
  const [startedAt, setStartedAt] = React.useState<number | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [roomError, setRoomError] = React.useState<string | null>(null);

  const handleStart = React.useCallback(async () => {
    setSubmitting(true);
    setSubmitError(null);
    setRoomError(null);
    setToken(null);
    setStartedAt(null);

    try {
      // The declaration is this app's whole set: its camera, and nothing else.
      const declared = await declareStreams({
        variables: {
          input: { streams: [{ video: { key: CAMERA, title: title.trim() || undefined } }] },
        },
      });
      const nextStream = declared.data?.declareStreams[0];
      if (!nextStream) {
        throw new Error('Unable to declare the stream');
      }
      setStream(nextStream);

      // How media reaches LiveKit; a LiveKit only on the mesh needs the mesh's media bridge.
      const path = await (livekit.client as LivekitClient).mediaPath();
      setConnectOptions(connectOptionsFor(path));

      const connection = (await publisherConnection()).data?.publisherConnection;
      if (!connection) {
        throw new Error('Lovekit handed out no connection');
      }
      if (connection.transport !== Transport.Livekit) {
        throw new Error(`This app does not speak the ${connection.transport} transport`);
      }

      setToken(connection.credential);
      setStartedAt(Date.now());
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to start the stream');
    } finally {
      setSubmitting(false);
    }
  }, [declareStreams, publisherConnection, title, livekit]);

  const handleStop = React.useCallback(() => {
    setToken(null);
    setStream(null);
    setStartedAt(null);
    setRoomError(null);
  }, []);

  if (stream && token) {
    return (
      <View className="flex-1 bg-black">
        <Stack.Screen options={{ title: stream.title, headerShown: false }} />
        <BroadcasterRoom
          stream={stream}
          token={token}
          connectOptions={connectOptions}
          startedAt={startedAt}
          roomError={roomError}
          onRoomError={setRoomError}
          onStop={handleStop}
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="px-4 py-6 gap-4">
      <Stack.Screen options={{ title: 'Stream This Camera', headerShown: true }} />

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle>Stream this camera</CardTitle>
          <CardDescription>
            Offer this phone&apos;s camera as a live stream of your organization.
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-4">
          <View>
            <Text className="mb-2 text-sm font-medium text-foreground">Stream title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Name your stream"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="sentences"
              autoCorrect={false}
              className="rounded-xl border border-border bg-card px-4 py-3 text-card-foreground"
            />
          </View>

          <Button
            className="rounded-xl"
            onPress={() => {
              void handleStart();
            }}
            disabled={submitting}
          >
            <Text className="text-sm font-medium text-primary-foreground">
              {submitting ? 'Starting stream...' : token ? 'Restart stream' : 'Start stream'}
            </Text>
          </Button>

          {submitError ? <Text className="text-sm text-destructive">{submitError}</Text> : null}
        </CardContent>
      </Card>

      {submitting && !token ? <LoadingState message="Declaring and joining the stream..." /> : null}

      {!stream && !submitting ? (
        <EmptyState
          title="Not streaming yet"
          description="Choose a title and start to publish your camera."
        />
      ) : null}
      <DockSpacer />
    </ScrollView>
  );
}

export default function StartStreamScreen() {
  return (
    <Guard.Lok
      connectingFallback={<LoadingState message="Connecting to Lok..." />}
      notConnectedFallback={
        <View className="flex-1 bg-background px-4 py-6">
          <EmptyState
            title="Lok connection required"
            description="Connect your account before streaming this camera."
          />
        </View>
      }
    >
      <Guard.Lovekit
        fallback={
          <View className="flex-1 bg-background px-4 py-6">
            <EmptyState
              title="Lovekit unavailable"
              description="This workspace is not currently connected to the Lovekit service."
            />
          </View>
        }
      >
        <Guard.Livekit
          fallback={
            <View className="flex-1 bg-background px-4 py-6">
              <EmptyState
                title="LiveKit unavailable"
                description="This workspace is not currently connected to the LiveKit service."
              />
            </View>
          }
        >
          <StartStreamContent />
        </Guard.Livekit>
      </Guard.Lovekit>
    </Guard.Lok>
  );
}