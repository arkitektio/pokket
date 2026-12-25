import type { Drawing } from '@/lib/mikro/recording/drawingAt';
import { CtSchematic, EmSchematic, ProbeSchematic, RigSchematic } from '@/lib/mikro/schematics/HardwareSchematics';
import { LightPathSchematic } from '@/lib/mikro/schematics/lightpath/LightPathSchematic';
import { ListsFields } from '@/lib/mikro/schematics/SchematicInspector';
import { MrSchematic } from '@/lib/mikro/schematics/MrSchematic';
import { Heading } from '@/components/mikro/recording/Rows';
import * as React from 'react';
import { View } from 'react-native';

const One = ({ drawing }: { drawing: Drawing }) => {
  switch (drawing.kind) {
    case 'light':
      return <LightPathSchematic path={drawing.path} />;
    case 'mr':
      return <MrSchematic state={drawing.state} parts={drawing.parts} />;
    case 'em':
      return <EmSchematic state={drawing.state} />;
    case 'ct':
      return <CtSchematic state={drawing.state} parts={drawing.parts} />;
    case 'probe':
      return <ProbeSchematic state={drawing.state} parts={drawing.parts} />;
    case 'rig':
      return <RigSchematic state={drawing.state} parts={drawing.parts} />;
  }
};

const MACHINE: Record<Drawing['kind'], string> = {
  light: 'Light path',
  mr: 'MR scanner',
  em: 'Electron microscope',
  ct: 'CT scanner',
  rig: 'Patch clamp',
  probe: 'Probe',
};

/**
 * What a dataset was recorded with, drawn as it was set at one position. An
 * instrument that is several machines has them one under the other, those that
 * did nothing for this fainter.
 */
export const RecordedDrawings = ({ drawings }: { drawings: readonly Drawing[] }) => (
  <ListsFields.Provider value={false}>
    {drawings.map((one) => (
      <View key={one.kind} className="gap-1">
        <Heading about={one.idle ? 'not used for this' : null}>{MACHINE[one.kind]}</Heading>
        <View className={one.idle ? 'opacity-40' : ''}>
          <One drawing={one} />
        </View>
      </View>
    ))}
  </ListsFields.Provider>
);
