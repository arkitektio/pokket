import {useThree} from '@react-three/fiber';
import * as React from 'react';
import {Info, Layers} from 'lucide-react-native';
import {Pressable, View} from 'react-native';
import * as THREE from 'three';
import {Slider} from '@/components/ports/fields/SliderField';
import {Text} from '@/components/ui/text';
import {useDatalayer, type DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {FiberCanvas, useCameraInput} from '@/lib/gpu/FiberCanvas';
import type {ViewerSceneFragment} from '@/lib/mikro/api/graphql';
import {useMikroClient} from '@/lib/mikro/media/useMediaUrl';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {AnnotationStage, showing} from './annotations';
import {MeshStage} from './meshes';
import {AnchorSheet} from './AnchorSheet';
import {LayerSheet} from './LayerSheet';
import {lookedLayers, storedLooks, type Look, type Looks} from './looks';
import {sceneModel, worldToThree, type ChannelLenses, type SceneModel, type ViewerLayer} from './model';
import {sceneBounds, type Position} from './plan';
import {TileStage} from './tiles';

/**
 * A scene's image, intensity, RGB, label and annotation layers as one plane: drag to pan, pinch
 * to zoom, step through z and t, and change how each layer shows from the
 * Layers sheet. `compact` keeps one line of notes and no sheet, for a page
 * that shows the scene above its facts; `placeholder` stands in for a scene
 * that cannot be drawn.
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
  const colors = useThemeColors();
  const model = React.useMemo(() => sceneModel(scene, channels), [scene, channels]);
  // The sheet's changes, over what the scene stores (which a refetch may change).
  const [edits, setEdits] = React.useState<ReadonlyMap<string, Partial<Look>>>(new Map());
  const [sheet, setSheet] = React.useState(false);
  const [info, setInfo] = React.useState(false);
  const looks = React.useMemo<Looks>(() => {
    const stored = storedLooks(scene);
    return new Map([...stored].map(([id, look]) => [id, {...look, ...edits.get(id)}]));
  }, [scene, edits]);
  const onLook = React.useCallback(
    (id: string, patch: Partial<Look>) => setEdits(prev => new Map(prev).set(id, {...prev.get(id), ...patch})),
    [],
  );
  const shown = (id: string) => looks.get(id)?.visible !== false;
  const layers = React.useMemo(() => lookedLayers(model.layers, looks), [model.layers, looks]);
  const zCount = Math.max(1, ...layers.map(layer => layer.z?.count ?? 1));
  const tCount = Math.max(1, ...layers.map(layer => layer.t?.count ?? 1));
  const [position, setPosition] = React.useState<Position>({z: 0, t: 0});
  const [failures, setFailures] = React.useState<ReadonlyMap<string, string>>(new Map());
  const [blank, setBlank] = React.useState(false);

  const background = scene.backgroundColor?.length
    ? scene.backgroundColor.slice(0, 3).map(c => (Math.max(...scene.backgroundColor!) > 1 ? c / 255 : c))
    : [0, 0, 0];

  const drawn = [...layers, ...model.annotations.filter(entry => shown(entry.id)), ...model.meshes.filter(entry => shown(entry.id))];
  const notes = [
    ...model.skipped.filter(entry => shown(entry.id)).map(({name, why}) => `${name}: not drawn, ${why}.`),
    ...model.partial.filter(entry => shown(entry.id)).map(({name, what}) => `${name}: ${what} not drawn.`),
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
          <Plane
            model={model}
            layers={layers}
            looks={looks}
            position={position}
            datalayer={datalayer}
            onNotes={setFailures}
            onBlank={setBlank}
          />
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
        {compact ? (
          layers.length ? (
            <Pressable
              onPress={() => setInfo(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="What was recorded about what is showing"
              className="flex-row items-center gap-1.5 self-end rounded-full border border-border bg-card px-3 py-1.5 active:opacity-70"
            >
              <Info size={14} color={colors.foreground} />
              <Text className="text-xs font-medium text-foreground">Info</Text>
            </Pressable>
          ) : null
        ) : (
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setSheet(true)}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-card py-2.5 active:opacity-70"
            >
              <Layers size={16} color={colors.foreground} />
              <Text className="text-sm font-medium text-foreground">Layers</Text>
            </Pressable>
            <Pressable
              onPress={() => setInfo(true)}
              accessibilityRole="button"
              accessibilityLabel="What was recorded about what is showing"
              className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-border bg-card py-2.5 active:opacity-70"
            >
              <Info size={16} color={colors.foreground} />
              <Text className="text-sm font-medium text-foreground">Info</Text>
            </Pressable>
          </View>
        )}
      </View>
      {compact ? null : (
        <LayerSheet open={sheet} onClose={() => setSheet(false)} scene={scene} model={model} looks={looks} onLook={onLook} />
      )}
      <AnchorSheet open={info} onClose={() => setInfo(false)} layers={layers} position={position} />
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
  layers,
  looks,
  position,
  datalayer,
  onNotes,
  onBlank,
}: {
  model: SceneModel;
  /** The tiled layers as their looks say. */
  layers: ViewerLayer[];
  looks: Looks;
  position: Position;
  datalayer: DatalayerEndpoint;
  onNotes: (notes: ReadonlyMap<string, string>) => void;
  /** Tiles failed and none ever arrived. */
  onBlank: (blank: boolean) => void;
}) {
  const {annotations, meshes} = model;
  // Every layer, hidden ones too: the z plane shapes and meshes are cut at must not move when one is hidden.
  const all = model.layers;
  const client = useMikroClient();
  const get = useThree(state => state.get);
  const size = useThree(state => state.size);
  const current = React.useRef({layers, all, looks, position});
  React.useLayoutEffect(() => {
    current.current = {layers, all, looks, position};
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

  // Shapes and meshes take a look in place: no rebuild, no refetch.
  React.useEffect(() => {
    for (const entry of [...shapes, ...surfaces]) {
      const look = looks.get(entry.model.id);
      entry.setLook(look?.visible ?? true, look?.opacity ?? entry.model.opacity);
    }
    get().invalidate();
  }, [get, looks, shapes, surfaces]);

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
    const {layers: now, all: every, looks: seen, position: at} = current.current;
    const sized = {...v, width: canvas.width, height: canvas.height};
    stage.update(now, sized, at);
    const show = showing(every, at);
    // A hidden layer loads nothing: shown again, the redraw that follows loads it.
    const visible = (id: string) => seen.get(id)?.visible !== false;
    for (const entry of shapes) if (visible(entry.model.id)) entry.update(show, v.zoom);
    for (const entry of surfaces) if (visible(entry.model.id)) entry.update(sized, show.plane);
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
