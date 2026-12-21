import { VIEW_META } from "../bank/viewMeta";
import { MAILBOX_META } from "../kuvert/mailboxMeta";

/**
 * pokket's modules as plain data — orkestrator's `defineModule` +
 * `NavLinkDecl` (core/modules/host/define.ts). The sidebar draws its grid and
 * each module's links from this, and the search palette its "Go to" and
 * "Pages". Icons are names, resolved in `registry.ts`, so this file (and the
 * tabs and search that use it) stays free of UI.
 */
export type NavLinkDecl = {
  label: string;
  /** pathname, optionally with a query (`/mail?box=unread`). */
  route: string;
  /** Search-only words. */
  keywords?: readonly string[];
  /** Heading among the module's links; first appearance sets the order. */
  group?: string;
  /** One line under the label; a group whose links have none renders as chips. */
  description?: string;
  icon?: string;
  /** The module's landing page: the links' header, not a row. */
  home?: boolean;
  /** Shown only to who holds one of these roles in the organization (`lib/lok/roles`); an admin sees all. */
  roles?: string | readonly string[];
};

export type ModuleDecl = {
  key: string;
  label: string;
  icon: string;
  /** One line on what it holds, under its name on its home page. */
  description?: string;
  /** The fakts service it needs; absent for modules of the device itself. */
  serviceKey?: string;
  /** Where "Open ›" goes when no link is marked `home`. */
  route: string;
  navLinks: NavLinkDecl[];
  /** Pages that belong to it though no link names them: details reached from inside it (`/implementations`). */
  detailRoutes?: readonly string[];
};

const MAILBOX_ICONS: Record<string, string> = { inbox: "inbox", unread: "mail-open", flagged: "flag", sent: "send" };
const VIEW_ICONS: Record<string, string> = { recent: "receipt", spends: "trending-down", income: "trending-up" };

export const MODULE_CATALOG: ModuleDecl[] = [
  { key: "home", label: "Home", icon: "home", route: "/", navLinks: [] },
  /* The organization and its people (lok), as orkestrator's Team: who is in
     it and what they may do, what waits on an admin, the apps allowed to act
     for you, what was reported. The rest is the admin's: every account,
     app, client, service and device lok knows. */
  {
    key: "team",
    label: "Team",
    icon: "users",
    description: "Your organization: its people, invites, requests to join, and what runs in it.",
    serviceKey: "lok",
    route: "/team",
    navLinks: [
      { label: "Team", route: "/team", home: true, keywords: ["members", "people", "organization", "invites", "roles", "lok"] },
      { label: "Collaborations", route: "/team/collaborations", group: "Team", icon: "handshake", description: "What guests are let in to", keywords: ["share", "guests", "links"] },
      { label: "Mandates", route: "/team/mandates", group: "Team", icon: "key-round", description: "Apps allowed to act as you", keywords: ["approvals", "revoke", "installed apps"] },
      { label: "Bug reports", route: "/team/bugreports", group: "Team", icon: "bug", description: "What people reported from inside an app", keywords: ["issues", "problems", "feedback"] },
      { label: "Users", route: "/team/users", group: "Admin", icon: "user", description: "Every account", keywords: ["accounts", "people"], roles: "admin" },
      { label: "Apps", route: "/team/apps", group: "Admin", icon: "app-window", description: "Registered apps and their releases", keywords: ["releases", "versions"], roles: "admin" },
      { label: "Clients", route: "/team/clients", group: "Admin", icon: "plug", description: "Every registered client", keywords: ["oauth", "installs"], roles: "admin" },
      { label: "Services", route: "/team/services", group: "Admin", icon: "server", description: "Known service types", roles: "admin" },
      { label: "Instances", route: "/team/instances", group: "Admin", icon: "boxes", description: "Deployed services", keywords: ["deployments"], roles: "admin" },
      { label: "Devices", route: "/team/devices", group: "Admin", icon: "cpu", description: "Compute nodes", keywords: ["compute", "nodes", "machines"], roles: "admin" },
    ],
  },
  {
    key: "mail",
    label: "Mail",
    icon: "mail",
    description: "Your mail and the tasks it brings, across every mailbox.",
    serviceKey: "kuvert",
    route: "/mail",
    navLinks: [
      { label: "All Inboxes", route: "/mail", home: true, keywords: MAILBOX_META[0].keywords },
      ...MAILBOX_META.filter((box) => box.key !== "inbox").map((box) => ({
        label: box.label,
        route: `/mail?box=${box.key}`,
        group: "Mail",
        icon: MAILBOX_ICONS[box.key],
        keywords: box.keywords,
      })),
    ],
  },
  {
    key: "bank",
    label: "Bank",
    icon: "landmark",
    description: "Your accounts, bookings and budgets, synced read-only from your banks.",
    serviceKey: "bank",
    route: "/bank",
    navLinks: [
      { label: "Overview", route: "/bank", home: true, keywords: ["money", "accounts", "balance"] },
      ...VIEW_META.map((view) => ({
        label: view.label,
        route: `/bank?view=${view.key}`,
        group: "Explore",
        icon: VIEW_ICONS[view.key],
        description: view.description,
        keywords: ["bank", "money", "transactions", ...view.keywords],
      })),
    ],
  },
  {
    key: "tasks",
    label: "Tasks",
    icon: "list-checks",
    description: "Run what your apps can do, and follow what they are doing.",
    serviceKey: "rekuest",
    route: "/tasks",
    detailRoutes: ["/implementations"],
    navLinks: [
      { label: "Tasks", route: "/tasks", home: true, keywords: ["rekuest", "jobs", "assignations"] },
      {
        label: "Actions",
        route: "/actions",
        group: "Run",
        icon: "play",
        description: "What the organization's apps can do",
        keywords: ["rekuest", "run", "assign", "functions", "start"],
      },
      {
        label: "Agents",
        route: "/agents",
        group: "Run",
        icon: "bot",
        description: "The apps that run actions, and what each offers",
        keywords: ["rekuest", "apps", "workers", "implementations", "clients"],
      },
      {
        label: "Bloks",
        route: "/bloks",
        group: "Run",
        icon: "layout-dashboard",
        description: "Interfaces your agents provide",
        keywords: ["rekuest", "blok", "ui", "dashboard", "panel", "interface"],
      },
      {
        label: "Spaces",
        route: "/spaces",
        group: "Run",
        icon: "box",
        description: "Rooms your devices stand in, in 3D, with the runs drawn over them",
        keywords: ["rekuest", "space", "room", "3d", "placement", "lab"],
      },
    ],
  },
  /* A module of rekuest's, as Knowledge is of mikro's: what is planned and
     booked gets its own place, and its own page on Home. */
  {
    key: "calendar",
    label: "Calendar",
    icon: "calendar-days",
    description: "What is planned, what is booked, and what people ran each day.",
    serviceKey: "rekuest",
    route: "/calendar",
    navLinks: [
      {
        label: "Calendar",
        route: "/calendar",
        home: true,
        keywords: ["rekuest", "calendar", "plan", "schedule", "booking", "bookings", "agenda", "month", "week"],
      },
    ],
  },
  {
    key: "streams",
    label: "Streams",
    icon: "radio",
    description: "Live video: what your organization streams, and this phone's camera.",
    serviceKey: "lovekit",
    route: "/streams",
    navLinks: [
      { label: "Streams", route: "/streams", home: true, keywords: ["live", "broadcast", "video"] },
      {
        label: "Stream this camera",
        route: "/stream/start",
        group: "Live",
        icon: "radio-tower",
        description: "Stream this phone's camera",
        keywords: ["camera", "stream", "go live"],
      },
    ],
  },
  {
    key: "calls",
    label: "Calls",
    icon: "phone",
    description: "Calls in your organization, and the invitations to them.",
    serviceKey: "lovekit",
    route: "/calls",
    navLinks: [{ label: "Calls", route: "/calls", home: true, keywords: ["call", "video", "meeting", "lovekit"] }],
  },
  {
    key: "chat",
    label: "Chat",
    icon: "message-circle",
    description: "Chat with agents about your data, experiments or anything else.",
    serviceKey: "alpaka",
    route: "/alpaka",
    navLinks: [{ label: "Chat", route: "/alpaka", home: true, keywords: ["alpaka", "assistant", "llm", "ai", "rooms", "messages"] }],
  },
  {
    key: "mikro",
    label: "Mikro",
    icon: "microscope",
    description: "Your images, tables, meshes and annotations in one place.",
    serviceKey: "mikro",
    route: "/mikro",
    navLinks: [
      { label: "Mikro", route: "/mikro", home: true, keywords: ["microscopy", "images", "data"] },
      {
        label: "Datasets",
        route: "/mikro/arraydatasets",
        group: "Browse",
        icon: "image",
        description: "Images and volumes",
        keywords: ["images", "arrays", "volumes", "microscopy"],
      },
      {
        label: "Lenses",
        route: "/mikro/lenses",
        group: "Browse",
        icon: "scan-search",
        description: "Crops and selections",
        keywords: ["crop", "selection", "roi"],
      },
      {
        label: "Folders",
        route: "/mikro/folders",
        group: "Browse",
        icon: "folder",
        description: "How the data is organised",
        keywords: ["directories"],
      },
      {
        label: "Files",
        route: "/mikro/files",
        group: "Browse",
        icon: "file",
        description: "Uploaded raw files",
        keywords: ["uploads", "raw", "czi", "tiff"],
      },
      {
        label: "Scenes",
        route: "/mikro/scenes",
        group: "Browse",
        icon: "layers",
        description: "Composed views and their pictures",
        keywords: ["snapshots", "viewer"],
      },
      {
        label: "Tables",
        route: "/mikro/tabledatasets",
        group: "Browse",
        icon: "table-2",
        description: "Measurement tables",
        keywords: ["parquet", "measurements"],
      },
      {
        label: "Charts",
        route: "/mikro/charts",
        group: "Browse",
        icon: "chart-line",
        description: "Plots along one axis",
        keywords: ["plots", "traces"],
      },
      {
        label: "Annotations",
        route: "/mikro/annotations",
        group: "Browse",
        icon: "shapes",
        description: "Shapes drawn on scenes",
        keywords: ["roi", "shapes", "regions"],
      },
    ],
  },
  /* Electrophysiology and modelling, orkestrator's elektro read on a phone:
     recordings, neuron models and simulations. The editors stay on the desktop. */
  {
    key: "elektro",
    label: "Elektro",
    icon: "zap",
    description: "Electrophysiology and modelling: recordings, neuron models and simulations.",
    serviceKey: "elektro",
    route: "/elektro",
    navLinks: [
      { label: "Elektro", route: "/elektro", home: true, keywords: ["electrophysiology", "ephys", "neuron", "modelling"] },
      {
        label: "Experiments",
        route: "/elektro/experiments",
        group: "Neuron",
        icon: "flask-conical",
        description: "Recorded experiments",
        keywords: ["timeline", "traces", "layers"],
      },
      {
        label: "Neuron models",
        route: "/elektro/neuronmodels",
        group: "Neuron",
        icon: "network",
        description: "Morphologies and models",
        keywords: ["neuron", "morphology", "cells", "sections"],
      },
      {
        label: "Model Collections",
        route: "/elektro/modelcollections",
        group: "Neuron",
        icon: "box",
        description: "Grouped neuron models",
        keywords: ["collections", "comparisons"],
      },
      {
        label: "Mechanisms",
        route: "/elektro/mechanisms",
        group: "Neuron",
        icon: "zap",
        description: "Channel mechanisms",
        keywords: ["channels", "mod", "nmodl"],
      },
      {
        label: "Datasets",
        route: "/elektro/arraydatasets",
        group: "Ephys",
        icon: "chart-line",
        description: "Recorded and simulated traces",
        keywords: ["recordings", "traces", "simulations", "sweeps"],
      },
      {
        label: "Files",
        route: "/elektro/files",
        group: "Ephys",
        icon: "file",
        description: "Uploaded raw files",
        keywords: ["uploads", "raw", "abf", "nwb"],
      },
    ],
  },
  /* A module of mikro's, as orkestrator's rail has it: one service can make
     several modules. The things data is about lives in mikro, but is its own
     place, with its own page on Home. */
  {
    key: "knowledge",
    label: "Knowledge",
    icon: "network",
    description: "The things your data is about, and what kinds of things there are.",
    serviceKey: "mikro",
    route: "/mikro/entities",
    navLinks: [
      {
        label: "Entities",
        route: "/mikro/entities",
        home: true,
        icon: "box",
        description: "Animals, slices, cells: the things data is about",
        keywords: ["knowledge", "specimens", "samples", "animals", "things"],
      },
      {
        label: "Kinds",
        route: "/mikro/entitykinds",
        group: "Knowledge",
        icon: "tag",
        description: "What kinds of things there are",
        keywords: ["knowledge", "entity kinds", "types", "categories"],
      },
      {
        label: "Scan",
        route: "/mikro/scan",
        group: "Knowledge",
        icon: "scan-line",
        description: "Find a thing by the code on it, or give it one",
        keywords: ["qr code", "barcode", "data matrix", "datamatrix", "ecc200", "label", "tube", "camera"],
      },
      {
        label: "Protocols",
        route: "/mikro/protocols",
        group: "Knowledge",
        icon: "clipboard-list",
        description: "Written steps: read them, and perform one with the things at hand",
        keywords: ["procedures", "recipes", "perform", "run", "record", "steps", "methods"],
      },
      {
        label: "Storage",
        route: "/mikro/storages",
        group: "Knowledge",
        icon: "refrigerator",
        description: "Where things are kept: freezers, racks, boxes",
        keywords: ["freezer", "fridge", "box", "rack", "where", "location", "slot", "cryobox"],
      },
      {
        label: "Storage types",
        route: "/mikro/storagetypes",
        group: "Knowledge",
        icon: "layout-template",
        description: "Templates a storage is made from: a 9 × 9 cryobox, a 5-shelf rack",
        keywords: ["storage classes", "templates", "cryobox", "layouts"],
      },
    ],
  },
  {
    key: "lokate",
    label: "Lokate",
    icon: "map-pinned",
    description: "A copy of your location timeline on your organization's server, readable by you alone.",
    serviceKey: "lokate",
    route: "/lokate",
    navLinks: [
      {
        label: "Lokate",
        route: "/lokate",
        home: true,
        keywords: ["backup", "sync", "timeline", "location", "server"],
      },
    ],
  },
  // Last: everything of this phone itself, not of the organization — as
  // orkestrator keeps its rail for services and the rest behind settings.
  {
    key: "settings",
    label: "Settings",
    icon: "settings",
    description: "This phone and the app: notifications, timeline, Wi-Fi, device setup and Home's modules.",
    route: "/settings",
    navLinks: [
      {
        label: "Settings",
        route: "/settings",
        home: true,
        keywords: ["preferences", "push", "notifications", "permissions", "location", "device", "this phone", "sort", "order", "modules", "hide", "turn off"],
      },
      {
        label: "Timeline",
        route: "/timeline",
        group: "On this phone",
        icon: "route",
        description: "Where you have been, stored here",
        keywords: ["location", "places", "trips", "history", "map", "gps"],
      },
      {
        label: "Notifications",
        route: "/notifications",
        group: "On this phone",
        icon: "bell",
        description: "What reached this phone",
        keywords: ["alerts", "push"],
      },
      { label: "Wi-Fi profiles", route: "/wifi", group: "Wi-Fi", icon: "wifi", keywords: ["network", "wlan"] },
      { label: "Eduroam", route: "/wifi/eduroam", group: "Wi-Fi", icon: "wifi", keywords: ["university", "wifi"] },
      { label: "Standard Wi-Fi", route: "/wifi/standard", group: "Wi-Fi", icon: "wifi", keywords: ["wpa", "wifi"] },
      {
        label: "Provision",
        route: "/provision",
        group: "Setup",
        icon: "bluetooth",
        description: "Set up a device over Bluetooth",
        keywords: ["bluetooth", "ble", "device"],
      },
      {
        label: "Mesh",
        route: "/mesh",
        group: "Setup",
        icon: "network",
        description: "The organization's private network",
        keywords: ["tailscale", "vpn", "tailnet"],
      },
      {
        label: "Debug",
        route: "/debug",
        group: "App",
        icon: "bug",
        description: "What went wrong, and why",
        keywords: ["logs", "errors", "diagnostics"],
      },
    ],
  },
];

export const moduleByKey = (key: string) => MODULE_CATALOG.find((m) => m.key === key);

/** The pathname of a route, without its query. */
export const pathOf = (route: string) => route.split("?")[0] || "/";

/** The query of a route as a record (`/mail?box=unread` → `{ box: "unread" }`). */
export const queryOf = (route: string): Record<string, string> => {
  const query = route.split("?")[1];
  if (!query) return {};
  return Object.fromEntries(
    query
      .split("&")
      .filter(Boolean)
      .map((pair) => {
        const [k, v = ""] = pair.split("=");
        return [decodeURIComponent(k), decodeURIComponent(v)];
      }),
  );
};

/** A route from a pathname and its params (expo-router's search params). */
export const routeOf = (pathname: string, params: Record<string, string | string[] | undefined>): string => {
  const query = Object.entries(params)
    .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "")
    // Dynamic segments (`[id]`) come as params too; only real query params stay.
    .filter(([key, value]) => !pathname.split("/").includes(value) || key === "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return query ? `${pathname}?${query}` : pathname;
};

/** Which module a page belongs to: the longest route prefix, else Home. */
export const moduleForPath = <M extends ModuleDecl>(pathname: string, modules: readonly M[]): M | undefined => {
  let best: M | undefined;
  let bestLength = -1;
  for (const module of modules) {
    for (const route of [module.route, ...module.navLinks.map((l) => l.route), ...(module.detailRoutes ?? [])]) {
      const path = pathOf(route);
      const matches = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
      if (matches && path.length > bestLength) {
        best = module;
        bestLength = path.length;
      }
    }
  }
  return best ?? modules.find((m) => m.key === "home");
};

/** The query params a module's links switch on, e.g. `box` for Mail. */
export const linkParams = (module: Pick<ModuleDecl, "navLinks">): string[] => [
  ...new Set(module.navLinks.flatMap((link) => Object.keys(queryOf(link.route)))),
];

/**
 * Is `route` the page on show? Its path must match and every param it names
 * too; a link without a query only matches while none of its siblings'
 * params is set (so "All Inboxes" is not lit while "Unread" is shown).
 */
export const isRouteActive = (
  route: string,
  pathname: string,
  params: Record<string, string | string[] | undefined>,
  siblingParams: string[] = [],
): boolean => {
  if (pathOf(route) !== pathname) return false;
  const query = queryOf(route);
  const keys = Object.keys(query);
  if (keys.length === 0) return siblingParams.every((key) => !params[key]);
  return keys.every((key) => params[key] === query[key]);
};

