import * as React from 'react';
import {View} from 'react-native';
import Svg, {G, Path, Text as SvgText} from 'react-native-svg';
import {CANVAS} from './draw';
import {deviceSections, type DeviceLike, type InspectSection} from './inspection';
import {IsoSchematic} from './IsoSchematic';
import {buildMrScene, inspectMr, type MrStateLike} from './mrScene';
import {buildSequenceLayout, type SeqTone, type SequenceLayout} from './mrSequence';
import {MONO, useSchematicPalette} from './palette';
import {ENERGY} from './scene';

const toPoints = (points: [number, number][]) =>
  points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');

/** Stroke widths in screen pixels, as orkestrator's non-scaling strokes. */
const STROKE: Record<SeqTone, {width: number; opacity: number}> = {
  rf: {width: 1.3, opacity: 1},
  grad: {width: 1, opacity: 0.85},
  signal: {width: 1.1, opacity: 0.9},
  axis: {width: 0.75, opacity: 0.22},
};

/** Layout units per text line: the layout is 100 wide, so ~3.5 reads as a small label. */
const FONT = 3.5;

/**
 * The pulse-sequence diagram (`mrSequence.ts`): RF, diffusion gradients and
 * signal, with TI / TE / TR brackets. Not to one time scale: the brackets
 * carry the values and a // marks the broken stretch to the next excitation.
 */
export function MrSequenceDiagram({layout}: {layout: SequenceLayout}) {
  const palette = useSchematicPalette();
  const energy = palette.resolve(ENERGY);
  // The layout is drawn in its own units; strokes are divided back to pixels.
  const unit = layout.width / CANVAS;
  const colorOf = (tone: SeqTone) => (tone === 'rf' ? energy : palette.ink);

  return (
    <View style={{width: '100%', aspectRatio: layout.width / layout.height}} accessibilityLabel={`Pulse sequence: ${layout.spans.map(span => span.text).join(', ')}`}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${layout.width} ${layout.height}`}>
        {layout.rows.map(row => (
          <SvgText key={row.id} x={0} y={row.y + FONT * 0.35} fontSize={FONT} fontFamily={MONO} fill={palette.ink} fillOpacity={0.45}>
            {row.label}
          </SvgText>
        ))}
        {layout.paths.map(path => {
          const stroke = STROKE[path.tone];
          const color = colorOf(path.tone);
          return (
            <Path
              key={path.id}
              d={toPoints(path.points) + (path.closed ? ' Z' : '')}
              fill={path.closed ? color : 'none'}
              fillOpacity={path.closed ? 0.18 : undefined}
              stroke={color}
              strokeOpacity={stroke.opacity * (path.faint ? 0.45 : 1)}
              strokeWidth={stroke.width * unit}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
        {layout.texts.map(text => (
          <SvgText
            key={text.id}
            x={text.x}
            y={text.y}
            textAnchor={text.anchor}
            fontSize={FONT}
            fontFamily={MONO}
            fill={text.tone === 'rf' ? energy : palette.ink}
            fillOpacity={(text.tone === 'rf' ? 1 : 0.8) * (text.faint ? 0.55 : 1)}
          >
            {text.text}
          </SvgText>
        ))}
        {layout.spans.map(span => (
          <G key={span.id}>
            <Path
              d={
                span.breakAt != null
                  ? `M${span.x0} ${span.y - 1.2} V${span.y} H${span.breakAt} M${span.breakAt + 5} ${span.y} H${span.x1} V${span.y - 1.2}`
                  : `M${span.x0} ${span.y - 1.2} V${span.y} H${span.x1} V${span.y - 1.2}`
              }
              fill="none"
              stroke={palette.ink}
              strokeOpacity={0.5}
              strokeWidth={0.75 * unit}
            />
            {span.breakAt != null ? (
              <Path
                d={`M${span.breakAt + 0.6} ${span.y + 1.3} L${span.breakAt + 1.8} ${span.y - 1.3} M${span.breakAt + 3.2} ${span.y + 1.3} L${span.breakAt + 4.4} ${span.y - 1.3}`}
                fill="none"
                stroke={palette.ink}
                strokeOpacity={0.5}
                strokeWidth={0.75 * unit}
              />
            ) : null}
            <SvgText
              x={span.breakAt != null ? (span.x0 + span.breakAt) / 2 : (span.x0 + span.x1) / 2}
              y={span.y + FONT * 1.05}
              textAnchor="middle"
              fontSize={FONT}
              fontFamily={MONO}
              fill={palette.ink}
              fillOpacity={0.85}
            >
              {span.text}
            </SvgText>
          </G>
        ))}
      </Svg>
    </View>
  );
}

/** A recorded MR scanner state: the magnet (`mrScene.ts`) over its sequence timing. */
export function MrSchematic({
  state,
  parts,
}: {
  state: MrStateLike & {devices?: readonly DeviceLike[] | null};
  /** Each part it was recorded with and how that was set, for the inspector. */
  parts?: readonly InspectSection[];
}) {
  const scene = React.useMemo(() => buildMrScene(state), [state]);
  const sequence = React.useMemo(() => buildSequenceLayout(state), [state]);
  const inspection = React.useMemo(
    () => ({title: 'MR scanner', sections: [...inspectMr(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state}),
    [state, parts],
  );
  return (
    <IsoSchematic scene={scene} minAspect={1.5} inspection={inspection}>
      {sequence ? <MrSequenceDiagram layout={sequence} /> : null}
    </IsoSchematic>
  );
}
