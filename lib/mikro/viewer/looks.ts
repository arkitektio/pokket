import type {ViewerSceneFragment} from '@/lib/mikro/api/graphql';
import type {ViewerLayer} from './model';

/**
 * How a scene layer is shown in this viewer, changed from its sheet: for the
 * session only, starting at what the scene stores.
 */
export type Look = {visible: boolean; opacity: number; /** Label masks: boundary width in voxels, 0 filled. */ outline: number};
export type Looks = ReadonlyMap<string, Look>;

/** What the scene stores. */
export const storedLooks = (scene: ViewerSceneFragment): Looks =>
  new Map(
    scene.layers.map(layer => [
      layer.id,
      {
        visible: layer.visible,
        opacity: layer.opacity,
        outline:
          layer.__typename === 'LabelLayer' && layer.labelRender?.contour
            ? Math.max(1, Math.round(layer.labelRender.contourWidth ?? 1))
            : 0,
      },
    ]),
  );

/** The tiled layers as their looks say: hidden ones gone, opacity and outline swapped in. */
export const lookedLayers = (layers: ViewerLayer[], looks: Looks): ViewerLayer[] =>
  layers.flatMap(layer => {
    const look = looks.get(layer.source);
    if (!look) return [layer];
    if (!look.visible) return [];
    return [
      {
        ...layer,
        opacity: look.opacity * layer.dim,
        paint: layer.paint.kind === 'label' ? {...layer.paint, outline: look.outline} : layer.paint,
      },
    ];
  });
