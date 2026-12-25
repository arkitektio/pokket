import {Text} from '@/components/ui/text';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {Ruler} from 'lucide-react-native';
import * as React from 'react';
import {Pressable, View} from 'react-native';
import Svg, {G, Path, Text as SvgText} from 'react-native-svg';
import {clip, onCanvas, type Fit} from '../draw';
import {fitFrame, type Frame} from '../iso';
import {MONO, useSchematicPalette, type SchematicPalette} from '../palette';
import {PartDetails, SchematicInspector} from '../SchematicInspector';
import {boxFaces, depth, partFaces, project, type Face, type Point} from './isometric';
import {ELEMENT_PARTS, layoutLightPath, type LayoutNode, type LightPathLayout, type PartTone} from './lightPathLayout';
import {KIND_LABEL, buildLightPath, inspectLightPath, wavelengthToColor, type DrawnPath} from './lightPathModel';

/**
 * orkestrator-next's `LightPathSchematic` for react-native-svg: the stand in
 * faint outline, the recorded elements standing on it, and the beam running
 * through them in its own colour. Light that was on at another moment than the
 * picture's, and what only that met, is there as well: faintly. Without the 3D view (the phone's 3D is
 * WebGPU-only, not worth a GPU context per anchor); a tap on an element
 * lights it and shows its card under the picture instead of a hover card.
 */

/** Paint per face: how much of the ink colour a surface takes. */
const SHADE: Record<Face['shade'], number> = {top: 0.34, right: 0.2, left: 0.11, flat: 0.3};
const TONE: Record<PartTone, number> = {body: 1, metal: 1.25, glass: 0.45, tint: 0.9, sensor: 1.1, slide: 0.55, hole: 1};

/** Narrowest and widest the picture may be for its height. */
const MIN_ASPECT = 1.35;
const MAX_ASPECT = 2.6;
const PADDING = 0.3;
const LABEL_SIZE = 9;

const nameOf = ({entry}: LayoutNode) => entry.element.label || KIND_LABEL[entry.kind];

type NamePlace = 'right' | 'left' | 'above' | 'below';
const ANCHOR: Record<NamePlace, 'start' | 'end' | 'middle'> = {right: 'start', left: 'end', above: 'middle', below: 'middle'};
/** From the point a name is written at to its baseline, in label sizes. */
const BASELINE: Record<NamePlace, number> = {right: 0.35, left: 0.35, above: 0, below: 0.75};

/** Under its part, or beside it on the stand's axis, where the next one is right below: wherever no other part stands. */
const namePlace = (node: LayoutNode, {nodes}: LightPathLayout): NamePlace => {
  const [u, v] = project(node.position);
  const others = nodes
    .filter(other => other !== node)
    .map(other => project(other.position))
    .map(([otherU, otherV]) => [otherU - u, otherV - v]);
  if (node.axis === 'y' && node.entry.arm !== 'side') {
    return others.some(([right, down]) => right > 0.3 && right < 1.6 && Math.abs(down) < 0.6) ? 'left' : 'right';
  }
  // Right under it, or in the lane before it.
  return others.some(([right, down]) => down > 0 && (Math.abs(right) < 0.1 ? down < 1.2 : right < 0 && right > -1 && down < 0.5)) ? 'above' : 'below';
};

const nameAt = (node: LayoutNode, place: NamePlace): Point => {
  const [u, v] = project(node.position);
  if (place === 'right') return [u + 0.62, v];
  if (place === 'left') return [u - 0.62, v];
  return [u, place === 'above' ? v - 0.55 : v + 0.5];
};

const frameOf = (layout: LightPathLayout): Frame =>
  fitFrame(
    [
      ...layout.ghost.flatMap(part => boxFaces(part.center, part.size).flatMap(face => face.points)),
      ...layout.nodes.flatMap(node => ELEMENT_PARTS[node.entry.kind].flatMap(part => partFaces(node, part).flatMap(face => face.points))),
      ...layout.beams.flatMap(beam => beam.points.map(project)),
    ],
    layout.nodes.map(node => {
      const place = namePlace(node, layout);
      return {at: nameAt(node, place), text: nameOf(node), side: place === 'right' || place === 'left' ? place : 'middle'};
    }),
    {minAspect: MIN_ASPECT, maxAspect: MAX_ASPECT, padding: PADDING},
  );

/** How much of itself is left of what was not on for the picture. */
const FAINT = 0.5;

const nodeColor = (node: LayoutNode, palette: SchematicPalette) => (node.nm === null ? undefined : palette.resolve(wavelengthToColor(node.nm)));

const ElementSolid = ({node, lit, fit, palette}: {node: LayoutNode; lit: boolean; fit: Fit; palette: SchematicPalette}) => (
  <G opacity={node.entry.element.when && !lit ? FAINT : 1}>
    {ELEMENT_PARTS[node.entry.kind].map((part, partIndex) =>
      partFaces(node, part).map((face, faceIndex) => {
        // A filter, a dichroic and the sample take the colour of their light.
        const tinted = part.tone === 'tint' ? nodeColor(node, palette) : undefined;
        return (
          <Path
            key={`${partIndex}:${faceIndex}`}
            d={fit.path(face.points)}
            fill={part.tone === 'hole' ? palette.hole : (tinted ?? palette.ink)}
            fillOpacity={part.tone === 'hole' ? 0.7 : Math.min(0.9, SHADE[face.shade] * TONE[part.tone] * (tinted ? 1.6 : 1))}
            stroke={tinted ?? palette.ink}
            strokeOpacity={lit ? 1 : 0.7}
            strokeWidth={lit ? 1.25 : 0.75}
            strokeLinejoin="round"
          />
        );
      }),
    )}
  </G>
);

export function LightPathSchematic({path}: {path: DrawnPath}) {
  const palette = useSchematicPalette();
  const colors = useThemeColors();
  const [byPose, setByPose] = React.useState(false);
  const layout = React.useMemo(() => layoutLightPath(buildLightPath(path), {byPose}), [path, byPose]);
  const frame = React.useMemo(() => frameOf(layout), [layout]);
  const fit = React.useMemo(() => onCanvas(frame), [frame]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const inspection = React.useMemo(() => ({title: 'Light path', sections: inspectLightPath(path), raw: path.raw}), [path]);
  // Far to near, so a part in front covers the one behind it.
  const nodes = React.useMemo(() => [...layout.nodes].sort((a, b) => depth(a.position) - depth(b.position)), [layout]);
  const picked = nodes.find(node => node.id === selected);

  if (layout.nodes.length === 0) return <Text className="text-[11px] text-muted-foreground">no elements recorded</Text>;

  return (
    <View className="w-full gap-1.5">
      <View
        style={{width: '100%', aspectRatio: frame.width / frame.height}}
        accessibilityLabel={`Light path: ${nodes.map(nameOf).join(', ')}`}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${fit.width} ${fit.height}`}>
          <G>
            {layout.ghost.map(part =>
              boxFaces(part.center, part.size).map((face, index) => (
                <Path
                  key={`${part.id}:${index}`}
                  d={fit.path(face.points)}
                  fill={palette.ink}
                  fillOpacity={0.025}
                  stroke={palette.ink}
                  strokeOpacity={0.16}
                  strokeWidth={0.75}
                  strokeLinejoin="round"
                />
              )),
            )}
          </G>
          {layout.beams.map(beam => {
            const d = fit.path(beam.points.map(project), false);
            const color = beam.nm === null ? palette.ink : palette.resolve(wavelengthToColor(beam.nm));
            return (
              <G key={beam.id} opacity={beam.beam.faint ? FAINT : 1}>
                {beam.nm !== null ? <Path d={d} fill="none" stroke={color} strokeOpacity={0.28} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /> : null}
                <Path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeOpacity={beam.nm === null ? 0.55 : 1}
                  strokeWidth={1.5}
                  // No wavelength on record: a beam, of no stated colour.
                  strokeDasharray={beam.nm === null ? [3, 3] : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            );
          })}
          {nodes.map(node => (
            <ElementSolid key={node.id} node={node} lit={selected === node.id} fit={fit} palette={palette} />
          ))}
          {nodes.map(node => {
            const place = namePlace(node, layout);
            const [x, y] = fit.px(nameAt(node, place));
            return (
              <SvgText
                key={node.id}
                x={x}
                y={y + LABEL_SIZE * BASELINE[place]}
                fontSize={LABEL_SIZE}
                fontFamily={MONO}
                textAnchor={ANCHOR[place]}
                fill={palette.ink}
                fillOpacity={selected === node.id ? 1 : node.entry.element.when ? 0.4 : 0.6}
              >
                {clip(nameOf(node))}
              </SvgText>
            );
          })}
        </Svg>
        {nodes.map(node => (
          <Pressable
            key={node.id}
            onPress={() => setSelected(current => (current === node.id ? null : node.id))}
            accessibilityLabel={nameOf(node)}
            style={{position: 'absolute', ...fit.at(project(node.position)), width: 28, height: 28, marginLeft: -14, marginTop: -14, borderRadius: 14}}
          />
        ))}
        {layout.canBePosed ? (
          <Pressable
            onPress={() => setByPose(on => !on)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Show the parts where they really stood"
            accessibilityState={{selected: layout.posed}}
            style={{position: 'absolute', right: 0, top: 0, padding: 4, opacity: layout.posed ? 1 : 0.5}}
          >
            <Ruler size={14} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      {picked ? (
        <PartDetails
          hover={{
            title: nameOf(picked),
            kind: KIND_LABEL[picked.entry.kind],
            details: picked.entry.element.details,
          }}
        />
      ) : null}
      <SchematicInspector inspection={inspection} selected={selected} onSelect={setSelected} />
    </View>
  );
}
