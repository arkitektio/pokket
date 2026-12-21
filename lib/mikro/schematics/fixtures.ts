import type { CtStateLike } from "./ctScene";
import type { MrStateLike } from "./mrScene";
import type { RigStateLike } from "./rigScene";

/**
 * Realistic recorded states, as the backend writes them (pint's short form).
 * Shared by the scene tests and anyone previewing the drawings.
 */

/** Whole-cell voltage clamp at physiological temperature. */
export const RIG_VOLTAGE_CLAMP: RigStateLike = {
  mode: "VOLTAGE_CLAMP",
  holdingPotential: "-70 mV",
  seriesResistance: "12 MΩ",
  membraneCapacitance: "25 pF",
  temperature: "307.15 K",
};

/** A 3 T MPRAGE: inversion-prepared 3D gradient echo. */
export const MR_MPRAGE: MrStateLike = {
  fieldStrength: "3 T",
  imagingFrequency: "123.25 MHz",
  sequence: ["GRADIENT_RECALLED", "INVERSION_RECOVERY"],
  sequenceName: "tfl3d1_16ns",
  acquisition: "THREE_D",
  repetitionTime: "2300 ms",
  echoTime: "2.98 ms",
  inversionTime: "900 ms",
  flipAngle: "9 deg",
  phaseEncoding: { axis: "y", reversed: false },
  inPlaneAcceleration: 2,
};

/** A diffusion-weighted spin-echo EPI with simultaneous multi-slice. */
export const MR_DWI: MrStateLike = {
  fieldStrength: "3 T",
  sequence: ["SPIN_ECHO", "ECHO_PLANAR"],
  sequenceName: "ep_b1000",
  acquisition: "TWO_D",
  repetitionTime: "3200 ms",
  echoTime: "89 ms",
  phaseEncoding: { axis: "y", reversed: true },
  totalReadoutTime: "45.6 ms",
  multibandFactor: 3,
  diffusion: { bValue: "1000 s/mm²", direction: [0.7, 0.1, 0.7] },
};

/** A routine spiral head CT. */
export const CT_SPIRAL: CtStateLike = {
  tubeVoltage: "120 kV",
  tubeCurrent: "200 mA",
  exposureTime: "500 ms",
  exposure: "100 mA·s",
  acquisition: "SPIRAL",
  pitch: 1,
  gantryTilt: "0 deg",
  sliceThickness: "1.25 mm",
  convolutionKernel: "STANDARD",
  focalSpot: "0.7 mm",
  sourceToDetector: "1085.6 mm",
  sourceToIsocenter: "541 mm",
  doseIndex: "45.3 mGy",
};

/** A tilted, sequenced CT. */
export const CT_SEQUENCED_TILTED: CtStateLike = {
  tubeVoltage: "120 kV",
  acquisition: "SEQUENCED",
  gantryTilt: "15 deg",
};
