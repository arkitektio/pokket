import * as React from 'react';
import {Pressable, View} from 'react-native';
import Svg, {ClipPath, Defs, G, Path, Text as SvgText} from 'react-native-svg';
import {clip, fitFrame, type Fit} from './draw';
import type {SchematicInspection} from './inspection';
import {SHADE, type Point} from './iso';
import {MONO, useSchematicPalette, type SchematicPalette} from './palette';
import {ENERGY, frameOf, type IsoScene, type SchematicLabel, type SchematicLine, type SchematicSolid} from './scene';
import {PartDetails, SchematicInspector} from './SchematicInspector';

/**
 * orkestrator-next's `IsoSchematic` for react-native-svg: the drawing the rig,
 * MR and CT spokes share. Hover becomes a tap: a tapped part lights up and its
 * card opens under the picture, where the hover card stood.
 */

/** Label size in canvas pixels: orkestrator's 9px mono. */
export const LABEL_SIZE = 9;

const Solid = ({shape, lit, clipId, fit, palette}: {shape: SchematicSolid; lit: boolean; clipId?: string; fit: Fit; palette: SchematicPalette}) => {
  const ink = palette.resolve(shape.color);
  return (
    <G clipPath={clipId ? `url(#${clipId})` : undefined}>
      {shape.faces.map((face, index) => {
        const fillOpacity =
          shape.fillOpacity ??
          (shape.style === 'ghost'
            ? 0.025
            : shape.style === 'hole'
              ? 0.55
              : shape.style === 'tint'
                ? Math.min(0.85, SHADE[face.shade] * 1.4)
                : shape.style === 'shell'
                  ? SHADE[face.shade] * 0.4
                  : SHADE[face.shade]);
        return (
          <Path
            key={index}
            d={fit.face(face)}
            fillRule="evenodd"
            fill={shape.style === 'hole' ? palette.hole : ink}
            fillOpacity={fillOpacity}
            stroke={ink}
            strokeOpacity={shape.style === 'ghost' ? 0.16 : shape.style === 'hole' ? 0.25 : lit ? 1 : 0.7}
            strokeWidth={lit ? 1.25 : 0.75}
            strokeLinejoin="round"
          />
        );
      })}
    </G>
  );
};

const arrowHead = (points: Point[], size = 0.16): Point[] | null => {
  if (points.length < 2) return null;
  const [x1, y1] = points[points.length - 1];
  const [x0, y0] = points[points.length - 2];
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length];
  return [
    [x1 - dx * size - dy * size * 0.55, y1 - dy * size + dx * size * 0.55],
    [x1, y1],
    [x1 - dx * size + dy * size * 0.55, y1 - dy * size - dx * size * 0.55],
  ];
};

const Line = ({shape, lit, clipId, fit, palette}: {shape: SchematicLine; lit: boolean; clipId?: string; fit: Fit; palette: SchematicPalette}) => {
  const d = fit.path(shape.points, shape.closed ?? false);
  const color = palette.resolve(shape.color);
  const width = (shape.width ?? 1.5) * (lit ? 1.3 : 1);
  const head = shape.arrow ? arrowHead(shape.points) : null;
  return (
    <G clipPath={clipId ? `url(#${clipId})` : undefined}>
      {shape.fill ? <Path d={fit.path(shape.points)} fill={palette.resolve(shape.fill)} fillOpacity={shape.fillOpacity ?? 0.18} stroke="none" /> : null}
      {shape.glow ? <Path d={d} fill="none" stroke={color} strokeOpacity={0.28} strokeWidth={width * 3.3} strokeLinecap="round" strokeLinejoin="round" /> : null}
      <Path
        d={d}
        fill="none"
        stroke={color}
        strokeOpacity={shape.opacity ?? 1}
        strokeWidth={width}
        strokeDasharray={shape.dashed ? [3, 3] : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {head ? (
        <Path d={fit.path(head, false)} fill="none" stroke={color} strokeOpacity={shape.opacity ?? 1} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
    </G>
  );
};

const OFFSET: Record<SchematicLabel['place'], Point> = {
  below: [0, 0.28],
  above: [0, -0.22],
  right: [0.25, 0],
  left: [-0.25, 0],
};

const ANCHOR: Record<SchematicLabel['place'], 'middle' | 'start' | 'end'> = {below: 'middle', above: 'middle', right: 'start', left: 'end'};

/** From the point a label hangs off to its baseline, in pixels: below hangs under, the sides centre on it. */
const BASELINE: Record<SchematicLabel['place'], number> = {below: LABEL_SIZE * 0.75, above: 0, right: LABEL_SIZE * 0.35, left: LABEL_SIZE * 0.35};

/** The canvas: the shapes, their labels and a tap target per recorded part. */
export function IsoSchematic({
  scene,
  minAspect,
  maxAspect,
  inspection,
  children,
}: {
  scene: IsoScene;
  minAspect?: number;
  maxAspect?: number;
  /** Everything the picture was drawn from, listed under it. */
  inspection?: SchematicInspection;
  /** Drawn right under the picture, above the tapped part's card (the MR sequence). */
  children?: React.ReactNode;
}) {
  const palette = useSchematicPalette();
  const frame = React.useMemo(() => frameOf(scene, minAspect, maxAspect), [scene, minAspect, maxAspect]);
  const fit = React.useMemo(() => fitFrame(frame), [frame]);
  const [selected, setSelected] = React.useState<string | null>(null);
  // Clip ids are document-wide: one sheet lists several schematics.
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipIdOf = (key?: string) => (key && scene.clips?.[key] ? `${uid}-${key}` : undefined);
  const hotspot = scene.hotspots.find(spot => spot.part === selected);

  return (
    <View className="w-full gap-1.5">
      <View style={{width: '100%', aspectRatio: frame.width / frame.height}} accessibilityLabel={scene.aria}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${fit.width} ${fit.height}`}>
          {scene.clips ? (
            <Defs>
              {Object.entries(scene.clips).map(([key, points]) => (
                <ClipPath key={key} id={`${uid}-${key}`}>
                  <Path d={fit.path(points)} />
                </ClipPath>
              ))}
            </Defs>
          ) : null}
          {scene.shapes.map(shape => {
            const lit = selected !== null && shape.part === selected;
            const clipId = clipIdOf(shape.clip);
            return shape.type === 'solid' ? (
              <Solid key={shape.id} shape={shape} lit={lit} clipId={clipId} fit={fit} palette={palette} />
            ) : (
              <Line key={shape.id} shape={shape} lit={lit} clipId={clipId} fit={fit} palette={palette} />
            );
          })}
          {scene.labels.map(label => {
            const [du, dv] = OFFSET[label.place];
            const [x, y] = fit.px([label.at[0] + du, label.at[1] + dv]);
            const lit = label.part !== undefined && label.part === selected;
            return (
              <SvgText
                key={label.id}
                x={x}
                y={y + BASELINE[label.place]}
                fontSize={LABEL_SIZE}
                fontFamily={MONO}
                textAnchor={ANCHOR[label.place]}
                fill={label.energy ? palette.resolve(ENERGY) : palette.ink}
                fillOpacity={lit ? 1 : selected === null ? 0.8 : 0.45}
              >
                {clip(label.text, 18)}
              </SvgText>
            );
          })}
        </Svg>
        {scene.hotspots.map(spot => (
          <Pressable
            key={spot.part}
            onPress={() => setSelected(current => (current === spot.part ? null : spot.part))}
            accessibilityLabel={spot.hover.title}
            style={{position: 'absolute', ...fit.at(spot.at), width: 32, height: 32, marginLeft: -16, marginTop: -16, borderRadius: 16}}
          />
        ))}
      </View>
      {children}
      {hotspot ? <PartDetails hover={hotspot.hover} /> : null}
      {inspection ? <SchematicInspector inspection={inspection} selected={selected} onSelect={setSelected} /> : null}
    </View>
  );
}
