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
import {sceneModel, type ViewerLayer} from './model';
import {sceneBounds, type Position} from './plan';
import {TileStage} from './tiles';

/** A scene's intensity layers as one plane: drag to pan, pinch to zoom, step through z and t. */
export function ImageViewer({scene}: {scene: ViewerSceneFragment}) {
  const datalayer = useDatalayer();
  const model = React.useMemo(() => sceneModel(scene), [scene]);
  const [position, setPosition] = React.useState<Position>({z: 0, t: 0});
  const [failures, setFailures] = React.useState<ReadonlyMap<string, string>>(new Map());
  const zCount = Math.max(1, ...model.layers.map(layer => layer.z?.count ?? 1));
  const tCount = Math.max(1, ...model.layers.map(layer => layer.t?.count ?? 1));
  const background = scene.backgroundColor?.length
    ? scene.backgroundColor.slice(0, 3).map(c => (Math.max(...scene.backgroundColor!) > 1 ? c / 255 : c))
    : [0, 0, 0];

  const notes = [
    ...model.skipped.map(({name, why}) => `${name}: not drawn, ${why}.`),
    ...model.layers.filter(layer => failures.has(layer.id)).map(layer => `${layer.name}: ${failures.get(layer.id)}`),
  ];

  return (
    <View className="flex-1">
      {!datalayer ? (
        <Message text="This deployment has no datalayer to read images from." />
      ) : model.layers.length === 0 ? (
        <Message text="This scene has no layer the phone can draw." />
      ) : (
        <FiberCanvas style={{flex: 1}} orthographic fallback={reason => <Message text={`No 3D on this phone: ${reason}`} />}>
          <color attach="background" args={[background[0], background[1], background[2]]} />
          <Plane layers={model.layers} position={position} datalayer={datalayer} onFailures={setFailures} />
        </FiberCanvas>
      )}
      <View className="gap-2 px-4 py-3">
        {zCount > 1 ? <Stepper label="z" value={position.z} count={zCount} onChange={z => setPosition(p => ({...p, z}))} /> : null}
        {tCount > 1 ? <Stepper label="t" value={position.t} count={tCount} onChange={t => setPosition(p => ({...p, t}))} /> : null}
        {notes.map(note => (
          <Text key={note} className="text-xs text-muted-foreground">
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
  layers,
  position,
  datalayer,
  onFailures,
}: {
  layers: ViewerLayer[];
  position: Position;
  datalayer: DatalayerEndpoint;
  onFailures: (failures: ReadonlyMap<string, string>) => void;
}) {
  const client = useMikroClient();
  const get = useThree(state => state.get);
  const size = useThree(state => state.size);
  const current = React.useRef({layers, position});
  React.useLayoutEffect(() => {
    current.current = {layers, position};
  });

  const stage = React.useMemo(() => new TileStage(client, datalayer), [client, datalayer]);
  React.useEffect(() => () => stage.dispose(), [stage]);
  React.useEffect(
    () =>
      stage.listen(failures => {
        get().invalidate();
        onFailures(new Map(failures));
      }),
    [get, onFailures, stage],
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
    ortho.position.set(v.cx, -v.cy, 100);
    ortho.zoom = v.zoom;
    ortho.updateProjectionMatrix();
    stage.update(current.current.layers, {...v, width: canvas.width, height: canvas.height}, current.current.position);
    invalidate();
  }, [get, stage]);

  // Fit the scene once the canvas has a size, then draw whatever changed.
  React.useEffect(() => {
    if (!view.current && size.width > 0) {
      const bounds = sceneBounds(layers);
      if (!bounds) return;
      const fit = Math.min(size.width / (bounds.x1 - bounds.x0 || 1), size.height / (bounds.y1 - bounds.y0 || 1)) * 0.95;
      const [a, b, , d, e] = layers[0].toWorld;
      const voxel = Math.sqrt(Math.abs(a * e - b * d)) || 1;
      zoomRange.current = [fit / 4, Math.max(fit, 64 / voxel)];
      view.current = {cx: (bounds.x0 + bounds.x1) / 2, cy: (bounds.y0 + bounds.y1) / 2, zoom: fit};
    }
    redraw();
  }, [layers, position, redraw, size]);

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

  return <primitive object={stage.group} />;
}
