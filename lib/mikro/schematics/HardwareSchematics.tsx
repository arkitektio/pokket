import * as React from 'react';
import {buildCtScene, inspectCt, type CtStateLike} from './ctScene';
import {buildEmScene, inspectEm, type EmStateLike} from './emScene';
import {deviceSections, type DeviceLike, type InspectSection} from './inspection';
import {IsoSchematic} from './IsoSchematic';
import {buildProbeScene, inspectProbe, type ProbeStateLike} from './probeScene';
import {buildRigScene, inspectRig, type RigStateLike} from './rigScene';

type WithDevices = {devices?: readonly DeviceLike[] | null};

/** Each part it was recorded with and how that was set, for the inspector. */
type Parts = {parts?: readonly InspectSection[]};

/** A recorded patch-clamp rig state, drawn (see `rigScene.ts`). */
export function RigSchematic({state, parts}: {state: RigStateLike & WithDevices} & Parts) {
  const scene = React.useMemo(() => buildRigScene(state), [state]);
  const inspection = React.useMemo(
    () => ({title: 'Patch-clamp rig', sections: [...inspectRig(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state}),
    [state, parts],
  );
  return <IsoSchematic scene={scene} minAspect={1.5} inspection={inspection} />;
}

/** A recorded CT scanner state, drawn (see `ctScene.ts`). */
export function CtSchematic({state, parts}: {state: CtStateLike & WithDevices} & Parts) {
  const scene = React.useMemo(() => buildCtScene(state), [state]);
  const inspection = React.useMemo(
    () => ({title: 'CT scanner', sections: [...inspectCt(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state}),
    [state, parts],
  );
  return <IsoSchematic scene={scene} minAspect={1.4} inspection={inspection} />;
}

/** An electron microscope as it recorded something, drawn (see `emScene.ts`). */
export function EmSchematic({state}: {state: EmStateLike}) {
  const scene = React.useMemo(() => buildEmScene(state), [state]);
  const inspection = React.useMemo(() => ({title: 'Electron microscope', sections: inspectEm(state), raw: state}), [state]);
  // A column is tall: squarer than the other drawings, or it is lost in the middle.
  return <IsoSchematic scene={scene} minAspect={1.1} inspection={inspection} />;
}

/** A probe as it recorded something, drawn (see `probeScene.ts`). */
export function ProbeSchematic({state, parts}: {state: ProbeStateLike} & Parts) {
  const scene = React.useMemo(() => buildProbeScene(state), [state]);
  const inspection = React.useMemo(() => ({title: 'Probe', sections: [...inspectProbe(state), ...(parts ?? [])], raw: state}), [state, parts]);
  return <IsoSchematic scene={scene} minAspect={1.4} inspection={inspection} />;
}
