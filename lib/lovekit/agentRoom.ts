import { useEffect } from "react";
import { Room, RoomEvent, type RemoteDataTrack } from "livekit-client";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { MediaPath } from "@/lib/mesh/integration";
import { connectOptionsFor } from "@/lib/livekit/useMediaPath";

/**
 * The agent rooms this window watches: one LiveKit connection per agent,
 * however many of its streams are on screen.
 *
 * Every stream of an agent is a track of the agent's room, named by the
 * stream's key: a media track for video and audio, a data track for data. A view asks for the room (`useAgentRoom`) and for the track
 * it shows (`useWatchedTrack`); the room is joined on the first ask and left
 * a little after the last one is gone, so moving between pages that show the
 * same agent keeps the connection. Only the tracks someone looks at are
 * subscribed. A dropped room is joined again, with a fresh token, while
 * anyone still watches.
 */

export type AgentRoomStatus = "connecting" | "connected" | "error";

type Entry = {
  /** Which acquisition this is: a retry of an entry released and acquired again is stale. */
  generation: number;
  refs: number;
  /** Where LiveKit was when it was joined; it moves when a mesh's forward gets another port. */
  url: string;
  status: AgentRoomStatus;
  error: string | null;
  room: Room | null;
  /** How many views want each track, by track name (the stream's key). */
  wanted: Record<string, number>;
  /** How the room's media was set up: straight to the media server, or through a mesh's media
   *  bridge (`lib/mesh/integration.ts` `mediaPathFor`). Null until joined. */
  path: { kind: "direct" } | { kind: "media-bridge"; meshLabel: string } | null;
};

export type AgentRoomsState = { rooms: Record<string, Entry> };

/** The transport this module speaks, as lovekit names it. */
const LIVEKIT = "LIVEKIT";

/** What lovekit hands out to watch an agent (`watchAgent`), and where LiveKit is. */
export type Connector = {
  connect: (agentId: string) => Promise<{ transport: string; credential: string }>;
  url: string;
  /** How media reaches LiveKit from this window (direct, or the mesh's media bridge). Throws
   *  when LiveKit is on the mesh and no bridge can be had. Absent: direct. */
  mediaPath?: () => Promise<MediaPath>;
};

/** How long an unwatched room stays joined, for a view that comes right back. */
const LINGER_MS = 5_000;
const MAX_BACKOFF_MS = 30_000;

export const agentRooms = createStore<AgentRoomsState>(() => ({ rooms: {} }));

const lingering = new Map<string, ReturnType<typeof setTimeout>>();

const update = (agentId: string, change: Partial<Entry>) =>
  agentRooms.setState((state) => {
    const entry = state.rooms[agentId];
    if (!entry) return state;
    return { rooms: { ...state.rooms, [agentId]: { ...entry, ...change } } };
  });

const entry = (agentId: string): Entry | undefined => agentRooms.getState().rooms[agentId];

/** Subscribe what is wanted, unsubscribe what is not. */
const settle = (agentId: string) => {
  const current = entry(agentId);
  const room = current?.room;
  if (!current || !room) return;
  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.trackPublications.values()) {
      const wanted = (current.wanted[publication.trackName] ?? 0) > 0;
      if (publication.isSubscribed !== wanted) publication.setSubscribed(wanted);
    }
  }
};

let generations = 0;

const join = async (agentId: string, connector: Connector, generation: number, attempt = 0): Promise<void> => {
  const current = () => {
    const found = entry(agentId);
    return found && found.generation === generation ? found : undefined;
  };
  if (!current()) return;
  update(agentId, { status: "connecting", error: null });
  const room = new Room({ adaptiveStream: true });
  let path: Entry["path"] = { kind: "direct" };
  try {
    const media = (await connector.mediaPath?.()) ?? { kind: "direct" as const };
    path = media.kind === "media-bridge" ? { kind: "media-bridge", meshLabel: media.meshLabel } : { kind: "direct" };
    const connection = await connector.connect(agentId);
    if (connection.transport !== LIVEKIT) throw new Error(`this app does not speak the ${connection.transport} transport`);
    await room.connect(connector.url, connection.credential, {
      autoSubscribe: false,
      ...connectOptionsFor(media),
    });
  } catch (error) {
    void room.disconnect();
    if (!current()) return;
    update(agentId, { status: "error", error: error instanceof Error ? error.message : String(error) });
    const delay = Math.min(1_000 * 2 ** attempt, MAX_BACKOFF_MS);
    setTimeout(() => void join(agentId, connector, generation, attempt + 1), delay);
    return;
  }
  if (!current()) {
    // Nobody watches any more: it was released while connecting.
    void room.disconnect();
    return;
  }
  // A track the agent (re)publishes is subscribed when someone wants it.
  room.on(RoomEvent.TrackPublished, () => settle(agentId));
  room.on(RoomEvent.Disconnected, () => {
    if (current()?.room !== room) return;
    update(agentId, { room: null });
    // Still watched: join again (a server restart, a dropped network).
    void join(agentId, connector, generation);
  });
  update(agentId, { room, status: "connected", error: null, path });
  settle(agentId);
};

const acquire = (agentId: string, connector: Connector) => {
  const timer = lingering.get(agentId);
  if (timer) {
    clearTimeout(timer);
    lingering.delete(agentId);
  }
  const current = entry(agentId);
  if (current && current.url === connector.url) {
    update(agentId, { refs: current.refs + 1 });
    return;
  }
  const generation = ++generations;
  if (current) {
    // LiveKit moved: joined anew there, for everyone who watches.
    update(agentId, { generation, refs: current.refs + 1, url: connector.url, room: null });
    void current.room?.disconnect();
    void join(agentId, connector, generation);
    return;
  }
  agentRooms.setState((state) => ({
    rooms: {
      ...state.rooms,
      [agentId]: { generation, refs: 1, url: connector.url, status: "connecting", error: null, room: null, wanted: {}, path: null },
    },
  }));
  void join(agentId, connector, generation);
};

const release = (agentId: string) => {
  const current = entry(agentId);
  if (!current) return;
  if (current.refs > 1) {
    update(agentId, { refs: current.refs - 1 });
    return;
  }
  update(agentId, { refs: 0 });
  lingering.set(
    agentId,
    setTimeout(() => {
      lingering.delete(agentId);
      const last = entry(agentId);
      if (!last || last.refs > 0) return;
      agentRooms.setState((state) => {
        const { [agentId]: _gone, ...rest } = state.rooms;
        return { rooms: rest };
      });
      void last.room?.disconnect();
    }, LINGER_MS),
  );
};

const want = (agentId: string, track: string, delta: number) => {
  const current = entry(agentId);
  if (!current) return;
  const count = Math.max(0, (current.wanted[track] ?? 0) + delta);
  update(agentId, { wanted: { ...current.wanted, [track]: count } });
  settle(agentId);
};

/** The agent's room while this view is mounted: joined (or joining) for as long as anyone watches. */
export const useAgentRoom = (agentId: string | undefined, connector: Connector | undefined) => {
  useEffect(() => {
    if (!agentId || !connector) return;
    acquire(agentId, connector);
    return () => release(agentId);
    // The connector is the same LiveKit and the same mutation for every view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId, connector?.url]);
  return useStore(agentRooms, (state) => (agentId ? state.rooms[agentId] : undefined));
};

/** Subscribe the track named `key` in the agent's room while this view shows it. */
export const useWatchedTrack = (agentId: string | undefined, key: string | undefined) => {
  useEffect(() => {
    if (!agentId || !key) return;
    want(agentId, key, 1);
    return () => want(agentId, key, -1);
  }, [agentId, key]);
};

/** The participant an agent publishes its streams as (lovekit mints its token so). */
export const agentIdentity = (agentId: string) => `agent-${agentId}`;

/**
 * Read the data track named `key` that `publisher` publishes in a joined room,
 * until the returned stop is called: every frame's bytes, newest only (a slow
 * reader skips, it never queues). A track the agent publishes again is read
 * again. Only the agent's: a viewer may send data too (latency pings), and a
 * track of the same name from anyone else is not the stream.
 */
export const watchData = (room: Room, key: string, publisher: string, onPayload: (payload: Uint8Array) => void) => {
  const abort = new AbortController();
  const read = async (track: RemoteDataTrack) => {
    if (track.info.name !== key || track.publisherIdentity !== publisher || abort.signal.aborted) return;
    try {
      const reader = track.subscribe({ signal: abort.signal, bufferSize: 1 }).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        onPayload(value.payload);
      }
    } catch {
      // Stopped, or the track went away: one published again is read again.
    }
  };
  const track = room.remoteParticipants.get(publisher)?.dataTracks.get(key);
  if (track) void read(track);
  room.on(RoomEvent.DataTrackPublished, read);
  return () => {
    abort.abort();
    room.off(RoomEvent.DataTrackPublished, read);
  };
};
