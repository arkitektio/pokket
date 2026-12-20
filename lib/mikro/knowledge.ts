import {
  Bean,
  Bird,
  Bone,
  Brain,
  Bug,
  Cat,
  CircleDashed,
  CircleDot,
  Dna,
  Dog,
  Droplets,
  Egg,
  Eye,
  Fish,
  FlaskConical,
  GitBranch,
  Grid3x3,
  Heart,
  Layers,
  Leaf,
  type LucideIcon,
  Pill,
  Rabbit,
  Rat,
  Sprout,
  Squirrel,
  Syringe,
  TestTube,
  Turtle,
  User,
  Waypoints,
  Worm,
  Zap,
} from "lucide-react-native";
import { EntityGraphRootKind, KindCategory } from "./api/graphql";
import { entityGraphLink } from "./graph/entityGraph";

/** What a kind's entities are, as people say it (orkestrator's `CATEGORY_LABEL`). */
export const CATEGORY_LABEL: Record<KindCategory, string> = {
  [KindCategory.Specimen]: "Specimen",
  [KindCategory.Structure]: "Structure",
  [KindCategory.Reagent]: "Reagent",
};

export const CATEGORY_PLURAL: Record<KindCategory, string> = {
  [KindCategory.Specimen]: "Specimens",
  [KindCategory.Structure]: "Structures",
  [KindCategory.Reagent]: "Reagents",
};

/** One line under the tabs: what the category holds. */
export const CATEGORY_HINT: Record<KindCategory, string> = {
  [KindCategory.Specimen]: "Measured: an animal, a patient, a slice, a well",
  [KindCategory.Structure]: "Found in a specimen: a cell, the hippocampus, MAP2",
  [KindCategory.Reagent]: "Applied to a specimen: an antibody lot, a virus prep, a dye",
};

export const CATEGORY_ICON: Record<KindCategory, LucideIcon> = {
  [KindCategory.Specimen]: TestTube,
  [KindCategory.Structure]: CircleDot,
  [KindCategory.Reagent]: FlaskConical,
};

export const CATEGORIES = [KindCategory.Specimen, KindCategory.Structure, KindCategory.Reagent] as const;

const BY_WORD: readonly [RegExp, LucideIcon][] = [
  [/\b(mouse|mice|rat|rats|rodent|hamster|gerbil)\b/, Rat],
  [/\b(rabbit|hare)\b/, Rabbit],
  [/\b(zebrafish|fish|medaka|larva|larvae)\b/, Fish],
  [/\b(fly|flies|drosophila|insect|bee|mosquito)\b/, Bug],
  [/\b(worm|elegans|nematode)\b/, Worm],
  [/\b(chick|chicken|bird|finch|quail)\b/, Bird],
  [/\b(frog|xenopus|turtle|axolotl)\b/, Turtle],
  [/\b(dog|canine)\b/, Dog],
  [/\b(cat|feline)\b/, Cat],
  [/\b(monkey|macaque|marmoset|primate|squirrel|ferret)\b/, Squirrel],
  [/\b(human|patient|donor|person|participant|volunteer)\b/, User],
  [/\b(plant|arabidopsis|leaf|leaves)\b/, Leaf],
  [/\b(seedling|root|sprout|shoot)\b/, Sprout],
  [/\b(embryo|embryos|egg|oocyte|zygote)\b/, Egg],
  [/\b(brain|cortex|hippocampus|cerebellum|hemisphere)\b/, Brain],
  [/\b(heart|cardiac)\b/, Heart],
  [/\b(bone|skull|femur)\b/, Bone],
  [/\b(eye|retina)\b/, Eye],
  [/\b(kidney|liver|organ|organoid|spheroid)\b/, Bean],
  [/\b(slice|slices|section|sections|layer|coverslip|slide)\b/, Layers],
  [/\b(well|wells|plate|dish|grid)\b/, Grid3x3],
  [/\b(neuron|neurons|synapse|circuit)\b/, Waypoints],
  [/\b(dendrite|axon|branch|spine|process)\b/, GitBranch],
  [/\b(nucleus|nuclei|soma|cell|cells|vesicle|organelle|mitochondri\w*)\b/, CircleDashed],
  [/\b(dna|rna|gene|plasmid|virus|aav|vector|construct|genotype|line|strain)\b/, Dna],
  [/\b(blood|serum|plasma|culture|medium|buffer|solution)\b/, Droplets],
  [/\b(drug|compound|inhibitor|agonist|antagonist|toxin)\b/, Pill],
  [/\b(injection|dose)\b/, Syringe],
  [/\b(electrode|probe|stimulus|stimulation)\b/, Zap],
];

type KindLike = { key?: string | null; label?: string | null; category?: KindCategory | null };

/** A kind's glyph (orkestrator's `kindIcon`): by a word of its name or key, else its category's. */
export const kindIcon = (kind: KindLike): LucideIcon => {
  // "PyramidalCell" and "pyramidal_cell" read as words too.
  const words = `${kind.label ?? ""} ${kind.key ?? ""}`
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_\-./]+/g, " ")
    .toLowerCase();
  // A reagent keeps the flask: "Mouse IgG" is not a mouse.
  if (kind.category !== KindCategory.Reagent) {
    for (const [pattern, icon] of BY_WORD) if (pattern.test(words)) return icon;
  }
  return CATEGORY_ICON[kind.category ?? KindCategory.Specimen];
};

/** Where the graph around an entity is (orkestrator's path, so links line up). */
export const entityGraphRoute = (id: string, view: "lineage" | "relations" = "relations") => entityGraphLink(EntityGraphRootKind.Entity, id, view);

/** An attribute's value as text: lists joined, objects as written, nothing for empty. */
export const attributeText = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};
