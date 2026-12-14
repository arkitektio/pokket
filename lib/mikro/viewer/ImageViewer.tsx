import {useThree} from '@react-three/fiber';
import * as React from 'react';
import {View} from 'react-native';
import * as THREE from 'three';
import {Slider} from '@/components/ports/fields/SliderField';
import {Text} from '@/components/ui/text';
import {useDatalayer, type DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {FiberCanvas, useCameraInput} from '@/lib/gpu/FiberCanvas';
import type {ViewerSceneFragment} from '@/lib/mikro/api/graphql';
import {useMikroClient} from '@/lib/mikro/media/useMediaUrl';
import {AnnotationStage, showing} from './annotations';
import {MeshStage} from './meshes';
import {sceneModel, worldToThree, type ChannelLenses, type SceneModel} from './model';
import {sceneBounds, type Position} from './plan';
import {TileStage} from './tiles';

/**
 * A scene's image, intensity, RGB, label and annotation layers as one plane: drag to pan, pinch
 * to zoom, step through z and t. `compact` keeps one line of notes, for a
 * page that shows the scene above its facts; `placeholder` stands in for a
 * scene that cannot be drawn.
 */
export function ImageViewer({
  scene,
  channels,
  compact = false,
  placeholder,
}: {
  scene: ViewerSceneFragment;
  /** The channel lenses the scene's image layers name. */
  channels?: ChannelLenses;
  compact?: boolean;
  placeholder?: React.ReactNode;
}) {
  const datalayer = useDatalayer();
  const model = React.useMemo(() => sceneModel(scene, channels), [scene, channels]);
  const [position, setPosition] = React.useState<Position>({z: 0, t: 0});
  const [failures, setFailures] = React.useState<ReadonlyMap<string, string>>(new Map());
  const [blank, setBlank] = React.useState(false);
  const zCount = Math.max(1, ...model.layers.map(layer => layer.z?.count ?? 1));
  const tCount = Math.max(1, ...model.layers.map(layer => layer.t?.count ?? 1));
  const background = scene.backgroundColor?.length
    ? scene.backgroundColor.slice(0, 3).map(c => (Math.max(...scene.backgroundColor!) > 1 ? c / 255 : c))
    : [0, 0, 0];

  const drawn = [...model.layers, ...model.annotations, ...model.meshes];
  const notes = [
    ...model.skipped.map(({name, why}) => `${name}: not drawn, ${why}.`),
    ...model.partial.map(({name, what}) => `${name}: ${what} not drawn.`),
    ...drawn.filter(layer => failures.has(layer.id)).map(layer => `${layer.name}: ${failures.get(layer.id)}`),
  ];

  // Compact, with tiles failing, none arrived and no shapes or meshes: the placeholder beats a black box.
  if (compact && placeholder && blank && model.annotations.length + model.meshes.length === 0) return placeholder;

  return (
    <View className="flex-1">
      {!datalayer ? (
        (placeholder ?? <Message text="This deployment has no datalayer to read images from." />)
      ) : drawn.length === 0 ? (
        (placeholder ?? <Message text="This scene has no layer the phone can draw." />)
      ) : (
        <FiberCanvas
          style={{flex: 1}}
          orthographic
          fallback={reason => placeholder ?? <Message text={`No 3D on this phone: ${reason}`} />}
        >
          <color attach="background" args={[background[0], background[1], background[2]]} />
          <Plane model={model} position={position} datalayer={datalayer} onNotes={setFailures} onBlank={setBlank} />
        </FiberCanvas>
      )}
      <View className="gap-2 px-4 py-3">
        {zCount > 1 ? <Stepper label="z" value={position.z} count={zCount} onChange={z => setPosition(p => ({...p, z}))} /> : null}
        {tCount > 1 ? <Stepper label="t" value={position.t} count={tCount} onChange={t => setPosition(p => ({...p, t}))} /> : null}
        {(compact ? notes.slice(0, 1) : notes).map(note => (
          <Text key={note} className="text-xs text-muted-foreground" numberOfLines={compact ? 1 : undefined}>
            {note}
          </Text>
        ))}
      </View>
    </View>
  );
}

const Message = ({text}: {text: string}) => (
  <View className="flex-1 items-center justify-center p-6">
    <Text className="text-center text-muted-foreground">{text}</Text>
  </View>
);

const Stepper = ({label, value, count, onChange}: {label: string; value: number; count: number; onChange: (value: number) => void}) => (
  <View className="flex-row items-center gap-3">
    <Text className="w-16 text-xs text-muted-foreground">
      {label} {value + 1}/{count}
    </Text>
    <View className="flex-1">
      <Slider value={value} min={0} max={count - 1} step={1} onChange={next => onChange(Math.round(next))} />
    </View>
  </View>
);

type Camera = {cx: number; cy: number; zoom: number};

function Plane({
  model,
  position,
  datalayer,
  onNotes,
  onBlank,
}: {
  model: SceneModel;
  position: Position;
  datalayer: DatalayerEndpoint;
  onNotes: (notes: ReadonlyMap<string, string>) => void;
  /** Tiles failed and none ever arrived. */
  onBlank: (blank: boolean) => void;
}) {
  const {layers, annotations, meshes} = model;
  const client = useMikroClient();
  const get = useThree(state => state.get);
  const size = useThree(state => state.size);
  const current = React.useRef({layers, position});
  React.useLayoutEffect(() => {
    current.current = {layers, position};
  });

  const stage = React.useMemo(() => new TileStage(client, datalayer), [client, datalayer]);
  React.useEffect(() => () => stage.dispose(), [stage]);

  // Shapes arrive once per layer: a revision redraws and refits.
  const [revision, setRevision] = React.useState(0);
  const shapes = React.useMemo(
    () => annotations.map(entry => new AnnotationStage(entry, client, () => setRevision(r => r + 1))),
    [annotations, client],
  );
  React.useEffect(() => () => shapes.forEach(entry => entry.dispose()), [shapes]);
  const surfaces = React.useMemo(
    () => meshes.map(entry => new MeshStage(entry, client, datalayer, () => setRevision(r => r + 1))),
    [meshes, client, datalayer],
  );
  React.useEffect(() => () => surfaces.forEach(entry => entry.dispose()), [surfaces]);

  const tileNotes = React.useRef<ReadonlyMap<string, string>>(new Map());
  const report = React.useCallback(() => {
    const merged = new Map(tileNotes.current);
    for (const entry of [...shapes, ...surfaces]) if (entry.note) merged.set(entry.model.id, entry.note);
    onNotes(merged);
  }, [onNotes, shapes, surfaces]);
  React.useEffect(
    () =>
      stage.listen(failures => {
        tileNotes.current = failures;
        get().invalidate();
        report();
        onBlank(failures.size > 0 && !stage.drewAny);
      }),
    [get, onBlank, report, stage],
  );

  // Tiles hold display colours already; orkestrator sums them unencoded too.
  React.useLayoutEffect(() => {
    const renderer = get().gl as unknown as {outputColorSpace: string};
    const previous = renderer.outputColorSpace;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    return () => {
      renderer.outputColorSpace = previous;
    };
  }, [get]);

  const view = React.useRef<Camera | null>(null);
  const zoomRange = React.useRef<[number, number]>([1e-6, 1e6]);

  const redraw = React.useCallback(() => {
    const v = view.current;
    const {camera, size: canvas, invalidate} = get();
    if (!v || canvas.width <= 0) return;
    const ortho = camera as THREE.OrthographicCamera;
    const [tx, ty] = worldToThree(v.cx, v.cy);
    ortho.position.set(tx, ty, 100);
    ortho.zoom = v.zoom;
    ortho.updateProjectionMatrix();
    const {layers: now, position: at} = current.current;
    const sized = {...v, width: canvas.width, height: canvas.height};
    stage.update(now, sized, at);
    const show = showing(now, at);
    for (const entry of shapes) entry.update(show, v.zoom);
    for (const entry of surfaces) entry.update(sized, show.plane);
    invalidate();
  }, [get, shapes, stage, surfaces]);

  // Fit the scene once the canvas has a size (shapes and meshes once their catalogs are in), then draw.
  React.useEffect(() => {
    if (!view.current && size.width > 0) {
      const boxes = [sceneBounds(layers), ...[...shapes, ...surfaces].map(entry => entry.bounds())].filter(box => box !== null);
      if (boxes.length) {
        const bounds = {
          x0: Math.min(...boxes.map(b => b.x0)),
          x1: Math.max(...boxes.map(b => b.x1)),
          y0: Math.min(...boxes.map(b => b.y0)),
          y1: Math.max(...boxes.map(b => b.y1)),
        };
        const fit = Math.min(size.width / (bounds.x1 - bounds.x0 || 1), size.height / (bounds.y1 - bounds.y0 || 1)) * 0.95;
        const first = layers[0]?.toWorld;
        const voxel = first ? Math.sqrt(Math.abs(first[0] * first[4] - first[1] * first[3])) || 1 : null;
        zoomRange.current = [fit / 4, voxel ? Math.max(fit, 64 / voxel) : fit * 64];
        view.current = {cx: (bounds.x0 + bounds.x1) / 2, cy: (bounds.y0 + bounds.y1) / 2, zoom: fit};
      }
    }
    redraw();
    report();
  }, [layers, position, redraw, report, revision, shapes, size, surfaces]);

  const input = React.useMemo(() => {
    const pan = (dx: number, dy: number) => {
      const v = view.current;
      if (!v) return;
      v.cx -= dx / v.zoom;
      v.cy -= dy / v.zoom;
      redraw();
    };
    return {
      orbit: pan,
      pan,
      dolly: (factor: number) => {
        const v = view.current;
        if (!v) return;
        const [lo, hi] = zoomRange.current;
        v.zoom = Math.min(hi, Math.max(lo, v.zoom * factor));
        redraw();
      },
    };
  }, [redraw]);
  useCameraInput(input);

  return (
    <>
      <primitive object={stage.group} />
      {[...surfaces, ...shapes].map(entry => (
        <primitive key={entry.model.id} object={entry.group} />
      ))}
    </>
  );
}
