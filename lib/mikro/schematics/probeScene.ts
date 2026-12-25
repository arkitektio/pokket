import { ENERGY, type IsoScene, type SchematicDetail, type SchematicHotspot, type SchematicLabel, type SchematicShape } from "./scene";
import { boxFaces, project, ring, type Point, type Vec3 } from "./iso";
import type { InspectSection } from "./inspection";

/**
 * A silicon probe as it recorded something: its shank down in the tissue, the
 * contacts along it, the headstage on top. The tissue is context, and how deep
 * the shank was in it is not recorded. What stimulated stands beside it, with
 * no wire drawn: a recording says that it did, not where.
 */
export type ProbePartLike = {
  id: string;
  name: string;
  /** The one or two settings written beside it. */
  caption?: string | null;
  details: SchematicDetail[];
};

export type ProbeLike = ProbePartLike & {
  contacts?: number | null;
  /** It is the one that recorded this. */
  read: boolean;
};

export type ProbeStateLike = {
  probes: readonly ProbeLike[];
  headstage?: ProbePartLike | null;
  reference?: ProbePartLike | null;
  stimulators?: readonly ProbePartLike[];
};

const TISSUE: Vec3 = [3, 1.7, 1.9];
const TOP = TISSUE[1] / 2;
const SHANK_WIDTH = 0.3;
const SHANK_TOP = 1.75;
const SHANK_END = -0.5;
const SHANK_STEP = 0.75;
const HEAD_HEIGHT = 0.5;
/** More probes than this do not fit; more contacts would be a grey bar. */
const MOST_PROBES = 3;
const MOST_CONTACTS = 26;
const CONTACT_STEP = 0.125;

/** The contacts there is room for, in two staggered columns from the tip up. */
const contactsOf = (x: number, count: number): Vec3[] =>
  Array.from({ length: Math.min(count, MOST_CONTACTS) }, (_, index) => [
    x + (count === 1 ? 0 : index % 2 === 0 ? -0.07 : 0.07),
    SHANK_END + 0.08 + Math.floor(index / 2) * CONTACT_STEP + (index % 2) * (CONTACT_STEP / 2),
    0,
  ]);

const counted = (count: number) => `${count} ${count === 1 ? "contact" : "contacts"}`;

export const buildProbeScene = ({ probes, headstage, reference, stimulators = [] }: ProbeStateLike): IsoScene => {
  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];
  // The one that recorded this is always among those drawn, and in front.
  const drawn = [...probes].sort((a, b) => Number(b.read) - Number(a.read)).slice(0, MOST_PROBES).reverse();

  shapes.push({ type: "solid", id: "tissue", faces: boxFaces([0, 0, 0], TISSUE), style: "ghost" });

  drawn.forEach((probe, index) => {
    const x = (index - (drawn.length - 1) / 2) * SHANK_STEP;
    const half = SHANK_WIDTH / 2;
    const blade: Vec3[] = [
      [x - half, SHANK_TOP, 0],
      [x + half, SHANK_TOP, 0],
      [x + half, SHANK_END, 0],
      [x, SHANK_END - 0.32, 0],
      [x - half, SHANK_END, 0],
    ];
    shapes.push({
      type: "solid",
      id: probe.id,
      part: probe.id,
      faces: [{ shade: "right", points: blade.map(project) }],
      style: probe.read ? "solid" : "ghost",
    });
    contactsOf(x, probe.contacts ?? 0).forEach((contact, place) =>
      shapes.push({
        type: "solid",
        id: `${probe.id}-contact-${place}`,
        part: probe.id,
        faces: [{ shade: "flat", points: ring(contact, [0, 0, 1], 0.032, 10) }],
        style: probe.read ? "tint" : "ghost",
        color: probe.read ? ENERGY : undefined,
        fillOpacity: probe.read ? 0.95 : undefined,
      }),
    );
    if (probe.read && probe.contacts) {
      labels.push({ id: probe.id, part: probe.id, at: project([x + half, 0.1, 0]), place: "right", text: counted(probe.contacts) });
    }
    hotspots.push({
      part: probe.id,
      at: project([x, 0, 0]),
      hover: { title: probe.name, kind: probe.read ? "probe" : "probe, did not record this", details: probe.details },
    });
  });

  // --- What they plug into: one housing over all of them.
  const head: Vec3 = [0, SHANK_TOP + HEAD_HEIGHT / 2, 0];
  const headWidth = 0.8 + (drawn.length - 1) * SHANK_STEP;
  shapes.push({
    type: "solid",
    id: "headstage",
    part: headstage?.id,
    faces: boxFaces(head, [headWidth, HEAD_HEIGHT, 0.4]),
    style: headstage ? "solid" : "ghost",
  });
  if (headstage) {
    if (headstage.caption) {
      labels.push({ id: headstage.id, part: headstage.id, at: project([headWidth / 2, head[1], 0]), place: "right", text: headstage.caption });
    }
    hotspots.push({ part: headstage.id, at: project(head), hover: { title: headstage.name, kind: "headstage", details: headstage.details } });
  }

  // --- The reference: a pin at the surface.
  if (reference) {
    const at: Vec3 = [-1.15, TOP + 0.2, 0.65];
    shapes.push({ type: "solid", id: reference.id, part: reference.id, faces: boxFaces(at, [0.1, 0.62, 0.1]), style: "solid" });
    labels.push({ id: reference.id, part: reference.id, at: project([at[0], at[1] + 0.31, at[2]]), place: "above", text: reference.name });
    hotspots.push({ part: reference.id, at: project(at), hover: { title: reference.name, kind: "reference", details: reference.details } });
  }

  // --- What stimulated, on the table beside it.
  stimulators.forEach((one, index) => {
    const at: Vec3 = [2.7, -TOP + 0.25, -0.9 - index * 0.9];
    shapes.push({ type: "solid", id: one.id, part: one.id, faces: boxFaces(at, [0.75, 0.5, 0.55]), style: one.caption ? "solid" : "ghost" });
    const [u, v]: Point = project([at[0], at[1] - 0.25, at[2]]);
    labels.push({ id: one.id, part: one.id, at: [u, v + 0.2], place: "below", text: [one.name, one.caption].filter(Boolean).join(" · ") });
    hotspots.push({ part: one.id, at: project(at), hover: { title: one.name, kind: "stimulator", details: one.details } });
  });

  const read = probes.find((probe) => probe.read);
  const aria = ["Probe in tissue", read?.name, read?.contacts && counted(read.contacts), ...stimulators.map(({ caption }) => caption)]
    .filter(Boolean)
    .join(", ");
  return { shapes, labels, hotspots, aria };
};

export const inspectProbe = ({ probes }: ProbeStateLike): InspectSection[] => [
  {
    id: "probes",
    title: probes.length > 1 ? "Probes" : "Probe",
    rows: probes.map(({ name, contacts, read }) => ({
      label: read && probes.length > 1 ? `${name}, recorded this` : name,
      value: contacts ? counted(contacts) : null,
    })),
  },
];
