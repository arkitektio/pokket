import { gql } from '@apollo/client';
import * as Apollo from '@apollo/client';
import * as ApolloReactHooks from '@/lib/lovekit/funcs';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
const defaultOptions = {} as const;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** Date with time (isoformat) */
  DateTime: { input: string; output: string; }
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](https://ecma-international.org/wp-content/uploads/ECMA-404_2nd_edition_december_2017.pdf). */
  JSON: { input: any; output: any; }
  _Any: { input: any; output: any; }
};

/** Objects to put in a collaboration at once: all of them, or none */
export type AddManyToCollaborationInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** The collaboration's name, kept here when these are the first things put in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** What to put in; a whole before its parts */
  objects: Array<CollaborationObjectRef>;
};

/** What a call is now also about */
export type AddToCallInput = {
  about: Array<StructureInput>;
  call: Scalars['ID']['input'];
};

/** An app instance that owns live streams: one per client, user and organization */
export type Agent = {
  __typename?: 'Agent';
  client: Client;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** Whether the agent publishes any of its streams right now. */
  live: Scalars['Boolean']['output'];
  /** What the agent is called: its client's name, or its client id. */
  name: Scalars['String']['output'];
  /** The LiveKit room the agent's streams are tracks in. */
  roomName: Scalars['String']['output'];
  /** Every stream the agent offers, as it declared them last */
  streams: Array<Stream>;
  user: User;
};


/** An app instance that owns live streams: one per client, user and organization */
export type AgentStreamsArgs = {
  filters?: InputMaybe<StreamFilter>;
  order?: InputMaybe<StreamOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Filter for agents */
export type AgentFilter = {
  AND?: InputMaybe<AgentFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<AgentFilter>;
  OR?: InputMaybe<AgentFilter>;
  /** Agents running as this client (its OAuth client id), as rekuest knows it too. */
  clientId?: InputMaybe<Scalars['String']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Agents running for this user (the `sub` their token carries). */
  userSub?: InputMaybe<Scalars['String']['input']>;
};

export type App = {
  __typename?: 'App';
  id: Scalars['ID']['output'];
  identifier: Scalars['String']['output'];
};

/** An audio stream an agent offers: a microphone */
export type AudioStreamInput = {
  /** The number of channels */
  channels?: Scalars['Int']['input'];
  /** What the stream carries */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The agent's own name for the stream, the same on every start; its track is published under this name */
  key: Scalars['String']['input'];
  /** Samples a second, per channel */
  sampleRate?: Scalars['Int']['input'];
  /** What the stream is called; the key when not given */
  title?: InputMaybe<Scalars['String']['input']>;
};

/** One axis of a data stream's frames */
export type Axis = {
  __typename?: 'Axis';
  name: Scalars['String']['output'];
  type: AxisType;
};

/** One axis of a data stream's frames: its name and its semantic kind. Units belong to a calibration */
export type AxisInput = {
  /** The name of the axis, e.g. 'wavelength' */
  name: Scalars['String']['input'];
  /** The semantic kind of the axis */
  type: AxisType;
};

/** The semantic kind of an axis, as mikro's coordinate systems name them */
export enum AxisType {
  Category = 'CATEGORY',
  Channel = 'CHANNEL',
  Coordinate = 'COORDINATE',
  Displacement = 'DISPLACEMENT',
  Index = 'INDEX',
  Microtime = 'MICROTIME',
  Space = 'SPACE',
  Spectrum = 'SPECTRUM',
  Time = 'TIME',
  Value = 'VALUE'
}

/** What a step along one axis measures: position = offset + scale * index, in unit */
export type Calibration = {
  __typename?: 'Calibration';
  axis: Scalars['String']['output'];
  offset: Scalars['Float']['output'];
  scale: Scalars['Float']['output'];
  unit: Scalars['String']['output'];
};

/** What a step along one axis measures: position = offset + scale * index, in unit */
export type CalibrationInput = {
  /** The name of the axis this calibrates */
  axis: Scalars['String']['input'];
  /** The position of the first value */
  offset?: Scalars['Float']['input'];
  /** The step between two neighbouring values */
  scale?: Scalars['Float']['input'];
  /** The unit of the calibrated position, e.g. 'nm' */
  unit: Scalars['String']['input'];
};

export type Call = {
  __typename?: 'Call';
  /** The structures this call is about, oldest first: the last one is what it turned to most recently. */
  about: Array<Structure>;
  createdAt: Scalars['DateTime']['output'];
  creator?: Maybe<User>;
  /** When the call's room last closed, everyone gone; null while it is live (or was never seen to end) */
  endedAt?: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  /** How many are in the call right now. */
  participantCount: Scalars['Int']['output'];
  /** Who is in the call right now. Empty when nobody is: a call is live while LiveKit holds its room. */
  participants: Array<CallParticipant>;
  /** The LiveKit room this call's participants join. */
  roomName: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

/** A call starting in your organization, changing what it is about, ending, or coming back */
export type CallEvent = {
  __typename?: 'CallEvent';
  /** A call someone else just started, which you can join */
  create?: Maybe<Call>;
  /** A call whose room closed: everyone left. `endedAt` says when */
  ended?: Maybe<Call>;
  /** A call that had ended and is live again: someone joined it */
  resumed?: Maybe<Call>;
  /** A call that turned to something else; what it was about before is still in `about` */
  update?: Maybe<Call>;
};

/** Filter for calls */
export type CallFilter = {
  AND?: InputMaybe<CallFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<CallFilter>;
  OR?: InputMaybe<CallFilter>;
  /** Calls about this structure. */
  about?: InputMaybe<StructureInput>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only calls whose LiveKit room is up (true) or down (false). */
  live?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};

/** Someone asking someone else into a call */
export type CallInvite = {
  __typename?: 'CallInvite';
  call: Call;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  invitee: User;
  inviter: User;
};

/** An invitation to a call arriving, or going away */
export type CallInviteEvent = {
  __typename?: 'CallInviteEvent';
  /** A new invitation for you */
  create?: Maybe<CallInvite>;
  /** An invitation that was dismissed or answered, here or on another device */
  delete?: Maybe<Scalars['ID']['output']>;
};

export type CallOrder =
  { createdAt: Ordering; };

/** Someone in a live call, as LiveKit reports them */
export type CallParticipant = {
  __typename?: 'CallParticipant';
  identity: Scalars['String']['output'];
  joinedAt: Scalars['Int']['output'];
  name: Scalars['String']['output'];
};

/** Someone joining or leaving a call */
export type CallParticipantEvent = {
  __typename?: 'CallParticipantEvent';
  /** Who just joined the call */
  joined?: Maybe<CallParticipant>;
  /** Who just left the call */
  left?: Maybe<CallParticipant>;
};

export type Client = {
  __typename?: 'Client';
  clientId: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  release?: Maybe<Release>;
};

/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type Collaboration = {
  __typename?: 'Collaboration';
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** How many objects are in the collaboration: all of them, or (`brought`) only those put in by hand (false) or only those that came along with one (true) */
  itemCount: Scalars['Int']['output'];
  /** What is in the collaboration, oldest first; what is part of these is in it too. `brought` keeps what was put in by hand (false) or only what came along with it (true) */
  items: Array<CollaborationItem>;
  /** The collaboration's key across the hub: what lok grants, and what names it in every service */
  key: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};


/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type CollaborationItemCountArgs = {
  brought?: InputMaybe<Scalars['Boolean']['input']>;
};


/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type CollaborationItemsArgs = {
  brought?: InputMaybe<Scalars['Boolean']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** One object in a collaboration: put there, or brought along with one that needs it to be seen. */
export type CollaborationItem = {
  __typename?: 'CollaborationItem';
  addedAt: Scalars['DateTime']['output'];
  /** Whether it is in the collaboration only as what another object in it needs to be seen */
  brought: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** The structure the object is known by across the hub: @mikro/scene */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id, in its structure */
  objectId: Scalars['String']['output'];
};

/** An object to put in, or take out of, a collaboration */
export type CollaborationObjectInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** The structure the object is known by: @mikro/scene */
  identifier: Scalars['String']['input'];
  /** The collaboration's name, kept here when this is the first thing put in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The object's id */
  object: Scalars['ID']['input'];
};

/** An object, by its structure and id */
export type CollaborationObjectRef = {
  /** The structure the object is known by: @mikro/scene */
  identifier: Scalars['String']['input'];
  /** The object's id */
  object: Scalars['ID']['input'];
};

/** What it takes to reach an agent's streams or a call: the carrier, and what lets the caller in. Where the carrier is, the client knows from its own configuration */
export type Connection = {
  __typename?: 'Connection';
  /** What lets the caller in: for LIVEKIT, the access token of its room */
  credential: Scalars['String']['output'];
  transport: Transport;
};

/** What every frame of a data stream holds */
export type DataFormat = {
  __typename?: 'DataFormat';
  /** One axis per dimension of the shape, in its order */
  axes: Array<Axis>;
  calibration: Array<Calibration>;
  /** The type of one value, as numpy names it */
  dtype: Scalars['String']['output'];
  /** The space the axes are in, named as mikro names a coordinate system's reference */
  reference?: Maybe<Scalars['String']['output']>;
  shape: Array<Scalars['Int']['output']>;
  /** The unit of the values themselves */
  unit?: Maybe<Scalars['String']['output']>;
};

/** What every frame of a data stream holds */
export type DataFormatInput = {
  /** One axis per dimension of the shape, in its order */
  axes: Array<AxisInput>;
  /** The axes that measure something, and what */
  calibration?: Array<CalibrationInput>;
  /** The type of one value, as numpy names it: uint8, int16, float16, float32, ... */
  dtype: Scalars['String']['input'];
  /** The space the axes are in, named as mikro names a coordinate system's reference: stored data of the same reference is in the same space */
  reference?: InputMaybe<Scalars['String']['input']>;
  /** The shape of one frame; a frame is at most 1024 bytes */
  shape: Array<Scalars['Int']['input']>;
  /** The unit of the values themselves, e.g. 'counts' */
  unit?: InputMaybe<Scalars['String']['input']>;
};

/** A data stream an agent offers: a spectrum, a trace, a small profile */
export type DataStreamInput = {
  /** What the stream shows */
  description?: InputMaybe<Scalars['String']['input']>;
  /** What a frame holds */
  format: DataFormatInput;
  /** The agent's own name for the stream, the same on every start; its track is published under this name */
  key: Scalars['String']['input'];
  /** The most frames a second the publisher sends; a newer frame replaces a waiting one */
  maxRate?: Scalars['Float']['input'];
  /** What the stream is called; the key when not given */
  title?: InputMaybe<Scalars['String']['input']>;
};

/** Every stream an agent offers */
export type DeclareStreamsInput = {
  streams: Array<StreamDeclarationInput>;
};

/** The invitation to put away */
export type DismissCallInviteInput = {
  id: Scalars['ID']['input'];
};

/** The call to find or start */
export type EnsureCallInput = {
  about: Array<StructureInput>;
  title?: InputMaybe<Scalars['String']['input']>;
};

/** Who to ask into a call */
export type InviteToCallInput = {
  call: Scalars['ID']['input'];
  /** The users to invite, by their lok id (the `sub` their token carries) */
  users: Array<Scalars['ID']['input']>;
};

/** The call to join */
export type JoinCallInput = {
  call: Scalars['ID']['input'];
};

export type Mutation = {
  __typename?: 'Mutation';
  /** Put several agents in a collaboration (by its key) at once, each with every stream it offers: all of them, or none */
  addManyToCollaboration: Collaboration;
  /** Turn a call to these structures: they become what it is about last, and what it was about stays */
  addToCall: Call;
  /** Put an agent in a collaboration (lok's, by its key): it brings every stream it offers. The collaboration's row here is made the first time something is put in */
  addToCollaboration: Collaboration;
  /** Offer exactly these streams as the caller's agent: undeclared ones are removed, unchanged ones untouched */
  declareStreams: Array<Stream>;
  /** Take everything lovekit put in a collaboration (by its key) out of it: whoever was granted it sees nothing of it here any more. lok's collaboration, and its grants, stay */
  deleteCollaboration: Scalars['ID']['output'];
  /** Put an invitation away, on every device */
  dismissCallInvite: Scalars['ID']['output'];
  /** The live call about these structures, or a new one */
  ensureCall: Call;
  /** Ask users into a call; their open apps ring */
  inviteToCall: Call;
  /** Join a call: what its room is reached with */
  joinCall: Connection;
  /** What the caller's agent publishes its streams with; a newer connection replaces an older one */
  publisherConnection: Connection;
  /** Take an agent out of a collaboration (by its key), and its streams with it */
  removeFromCollaboration: Collaboration;
  /** Put what a workflow (its root task) created in lovekit in a collaboration. Nothing here says which workflow made it: an agent and its streams are the app's, across workflows, so the report lists them as unknown and puts nothing in. `dryRun` only says what would be put in */
  shareWorkflow: WorkflowShare;
  /** What every stream of an agent is watched with. A guest needs the agent in one of their collaborations */
  watchAgent: Connection;
  /** What a stream is watched with: its agent's room, where it is the track named by its key. A guest needs the agent in one of their collaborations */
  watchStream: Connection;
};


export type MutationAddManyToCollaborationArgs = {
  input: AddManyToCollaborationInput;
};


export type MutationAddToCallArgs = {
  input: AddToCallInput;
};


export type MutationAddToCollaborationArgs = {
  input: CollaborationObjectInput;
};


export type MutationDeclareStreamsArgs = {
  input: DeclareStreamsInput;
};


export type MutationDeleteCollaborationArgs = {
  key: Scalars['ID']['input'];
};


export type MutationDismissCallInviteArgs = {
  input: DismissCallInviteInput;
};


export type MutationEnsureCallArgs = {
  input: EnsureCallInput;
};


export type MutationInviteToCallArgs = {
  input: InviteToCallInput;
};


export type MutationJoinCallArgs = {
  input: JoinCallInput;
};


export type MutationRemoveFromCollaborationArgs = {
  input: CollaborationObjectInput;
};


export type MutationShareWorkflowArgs = {
  input: ShareWorkflowInput;
};


export type MutationWatchAgentArgs = {
  input: WatchAgentInput;
};


export type MutationWatchStreamArgs = {
  input: WatchStreamInput;
};

export type OffsetPaginationInput = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: Scalars['Int']['input'];
};

export enum Ordering {
  Asc = 'ASC',
  AscNullsFirst = 'ASC_NULLS_FIRST',
  AscNullsLast = 'ASC_NULLS_LAST',
  Desc = 'DESC',
  DescNullsFirst = 'DESC_NULLS_FIRST',
  DescNullsLast = 'DESC_NULLS_LAST'
}

export type Organization = {
  __typename?: 'Organization';
  id: Scalars['ID']['output'];
  /** The organization across issuers and services: `<issuer>#<org>` */
  identifier: Scalars['String']['output'];
};

export type Query = {
  __typename?: 'Query';
  _entities: Array<Maybe<_Entity>>;
  _service: _Service;
  /** Get an agent by ID */
  agent: Agent;
  /** The organization's agents that offer streams */
  agents: Array<Agent>;
  /** Get a call by ID */
  call: Call;
  /** The organization's calls; filter `live` for the ones in progress */
  calls: Array<Call>;
  /** Get a single collaboration by its key (lok's): what was put in it here */
  collaboration: Collaboration;
  /** List the organization's collaborations: what a guest granted one sees of it (a guest: the collaborations granted to them) */
  collaborations: Array<Collaboration>;
  /** Your pending invitations to calls that are still live */
  myCallInvites: Array<CallInvite>;
  /** Get a stream by ID */
  stream: Stream;
  /** The streams of the organization's agents; filter `live` for the ones being published */
  streams: Array<Stream>;
};


export type Query_EntitiesArgs = {
  representations: Array<Scalars['_Any']['input']>;
};


export type QueryAgentArgs = {
  id: Scalars['ID']['input'];
};


export type QueryAgentsArgs = {
  filters?: InputMaybe<AgentFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryCallArgs = {
  id: Scalars['ID']['input'];
};


export type QueryCallsArgs = {
  filters?: InputMaybe<CallFilter>;
  order?: InputMaybe<CallOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryCollaborationArgs = {
  key: Scalars['ID']['input'];
};


export type QueryCollaborationsArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryStreamArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStreamsArgs = {
  filters?: InputMaybe<StreamFilter>;
  order?: InputMaybe<StreamOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

export type Release = {
  __typename?: 'Release';
  app: App;
  id: Scalars['ID']['output'];
  version: Scalars['String']['output'];
};

/** Put what a workflow created in a collaboration, as it is now */
export type ShareWorkflowInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** Only say what would be put in, and what left out */
  dryRun?: Scalars['Boolean']['input'];
  /** The collaboration's name, kept here when this puts the first things in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The workflow: the id of the task a person started, the root of every task it caused */
  rootTask: Scalars['ID']['input'];
};

/** An object, by its structure and id */
export type SharedObject = {
  __typename?: 'SharedObject';
  /** The structure the object is known by: @mikro/scene */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id */
  object: Scalars['ID']['output'];
};

/** Created in the workflow, but part of something made before it that is not shared: left out */
export type SkippedObject = {
  __typename?: 'SkippedObject';
  /** The structure the object is known by */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id */
  object: Scalars['ID']['output'];
  /** The id of what it is part of: put that in, and share the workflow again, to bring it */
  whole: Scalars['ID']['output'];
  /** The structure of what it is part of */
  wholeIdentifier?: Maybe<Scalars['String']['output']>;
};

/** One live source an agent offers: a camera, a detector, a microphone, a spectrometer */
export type Stream = {
  __typename?: 'Stream';
  agent: Agent;
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@lovekit/stream_kind`). The keys are the ones lovekit declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** What a frame holds; only a data stream has one. */
  format?: Maybe<DataFormat>;
  id: Scalars['ID']['output'];
  /** The agent's name for the stream, the same across its restarts: the name of the LiveKit track it is published as */
  key: Scalars['String']['output'];
  kind: StreamKind;
  /** Whether the agent publishes this stream right now: LiveKit's answer, asked when read. */
  live: Scalars['Boolean']['output'];
  title: Scalars['String']['output'];
  /** Where a frame's pixels are; only a video stream that declared it has one. */
  videoFormat?: Maybe<VideoFormat>;
};

/** One stream an agent offers: exactly one of its kinds */
export type StreamDeclarationInput =
  { audio: AudioStreamInput; data?: never; video?: never; }
  |  { audio?: never; data: DataStreamInput; video?: never; }
  |  { audio?: never; data?: never; video: VideoStreamInput; };

/** A stream an agent of your organization declared, changed, no longer offers, or started or stopped publishing */
export type StreamEvent = {
  __typename?: 'StreamEvent';
  /** A stream an agent declared for the first time */
  create?: Maybe<Stream>;
  /** A stream its agent no longer offers */
  delete?: Maybe<Scalars['ID']['output']>;
  /** A stream its agent started publishing: it is live now */
  live?: Maybe<Stream>;
  /** A stream its agent stopped publishing, or whose agent left: it is not live now */
  offline?: Maybe<Stream>;
  /** A stream whose title, kind or description changed */
  update?: Maybe<Stream>;
};

/** Filter for streams */
export type StreamFilter = {
  AND?: InputMaybe<StreamFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<StreamFilter>;
  OR?: InputMaybe<StreamFilter>;
  /** Streams of this agent. */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Streams of the agent running as this client (its OAuth client id), as rekuest knows it too. */
  clientId?: InputMaybe<Scalars['String']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  /** Only streams their agent publishes right now (true), or does not (false). */
  live?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Streams of agents running for this user (the `sub` their token carries). */
  userSub?: InputMaybe<Scalars['String']['input']>;
};

/** What a stream carries */
export enum StreamKind {
  Audio = 'AUDIO',
  Data = 'DATA',
  Video = 'VIDEO'
}

export type StreamOrder =
  { createdAt: Ordering; title?: never; }
  |  { createdAt?: never; title: Ordering; };

/** A reference to an object on another service */
export type Structure = {
  __typename?: 'Structure';
  identifier: Scalars['String']['output'];
  object: Scalars['Int']['output'];
};

/** A reference to an object on another service */
export type StructureInput = {
  identifier: Scalars['String']['input'];
  object: Scalars['Int']['input'];
};

export type Subscription = {
  __typename?: 'Subscription';
  /** Your invitations to calls as they arrive and go away */
  callInvites: CallInviteEvent;
  /** Who joins and leaves one call, as they do */
  callParticipants: CallParticipantEvent;
  /** The calls others start in your organization as they start, any call's new topics, and calls ending and coming back */
  calls: CallEvent;
  /** Streams your organization's agents declare, change and drop, as they do */
  streams: StreamEvent;
};


export type SubscriptionCallParticipantsArgs = {
  call: Scalars['ID']['input'];
};

/** How a stream is carried from its agent to whoever watches */
export enum Transport {
  Livekit = 'LIVEKIT'
}

export type User = {
  __typename?: 'User';
  activeOrganization?: Maybe<Organization>;
  /** The family name, if the issuer sends one. */
  familyName?: Maybe<Scalars['String']['output']>;
  /** The given name, if the issuer sends one. */
  givenName?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The user's locale (BCP47), if the issuer sends one. */
  locale?: Maybe<Scalars['String']['output']>;
  /** The full name, if the issuer sends one. */
  name?: Maybe<Scalars['String']['output']>;
  /** A casual name, if the issuer sends one. */
  nickname?: Maybe<Scalars['String']['output']>;
  /** URL of the profile picture, if the issuer sends one. */
  picture?: Maybe<Scalars['String']['output']>;
  preferredUsername: Scalars['String']['output'];
  sub: Scalars['String']['output'];
  /** The user's IANA time zone, if the issuer sends one. */
  zoneinfo?: Maybe<Scalars['String']['output']>;
};

/** Where a video stream's pixels are: its axes, their calibration and the space they are in */
export type VideoFormat = {
  __typename?: 'VideoFormat';
  /** The axes of a frame in its order */
  axes: Array<Axis>;
  calibration: Array<Calibration>;
  /** The space the axes are in, named as mikro names a coordinate system's reference */
  reference?: Maybe<Scalars['String']['output']>;
  /** The size of a frame; none when known only from the first frame */
  shape?: Maybe<Array<Scalars['Int']['output']>>;
};

/** Where a video stream's pixels are: its axes, their calibration and the space they are in */
export type VideoFormatInput = {
  /** The axes of a frame in its order, e.g. y, x, c */
  axes: Array<AxisInput>;
  /** The axes that measure something, and what */
  calibration?: Array<CalibrationInput>;
  /** The space the axes are in, named as mikro names a coordinate system's reference */
  reference?: InputMaybe<Scalars['String']['input']>;
  /** The size of a frame, one value per axis; none when it is known only from the first frame */
  shape?: InputMaybe<Array<Scalars['Int']['input']>>;
};

/** A video stream an agent offers: a camera, a detector */
export type VideoStreamInput = {
  /** What the stream shows */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Where a frame's pixels are */
  format?: InputMaybe<VideoFormatInput>;
  /** The agent's own name for the stream, the same on every start; its track is published under this name */
  key: Scalars['String']['input'];
  /** The most bits a second the publisher sends */
  maxBitrate?: Scalars['Int']['input'];
  /** The most frames a second the publisher sends */
  maxFramerate?: Scalars['Float']['input'];
  /** What the stream is called; the key when not given */
  title?: InputMaybe<Scalars['String']['input']>;
};

/** The agent whose streams to watch */
export type WatchAgentInput = {
  agent: Scalars['ID']['input'];
};

/** The stream to watch */
export type WatchStreamInput = {
  stream: Scalars['ID']['input'];
};

/** What sharing a workflow put in a collaboration here (or, tried, would put in) */
export type WorkflowShare = {
  __typename?: 'WorkflowShare';
  /** Put in, with what each needs to be seen */
  added: Array<SharedObject>;
  /** The collaboration's key */
  collaboration: Scalars['ID']['output'];
  /** How many parts came along with their whole, without being put in themselves */
  covered: Scalars['Int']['output'];
  /** Whether nothing was written */
  dryRun: Scalars['Boolean']['output'];
  /** Left out: parts of something made before the workflow and not shared */
  skipped: Array<SkippedObject>;
  /** Structures here that cannot say what created their objects: not looked at */
  unknown: Array<Scalars['String']['output']>;
};

export type _Entity = App | Client | Organization | Release | User;

export type _Service = {
  __typename?: '_Service';
  sdl: Scalars['String']['output'];
};

export type CallParticipantFragment = { __typename?: 'CallParticipant', identity: string, name: string, joinedAt: number };

export type CallStructureFragment = { __typename?: 'Structure', identifier: string, object: number };

export type CallFragment = { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }>, participants: Array<{ __typename?: 'CallParticipant', identity: string, name: string, joinedAt: number }> };

export type ListCallFragment = { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> };

export type CallInviteFragment = { __typename?: 'CallInvite', id: string, createdAt: string, call: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> }, inviter: { __typename?: 'User', id: string, sub: string, preferredUsername: string } };

export type ConnectionFragment = { __typename?: 'Connection', transport: Transport, credential: string };

export type StreamAgentFragment = { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } };

export type DataFormatFragment = { __typename?: 'DataFormat', dtype: string, shape: Array<number>, unit?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> };

export type VideoFormatFragment = { __typename?: 'VideoFormat', shape?: Array<number> | null, reference?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> };

export type StreamFragment = { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, description?: string | null, live: boolean, format?: { __typename?: 'DataFormat', dtype: string, shape: Array<number>, unit?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, videoFormat?: { __typename?: 'VideoFormat', shape?: Array<number> | null, reference?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } };

export type ListStreamFragment = { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } };

export type EnsureCallMutationVariables = Exact<{
  input: EnsureCallInput;
}>;


export type EnsureCallMutation = { __typename?: 'Mutation', ensureCall: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }>, participants: Array<{ __typename?: 'CallParticipant', identity: string, name: string, joinedAt: number }> } };

export type JoinCallMutationVariables = Exact<{
  input: JoinCallInput;
}>;


export type JoinCallMutation = { __typename?: 'Mutation', joinCall: { __typename?: 'Connection', transport: Transport, credential: string } };

export type InviteToCallMutationVariables = Exact<{
  input: InviteToCallInput;
}>;


export type InviteToCallMutation = { __typename?: 'Mutation', inviteToCall: { __typename?: 'Call', id: string } };

export type DismissCallInviteMutationVariables = Exact<{
  input: DismissCallInviteInput;
}>;


export type DismissCallInviteMutation = { __typename?: 'Mutation', dismissCallInvite: string };

export type DeclareStreamsMutationVariables = Exact<{
  input: DeclareStreamsInput;
}>;


export type DeclareStreamsMutation = { __typename?: 'Mutation', declareStreams: Array<{ __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, description?: string | null, live: boolean, format?: { __typename?: 'DataFormat', dtype: string, shape: Array<number>, unit?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, videoFormat?: { __typename?: 'VideoFormat', shape?: Array<number> | null, reference?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } }> };

export type PublisherConnectionMutationVariables = Exact<{ [key: string]: never; }>;


export type PublisherConnectionMutation = { __typename?: 'Mutation', publisherConnection: { __typename?: 'Connection', transport: Transport, credential: string } };

export type WatchAgentMutationVariables = Exact<{
  input: WatchAgentInput;
}>;


export type WatchAgentMutation = { __typename?: 'Mutation', watchAgent: { __typename?: 'Connection', transport: Transport, credential: string } };

export type GetCallQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetCallQuery = { __typename?: 'Query', call: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }>, participants: Array<{ __typename?: 'CallParticipant', identity: string, name: string, joinedAt: number }> } };

export type ListCallsQueryVariables = Exact<{
  filter?: InputMaybe<CallFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListCallsQuery = { __typename?: 'Query', calls: Array<{ __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> }> };

export type CallParticipantsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type CallParticipantsQuery = { __typename?: 'Query', call: { __typename?: 'Call', id: string, participants: Array<{ __typename?: 'CallParticipant', identity: string, name: string, joinedAt: number }> } };

export type MyCallInvitesQueryVariables = Exact<{ [key: string]: never; }>;


export type MyCallInvitesQuery = { __typename?: 'Query', myCallInvites: Array<{ __typename?: 'CallInvite', id: string, createdAt: string, call: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> }, inviter: { __typename?: 'User', id: string, sub: string, preferredUsername: string } }> };

export type GlobalSearchQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
}>;


export type GlobalSearchQuery = { __typename?: 'Query', streams: Array<{ __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } }> };

export type GetStreamQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetStreamQuery = { __typename?: 'Query', stream: { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, description?: string | null, live: boolean, format?: { __typename?: 'DataFormat', dtype: string, shape: Array<number>, unit?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, videoFormat?: { __typename?: 'VideoFormat', shape?: Array<number> | null, reference?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } } };

export type SearchStreamsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type SearchStreamsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Stream', value: string, label: string }> };

export type ListStreamsQueryVariables = Exact<{
  filter?: InputMaybe<StreamFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListStreamsQuery = { __typename?: 'Query', streams: Array<{ __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, description?: string | null, live: boolean, format?: { __typename?: 'DataFormat', dtype: string, shape: Array<number>, unit?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, videoFormat?: { __typename?: 'VideoFormat', shape?: Array<number> | null, reference?: string | null, axes: Array<{ __typename?: 'Axis', name: string, type: AxisType }>, calibration: Array<{ __typename?: 'Calibration', axis: string, unit: string, scale: number, offset: number }> } | null, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } }> };

export type WatchCallInvitesSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchCallInvitesSubscription = { __typename?: 'Subscription', callInvites: { __typename?: 'CallInviteEvent', delete?: string | null, create?: { __typename?: 'CallInvite', id: string, createdAt: string, call: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> }, inviter: { __typename?: 'User', id: string, sub: string, preferredUsername: string } } | null } };

export type WatchCallsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchCallsSubscription = { __typename?: 'Subscription', calls: { __typename?: 'CallEvent', create?: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> } | null, update?: { __typename?: 'Call', id: string, title: string, roomName: string, createdAt: string, participantCount: number, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, about: Array<{ __typename?: 'Structure', identifier: string, object: number }> } | null } };

export type WatchStreamsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchStreamsSubscription = { __typename?: 'Subscription', streams: { __typename?: 'StreamEvent', delete?: string | null, create?: { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } } | null, update?: { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } } | null, live?: { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, live: boolean, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } } | null, offline?: { __typename?: 'Stream', id: string, key: string, title: string, kind: StreamKind, live: boolean, agent: { __typename?: 'Agent', id: string, live: boolean, name: string, user: { __typename?: 'User', id: string, sub: string, preferredUsername: string }, client: { __typename?: 'Client', id: string, clientId: string } } } | null } };

export const CallStructureFragmentDoc = gql`
    fragment CallStructure on Structure {
  identifier
  object
}
    `;
export const CallParticipantFragmentDoc = gql`
    fragment CallParticipant on CallParticipant {
  identity
  name
  joinedAt
}
    `;
export const CallFragmentDoc = gql`
    fragment Call on Call {
  id
  title
  roomName
  createdAt
  creator {
    id
    sub
    preferredUsername
  }
  about {
    ...CallStructure
  }
  participants {
    ...CallParticipant
  }
}
    ${CallStructureFragmentDoc}
${CallParticipantFragmentDoc}`;
export const ListCallFragmentDoc = gql`
    fragment ListCall on Call {
  id
  title
  roomName
  createdAt
  creator {
    id
    sub
    preferredUsername
  }
  about {
    ...CallStructure
  }
  participantCount
}
    ${CallStructureFragmentDoc}`;
export const CallInviteFragmentDoc = gql`
    fragment CallInvite on CallInvite {
  id
  createdAt
  call {
    ...ListCall
  }
  inviter {
    id
    sub
    preferredUsername
  }
}
    ${ListCallFragmentDoc}`;
export const ConnectionFragmentDoc = gql`
    fragment Connection on Connection {
  transport
  credential
}
    `;
export const DataFormatFragmentDoc = gql`
    fragment DataFormat on DataFormat {
  dtype
  shape
  unit
  axes {
    name
    type
  }
  calibration {
    axis
    unit
    scale
    offset
  }
}
    `;
export const VideoFormatFragmentDoc = gql`
    fragment VideoFormat on VideoFormat {
  shape
  reference
  axes {
    name
    type
  }
  calibration {
    axis
    unit
    scale
    offset
  }
}
    `;
export const StreamAgentFragmentDoc = gql`
    fragment StreamAgent on Agent {
  id
  name
  user {
    id
    sub
    preferredUsername
  }
  client {
    id
    clientId
  }
}
    `;
export const StreamFragmentDoc = gql`
    fragment Stream on Stream {
  id
  key
  title
  kind
  description
  live
  format {
    ...DataFormat
  }
  videoFormat {
    ...VideoFormat
  }
  agent {
    ...StreamAgent
  }
}
    ${DataFormatFragmentDoc}
${VideoFormatFragmentDoc}
${StreamAgentFragmentDoc}`;
export const ListStreamFragmentDoc = gql`
    fragment ListStream on Stream {
  id
  key
  title
  kind
  live
  agent {
    ...StreamAgent
  }
}
    ${StreamAgentFragmentDoc}`;
export const EnsureCallDocument = gql`
    mutation EnsureCall($input: EnsureCallInput!) {
  ensureCall(input: $input) {
    ...Call
  }
}
    ${CallFragmentDoc}`;
export type EnsureCallMutationFn = Apollo.MutationFunction<EnsureCallMutation, EnsureCallMutationVariables>;

/**
 * __useEnsureCallMutation__
 *
 * To run a mutation, you first call `useEnsureCallMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useEnsureCallMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [ensureCallMutation, { data, loading, error }] = useEnsureCallMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useEnsureCallMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<EnsureCallMutation, EnsureCallMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<EnsureCallMutation, EnsureCallMutationVariables>(EnsureCallDocument, options);
      }
export type EnsureCallMutationHookResult = ReturnType<typeof useEnsureCallMutation>;
export type EnsureCallMutationResult = Apollo.MutationResult<EnsureCallMutation>;
export type EnsureCallMutationOptions = Apollo.BaseMutationOptions<EnsureCallMutation, EnsureCallMutationVariables>;
export const JoinCallDocument = gql`
    mutation JoinCall($input: JoinCallInput!) {
  joinCall(input: $input) {
    ...Connection
  }
}
    ${ConnectionFragmentDoc}`;
export type JoinCallMutationFn = Apollo.MutationFunction<JoinCallMutation, JoinCallMutationVariables>;

/**
 * __useJoinCallMutation__
 *
 * To run a mutation, you first call `useJoinCallMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useJoinCallMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [joinCallMutation, { data, loading, error }] = useJoinCallMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useJoinCallMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<JoinCallMutation, JoinCallMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<JoinCallMutation, JoinCallMutationVariables>(JoinCallDocument, options);
      }
export type JoinCallMutationHookResult = ReturnType<typeof useJoinCallMutation>;
export type JoinCallMutationResult = Apollo.MutationResult<JoinCallMutation>;
export type JoinCallMutationOptions = Apollo.BaseMutationOptions<JoinCallMutation, JoinCallMutationVariables>;
export const InviteToCallDocument = gql`
    mutation InviteToCall($input: InviteToCallInput!) {
  inviteToCall(input: $input) {
    id
  }
}
    `;
export type InviteToCallMutationFn = Apollo.MutationFunction<InviteToCallMutation, InviteToCallMutationVariables>;

/**
 * __useInviteToCallMutation__
 *
 * To run a mutation, you first call `useInviteToCallMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useInviteToCallMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [inviteToCallMutation, { data, loading, error }] = useInviteToCallMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useInviteToCallMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<InviteToCallMutation, InviteToCallMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<InviteToCallMutation, InviteToCallMutationVariables>(InviteToCallDocument, options);
      }
export type InviteToCallMutationHookResult = ReturnType<typeof useInviteToCallMutation>;
export type InviteToCallMutationResult = Apollo.MutationResult<InviteToCallMutation>;
export type InviteToCallMutationOptions = Apollo.BaseMutationOptions<InviteToCallMutation, InviteToCallMutationVariables>;
export const DismissCallInviteDocument = gql`
    mutation DismissCallInvite($input: DismissCallInviteInput!) {
  dismissCallInvite(input: $input)
}
    `;
export type DismissCallInviteMutationFn = Apollo.MutationFunction<DismissCallInviteMutation, DismissCallInviteMutationVariables>;

/**
 * __useDismissCallInviteMutation__
 *
 * To run a mutation, you first call `useDismissCallInviteMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDismissCallInviteMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [dismissCallInviteMutation, { data, loading, error }] = useDismissCallInviteMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDismissCallInviteMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DismissCallInviteMutation, DismissCallInviteMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DismissCallInviteMutation, DismissCallInviteMutationVariables>(DismissCallInviteDocument, options);
      }
export type DismissCallInviteMutationHookResult = ReturnType<typeof useDismissCallInviteMutation>;
export type DismissCallInviteMutationResult = Apollo.MutationResult<DismissCallInviteMutation>;
export type DismissCallInviteMutationOptions = Apollo.BaseMutationOptions<DismissCallInviteMutation, DismissCallInviteMutationVariables>;
export const DeclareStreamsDocument = gql`
    mutation DeclareStreams($input: DeclareStreamsInput!) {
  declareStreams(input: $input) {
    ...Stream
  }
}
    ${StreamFragmentDoc}`;
export type DeclareStreamsMutationFn = Apollo.MutationFunction<DeclareStreamsMutation, DeclareStreamsMutationVariables>;

/**
 * __useDeclareStreamsMutation__
 *
 * To run a mutation, you first call `useDeclareStreamsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeclareStreamsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [declareStreamsMutation, { data, loading, error }] = useDeclareStreamsMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDeclareStreamsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeclareStreamsMutation, DeclareStreamsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeclareStreamsMutation, DeclareStreamsMutationVariables>(DeclareStreamsDocument, options);
      }
export type DeclareStreamsMutationHookResult = ReturnType<typeof useDeclareStreamsMutation>;
export type DeclareStreamsMutationResult = Apollo.MutationResult<DeclareStreamsMutation>;
export type DeclareStreamsMutationOptions = Apollo.BaseMutationOptions<DeclareStreamsMutation, DeclareStreamsMutationVariables>;
export const PublisherConnectionDocument = gql`
    mutation PublisherConnection {
  publisherConnection {
    ...Connection
  }
}
    ${ConnectionFragmentDoc}`;
export type PublisherConnectionMutationFn = Apollo.MutationFunction<PublisherConnectionMutation, PublisherConnectionMutationVariables>;

/**
 * __usePublisherConnectionMutation__
 *
 * To run a mutation, you first call `usePublisherConnectionMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePublisherConnectionMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [publisherConnectionMutation, { data, loading, error }] = usePublisherConnectionMutation({
 *   variables: {
 *   },
 * });
 */
export function usePublisherConnectionMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PublisherConnectionMutation, PublisherConnectionMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PublisherConnectionMutation, PublisherConnectionMutationVariables>(PublisherConnectionDocument, options);
      }
export type PublisherConnectionMutationHookResult = ReturnType<typeof usePublisherConnectionMutation>;
export type PublisherConnectionMutationResult = Apollo.MutationResult<PublisherConnectionMutation>;
export type PublisherConnectionMutationOptions = Apollo.BaseMutationOptions<PublisherConnectionMutation, PublisherConnectionMutationVariables>;
export const WatchAgentDocument = gql`
    mutation WatchAgent($input: WatchAgentInput!) {
  watchAgent(input: $input) {
    ...Connection
  }
}
    ${ConnectionFragmentDoc}`;
export type WatchAgentMutationFn = Apollo.MutationFunction<WatchAgentMutation, WatchAgentMutationVariables>;

/**
 * __useWatchAgentMutation__
 *
 * To run a mutation, you first call `useWatchAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useWatchAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [watchAgentMutation, { data, loading, error }] = useWatchAgentMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useWatchAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<WatchAgentMutation, WatchAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<WatchAgentMutation, WatchAgentMutationVariables>(WatchAgentDocument, options);
      }
export type WatchAgentMutationHookResult = ReturnType<typeof useWatchAgentMutation>;
export type WatchAgentMutationResult = Apollo.MutationResult<WatchAgentMutation>;
export type WatchAgentMutationOptions = Apollo.BaseMutationOptions<WatchAgentMutation, WatchAgentMutationVariables>;
export const GetCallDocument = gql`
    query GetCall($id: ID!) {
  call(id: $id) {
    ...Call
  }
}
    ${CallFragmentDoc}`;

/**
 * __useGetCallQuery__
 *
 * To run a query within a React component, call `useGetCallQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetCallQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetCallQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetCallQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetCallQuery, GetCallQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetCallQuery, GetCallQueryVariables>(GetCallDocument, options);
      }
export function useGetCallLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetCallQuery, GetCallQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetCallQuery, GetCallQueryVariables>(GetCallDocument, options);
        }
export type GetCallQueryHookResult = ReturnType<typeof useGetCallQuery>;
export type GetCallLazyQueryHookResult = ReturnType<typeof useGetCallLazyQuery>;
export type GetCallQueryResult = Apollo.QueryResult<GetCallQuery, GetCallQueryVariables>;
export const ListCallsDocument = gql`
    query ListCalls($filter: CallFilter, $pagination: OffsetPaginationInput) {
  calls(filters: $filter, pagination: $pagination, order: {createdAt: DESC}) {
    ...ListCall
  }
}
    ${ListCallFragmentDoc}`;

/**
 * __useListCallsQuery__
 *
 * To run a query within a React component, call `useListCallsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListCallsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListCallsQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListCallsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListCallsQuery, ListCallsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListCallsQuery, ListCallsQueryVariables>(ListCallsDocument, options);
      }
export function useListCallsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListCallsQuery, ListCallsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListCallsQuery, ListCallsQueryVariables>(ListCallsDocument, options);
        }
export type ListCallsQueryHookResult = ReturnType<typeof useListCallsQuery>;
export type ListCallsLazyQueryHookResult = ReturnType<typeof useListCallsLazyQuery>;
export type ListCallsQueryResult = Apollo.QueryResult<ListCallsQuery, ListCallsQueryVariables>;
export const CallParticipantsDocument = gql`
    query CallParticipants($id: ID!) {
  call(id: $id) {
    id
    participants {
      ...CallParticipant
    }
  }
}
    ${CallParticipantFragmentDoc}`;

/**
 * __useCallParticipantsQuery__
 *
 * To run a query within a React component, call `useCallParticipantsQuery` and pass it any options that fit your needs.
 * When your component renders, `useCallParticipantsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useCallParticipantsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useCallParticipantsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<CallParticipantsQuery, CallParticipantsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<CallParticipantsQuery, CallParticipantsQueryVariables>(CallParticipantsDocument, options);
      }
export function useCallParticipantsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<CallParticipantsQuery, CallParticipantsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<CallParticipantsQuery, CallParticipantsQueryVariables>(CallParticipantsDocument, options);
        }
export type CallParticipantsQueryHookResult = ReturnType<typeof useCallParticipantsQuery>;
export type CallParticipantsLazyQueryHookResult = ReturnType<typeof useCallParticipantsLazyQuery>;
export type CallParticipantsQueryResult = Apollo.QueryResult<CallParticipantsQuery, CallParticipantsQueryVariables>;
export const MyCallInvitesDocument = gql`
    query MyCallInvites {
  myCallInvites {
    ...CallInvite
  }
}
    ${CallInviteFragmentDoc}`;

/**
 * __useMyCallInvitesQuery__
 *
 * To run a query within a React component, call `useMyCallInvitesQuery` and pass it any options that fit your needs.
 * When your component renders, `useMyCallInvitesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMyCallInvitesQuery({
 *   variables: {
 *   },
 * });
 */
export function useMyCallInvitesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MyCallInvitesQuery, MyCallInvitesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MyCallInvitesQuery, MyCallInvitesQueryVariables>(MyCallInvitesDocument, options);
      }
export function useMyCallInvitesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MyCallInvitesQuery, MyCallInvitesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MyCallInvitesQuery, MyCallInvitesQueryVariables>(MyCallInvitesDocument, options);
        }
export type MyCallInvitesQueryHookResult = ReturnType<typeof useMyCallInvitesQuery>;
export type MyCallInvitesLazyQueryHookResult = ReturnType<typeof useMyCallInvitesLazyQuery>;
export type MyCallInvitesQueryResult = Apollo.QueryResult<MyCallInvitesQuery, MyCallInvitesQueryVariables>;
export const GlobalSearchDocument = gql`
    query GlobalSearch($search: String) {
  streams(filters: {search: $search}) {
    ...ListStream
  }
}
    ${ListStreamFragmentDoc}`;

/**
 * __useGlobalSearchQuery__
 *
 * To run a query within a React component, call `useGlobalSearchQuery` and pass it any options that fit your needs.
 * When your component renders, `useGlobalSearchQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGlobalSearchQuery({
 *   variables: {
 *      search: // value for 'search'
 *   },
 * });
 */
export function useGlobalSearchQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GlobalSearchQuery, GlobalSearchQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GlobalSearchQuery, GlobalSearchQueryVariables>(GlobalSearchDocument, options);
      }
export function useGlobalSearchLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GlobalSearchQuery, GlobalSearchQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GlobalSearchQuery, GlobalSearchQueryVariables>(GlobalSearchDocument, options);
        }
export type GlobalSearchQueryHookResult = ReturnType<typeof useGlobalSearchQuery>;
export type GlobalSearchLazyQueryHookResult = ReturnType<typeof useGlobalSearchLazyQuery>;
export type GlobalSearchQueryResult = Apollo.QueryResult<GlobalSearchQuery, GlobalSearchQueryVariables>;
export const GetStreamDocument = gql`
    query GetStream($id: ID!) {
  stream(id: $id) {
    ...Stream
  }
}
    ${StreamFragmentDoc}`;

/**
 * __useGetStreamQuery__
 *
 * To run a query within a React component, call `useGetStreamQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetStreamQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetStreamQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetStreamQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetStreamQuery, GetStreamQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetStreamQuery, GetStreamQueryVariables>(GetStreamDocument, options);
      }
export function useGetStreamLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetStreamQuery, GetStreamQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetStreamQuery, GetStreamQueryVariables>(GetStreamDocument, options);
        }
export type GetStreamQueryHookResult = ReturnType<typeof useGetStreamQuery>;
export type GetStreamLazyQueryHookResult = ReturnType<typeof useGetStreamLazyQuery>;
export type GetStreamQueryResult = Apollo.QueryResult<GetStreamQuery, GetStreamQueryVariables>;
export const SearchStreamsDocument = gql`
    query SearchStreams($search: String, $values: [ID!]) {
  options: streams(
    filters: {search: $search, ids: $values}
    pagination: {limit: 10}
  ) {
    value: id
    label: title
  }
}
    `;

/**
 * __useSearchStreamsQuery__
 *
 * To run a query within a React component, call `useSearchStreamsQuery` and pass it any options that fit your needs.
 * When your component renders, `useSearchStreamsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSearchStreamsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *   },
 * });
 */
export function useSearchStreamsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<SearchStreamsQuery, SearchStreamsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SearchStreamsQuery, SearchStreamsQueryVariables>(SearchStreamsDocument, options);
      }
export function useSearchStreamsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SearchStreamsQuery, SearchStreamsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SearchStreamsQuery, SearchStreamsQueryVariables>(SearchStreamsDocument, options);
        }
export type SearchStreamsQueryHookResult = ReturnType<typeof useSearchStreamsQuery>;
export type SearchStreamsLazyQueryHookResult = ReturnType<typeof useSearchStreamsLazyQuery>;
export type SearchStreamsQueryResult = Apollo.QueryResult<SearchStreamsQuery, SearchStreamsQueryVariables>;
export const ListStreamsDocument = gql`
    query ListStreams($filter: StreamFilter, $pagination: OffsetPaginationInput) {
  streams(filters: $filter, pagination: $pagination) {
    ...Stream
  }
}
    ${StreamFragmentDoc}`;

/**
 * __useListStreamsQuery__
 *
 * To run a query within a React component, call `useListStreamsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListStreamsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListStreamsQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListStreamsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListStreamsQuery, ListStreamsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListStreamsQuery, ListStreamsQueryVariables>(ListStreamsDocument, options);
      }
export function useListStreamsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListStreamsQuery, ListStreamsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListStreamsQuery, ListStreamsQueryVariables>(ListStreamsDocument, options);
        }
export type ListStreamsQueryHookResult = ReturnType<typeof useListStreamsQuery>;
export type ListStreamsLazyQueryHookResult = ReturnType<typeof useListStreamsLazyQuery>;
export type ListStreamsQueryResult = Apollo.QueryResult<ListStreamsQuery, ListStreamsQueryVariables>;
export const WatchCallInvitesDocument = gql`
    subscription WatchCallInvites {
  callInvites {
    create {
      ...CallInvite
    }
    delete
  }
}
    ${CallInviteFragmentDoc}`;

/**
 * __useWatchCallInvitesSubscription__
 *
 * To run a query within a React component, call `useWatchCallInvitesSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchCallInvitesSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchCallInvitesSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchCallInvitesSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchCallInvitesSubscription, WatchCallInvitesSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchCallInvitesSubscription, WatchCallInvitesSubscriptionVariables>(WatchCallInvitesDocument, options);
      }
export type WatchCallInvitesSubscriptionHookResult = ReturnType<typeof useWatchCallInvitesSubscription>;
export type WatchCallInvitesSubscriptionResult = Apollo.SubscriptionResult<WatchCallInvitesSubscription>;
export const WatchCallsDocument = gql`
    subscription WatchCalls {
  calls {
    create {
      ...ListCall
    }
    update {
      ...ListCall
    }
  }
}
    ${ListCallFragmentDoc}`;

/**
 * __useWatchCallsSubscription__
 *
 * To run a query within a React component, call `useWatchCallsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchCallsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchCallsSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchCallsSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchCallsSubscription, WatchCallsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchCallsSubscription, WatchCallsSubscriptionVariables>(WatchCallsDocument, options);
      }
export type WatchCallsSubscriptionHookResult = ReturnType<typeof useWatchCallsSubscription>;
export type WatchCallsSubscriptionResult = Apollo.SubscriptionResult<WatchCallsSubscription>;
export const WatchStreamsDocument = gql`
    subscription WatchStreams {
  streams {
    create {
      ...ListStream
    }
    update {
      ...ListStream
    }
    delete
    live {
      ...ListStream
      agent {
        id
        live
      }
    }
    offline {
      ...ListStream
      agent {
        id
        live
      }
    }
  }
}
    ${ListStreamFragmentDoc}`;

/**
 * __useWatchStreamsSubscription__
 *
 * To run a query within a React component, call `useWatchStreamsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchStreamsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchStreamsSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchStreamsSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchStreamsSubscription, WatchStreamsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchStreamsSubscription, WatchStreamsSubscriptionVariables>(WatchStreamsDocument, options);
      }
export type WatchStreamsSubscriptionHookResult = ReturnType<typeof useWatchStreamsSubscription>;
export type WatchStreamsSubscriptionResult = Apollo.SubscriptionResult<WatchStreamsSubscription>;