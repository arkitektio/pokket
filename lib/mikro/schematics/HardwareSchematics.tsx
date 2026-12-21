import * as React from 'react';
import {buildCtScene, inspectCt, type CtStateLike} from './ctScene';
import {deviceSections, type DeviceLike} from './inspection';
import {IsoSchematic} from './IsoSchematic';
import {buildRigScene, inspectRig, type RigStateLike} from './rigScene';

type WithDevices = {devices?: readonly DeviceLike[] | null};

/** A recorded patch-clamp rig state, drawn (see `rigScene.ts`). */
export function RigSchematic({state}: {state: RigStateLike & WithDevices}) {
  const scene = React.useMemo(() => buildRigScene(state), [state]);
  const inspection = React.useMemo(
    () => ({title: 'Patch-clamp rig', sections: [...inspectRig(state), ...deviceSections(state.devices)], raw: state}),
    [state],
  );
  return <IsoSchematic scene={scene} minAspect={1.5} inspection={inspection} />;
}

/** A recorded CT scanner state, drawn (see `ctScene.ts`). */
export function CtSchematic({state}: {state: CtStateLike & WithDevices}) {
  const scene = React.useMemo(() => buildCtScene(state), [state]);
  const inspection = React.useMemo(
    () => ({title: 'CT scanner', sections: [...inspectCt(state), ...deviceSections(state.devices)], raw: state}),
    [state],
  );
  return <IsoSchematic scene={scene} minAspect={1.4} inspection={inspection} />;
}
