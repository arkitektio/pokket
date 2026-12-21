import {Text} from '@/components/ui/text';
import type {LightpathGraphFragment} from '@/lib/mikro/api/graphql';
import * as React from 'react';
import {Pressable, View} from 'react-native';
import Svg, {G, Path, Text as SvgText} from 'react-native-svg';
import {clip, fitFrame, type Fit, type Frame} from '../draw';
import {MONO, useSchematicPalette, type SchematicPalette} from '../palette';
import {PartDetails, SchematicInspector} from '../SchematicInspector';
import {boxFaces, depth, partFaces, project, type Face, type Point} from './isometric';
import {ELEMENT_PARTS, layoutLightPath, type LayoutNode, type LightPathLayout, type PartTone} from './lightPathLayout';
import {KIND_LABEL, buildLightPath, elementDetails, inspectLightPath, wavelengthToColor, type PathState} from './lightPathModel';

/**
 * orkestrator-next's `LightPathSchematic` for react-native-svg: the stand in
 * faint outline, the recorded elements standing on it, and the beam running
 * through them in its own colour. Without the 3D view (the phone's 3D is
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

const frameOf = (layout: LightPathLayout): Frame => {
  const points: Point[] = [
    ...layout.ghost.flatMap(part => boxFaces(part.center, part.size).flatMap(face => face.points)),
    ...layout.nodes.flatMap(node => ELEMENT_PARTS[node.entry.kind].flatMap(part => partFaces(node, part).flatMap(face => face.points))),
    ...layout.beams.flatMap(beam => beam.points.map(project)),
  ];
  if (points.length === 0) return {x: 0, y: 0, width: 1, height: 1};
  let x = Math.min(...points.map(point => point[0])) - PADDING;
  let y = Math.min(...points.map(point => point[1])) - PADDING;
  let width = Math.max(...points.map(point => point[0])) + PADDING - x;
  // Arm labels hang under their element.
  let height = Math.max(...points.map(point => point[1])) + PADDING * 2 - y;
  // Pad to the allowed shape rather than letterbox.
  if (width / height < MIN_ASPECT) {
    const wider = height * MIN_ASPECT;
    x -= (wider - width) / 2;
    width = wider;
  } else if (width / height > MAX_ASPECT) {
    const taller = width / MAX_ASPECT;
    y -= (taller - height) / 2;
    height = taller;
  }
  return {x, y, width, height};
};

const nodeColor = (node: LayoutNode, palette: SchematicPalette) => (node.nm === null ? undefined : palette.resolve(wavelengthToColor(node.nm)));

const ElementSolid = ({node, lit, fit, palette}: {node: LayoutNode; lit: boolean; fit: Fit; palette: SchematicPalette}) => (
  <G>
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

export function LightPathSchematic({
  graph,
  state,
}: {
  graph: LightpathGraphFragment;
  /** How the instrument was set: beam colours and element settings. */
  state?: PathState;
}) {
  const palette = useSchematicPalette();
  const layout = React.useMemo(() => layoutLightPath(buildLightPath(graph, state)), [graph, state]);
  const frame = React.useMemo(() => frameOf(layout), [layout]);
  const fit = React.useMemo(() => fitFrame(frame), [frame]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const inspection = React.useMemo(() => ({title: 'Light path', sections: inspectLightPath(graph, state), raw: graph}), [graph, state]);
  // Far to near, so a part in front covers the one behind it.
  const nodes = React.useMemo(() => [...layout.nodes].sort((a, b) => depth(a.position) - depth(b.position)), [layout]);
  const picked = nodes.find(node => node.id === selected);

  if (layout.nodes.length === 0) return <Text className="text-[11px] text-muted-foreground">no elements recorded</Text>;

  return (
    <View className="w-full gap-1.5">
      <View
        style={{width: '100%', aspectRatio: frame.width / frame.height}}
        accessibilityLabel={`Light path: ${nodes.map(node => node.entry.element.label).join(', ')}`}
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
              <G key={beam.id}>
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
            const [u, v] = project(node.position);
            const beside = node.axis === 'y';
            const [x, y] = fit.px(beside ? [u + 0.62, v] : [u, v + 0.5]);
            return (
              <SvgText
                key={node.id}
                x={x}
                y={y + (beside ? LABEL_SIZE * 0.35 : LABEL_SIZE * 0.75)}
                fontSize={LABEL_SIZE}
                fontFamily={MONO}
                textAnchor={beside ? 'start' : 'middle'}
                fill={palette.ink}
                fillOpacity={selected === node.id ? 1 : 0.6}
              >
                {clip(node.entry.element.label || KIND_LABEL[node.entry.kind], 12)}
              </SvgText>
            );
          })}
        </Svg>
        {nodes.map(node => (
          <Pressable
            key={node.id}
            onPress={() => setSelected(current => (current === node.id ? null : node.id))}
            accessibilityLabel={node.entry.element.label || KIND_LABEL[node.entry.kind]}
            style={{position: 'absolute', ...fit.at(project(node.position)), width: 28, height: 28, marginLeft: -14, marginTop: -14, borderRadius: 14}}
          />
        ))}
      </View>
      {picked ? (
        <PartDetails
          hover={{
            title: picked.entry.element.label || KIND_LABEL[picked.entry.kind],
            kind: KIND_LABEL[picked.entry.kind],
            details: elementDetails(picked.entry.element, picked.entry.state),
          }}
        />
      ) : null}
      <SchematicInspector inspection={inspection} selected={selected} onSelect={setSelected} />
    </View>
  );
}
