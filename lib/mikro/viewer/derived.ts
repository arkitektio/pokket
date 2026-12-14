import {
  AddAnnotationLayerDocument,
  AddIntensityLayerDocument,
  AddLabelLayerDocument,
  AddMeshLayerDocument,
  GetPlaceableLensesDocument,
  type GetPlaceableLensesQuery,
  GetSceneDerivedDocument,
  type GetSceneDerivedQuery,
  GetSceneDerivedLensesDocument,
  type GetSceneDerivedLensesQuery,
  LineageNodeKind,
  type ViewerSceneFragment,
} from '@/lib/mikro/api/graphql';
import {useMutation, useQuery} from '@/lib/mikro/funcs';
import * as React from 'react';

/**
 * Orkestrator's "↓ derived" for a scene: what was made from the data it
 * draws (masks, meshes, shapes, further images), three steps down, and what
 * each can be added as. What it can be is the server's answer for the scene's
 * world, never a guess: a mask is a label layer only where `LABEL` places it.
 */

export type DerivedAs = 'label' | 'intensity' | 'mesh' | 'annotation';

export type Derived = {
  key: string;
  name: string;
  /** What it was made from. */
  from: string | null;
  lens: string | null;
  /** Null: not placeable in this scene's world. */
  as: DerivedAs | null;
};

const KINDS = new Set<string>([LineageNodeKind.Dataset, LineageNodeKind.MeshCollection, LineageNodeKind.AnnotationCollection]);

/** The containers a scene draws, as lineage roots, with a name for each. */
const startsOf = (scene: ViewerSceneFragment) => {
  const starts = new Map<string, {kind: LineageNodeKind; id: string; name: string}>();
  for (const layer of scene.layers) {
    const name = layer.name ?? layer.kind.toLowerCase();
    if ('lens' in layer && layer.lens && 'dataset' in layer.lens && layer.lens.dataset)
      starts.set(`dataset:${layer.lens.dataset.id}`, {kind: LineageNodeKind.Dataset, id: layer.lens.dataset.id, name});
    if (layer.__typename === 'MeshLayer' && layer.collection)
      starts.set(`meshcollection:${layer.collection.id}`, {kind: LineageNodeKind.MeshCollection, id: layer.collection.id, name});
    if (layer.__typename === 'AnnotationLayer')
      starts.set(`annotationcollection:${layer.annotationCollection.id}`, {
        kind: LineageNodeKind.AnnotationCollection,
        id: layer.annotationCollection.id,
        name,
      });
  }
  return starts;
};

export function useSceneDerived(scene: ViewerSceneFragment, enabled: boolean) {
  const starts = React.useMemo(() => startsOf(scene), [scene]);
  const walk = useQuery<GetSceneDerivedQuery>(GetSceneDerivedDocument, {
    variables: {starts: [...starts.values()].map(({kind, id}) => ({kind, id}))},
    skip: !enabled || starts.size === 0,
  });

  // Each derived container once, minus what the scene already draws.
  const nodes = React.useMemo(() => {
    const out = new Map<string, {key: string; kind: string; id: string; name: string; parent: string}>();
    for (const tree of walk.data?.descendants ?? []) {
      for (const node of tree.nodes) {
        if (KINDS.has(node.kind) && !starts.has(node.key) && !out.has(node.key)) out.set(node.key, node);
      }
    }
    return out;
  }, [walk.data, starts]);
  const named = React.useMemo(() => {
    const names = new Map<string, string>([...starts].map(([key, start]) => [key, start.name]));
    for (const tree of walk.data?.descendants ?? []) for (const node of tree.nodes) names.set(node.key, node.name);
    return names;
  }, [walk.data, starts]);

  const ids = (kind: LineageNodeKind) => [...nodes.values()].filter(node => node.kind === kind).map(node => node.id);
  const lensesQuery = useQuery<GetSceneDerivedLensesQuery>(GetSceneDerivedLensesDocument, {
    variables: {
      datasets: ids(LineageNodeKind.Dataset),
      meshes: ids(LineageNodeKind.MeshCollection),
      annotations: ids(LineageNodeKind.AnnotationCollection),
    },
    skip: nodes.size === 0,
  });
  const lensOf = React.useMemo(() => {
    const out = new Map<string, string>();
    const d = lensesQuery.data;
    for (const x of d?.arrayDatasets ?? []) if (x.fullLens) out.set(`dataset:${x.id}`, x.fullLens.id);
    for (const x of d?.meshCollections ?? []) if (x.fullLens) out.set(`meshcollection:${x.id}`, x.fullLens.id);
    for (const x of d?.annotationCollections ?? []) if (x.fullLens) out.set(`annotationcollection:${x.id}`, x.fullLens.id);
    return out;
  }, [lensesQuery.data]);

  const space = scene.worldCoordinateSystem?.id;
  const placeable = useQuery<GetPlaceableLensesQuery>(GetPlaceableLensesDocument, {
    variables: {space: space as string, ids: [...lensOf.values()]},
    skip: !space || lensOf.size === 0,
  });

  const derived = React.useMemo<Derived[]>(() => {
    const p = placeable.data;
    const sets: [DerivedAs, Set<string>][] = [
      ['label', new Set(p?.labels.map(l => l.id))],
      ['mesh', new Set(p?.meshes.map(l => l.id))],
      ['annotation', new Set(p?.annotations.map(l => l.id))],
      ['intensity', new Set(p?.intensities.map(l => l.id))],
    ];
    return [...nodes.values()].map(node => {
      const lens = lensOf.get(node.key) ?? null;
      return {
        key: node.key,
        name: node.name,
        from: named.get(node.parent) ?? null,
        lens,
        as: lens ? (sets.find(([, set]) => set.has(lens))?.[0] ?? null) : null,
      };
    });
  }, [nodes, lensOf, named, placeable.data]);

  const loading = walk.loading || lensesQuery.loading || placeable.loading;
  return {derived, loading, error: walk.error ?? lensesQuery.error ?? placeable.error};
}

const ADD = {
  label: AddLabelLayerDocument,
  intensity: AddIntensityLayerDocument,
  mesh: AddMeshLayerDocument,
  annotation: AddAnnotationLayerDocument,
} as const;

/** Add a derived thing to the scene, on top; the scene is fetched again. */
export function useAddDerived(scene: ViewerSceneFragment) {
  const refetch = {refetchQueries: ['GetViewerScene'], awaitRefetchQueries: true};
  const [label] = useMutation(ADD.label, refetch);
  const [intensity] = useMutation(ADD.intensity, refetch);
  const [mesh] = useMutation(ADD.mesh, refetch);
  const [annotation] = useMutation(ADD.annotation, refetch);
  const run = {label, intensity, mesh, annotation};
  const order = Math.max(0, ...scene.layers.map(layer => layer.order)) + 1;
  return (item: Derived) =>
    item.as && item.lens ? run[item.as]({variables: {input: {scene: scene.id, lens: item.lens, order}}}) : Promise.resolve();
}
