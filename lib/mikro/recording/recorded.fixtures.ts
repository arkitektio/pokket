import { Aberration, ColumnPosition, DetectorMode, DetectorType, ElectrodeType, EmitterType } from "@/lib/mikro/api/graphql";
import type { InstrumentPart, InstrumentWay, NominalLike } from "./recorded";
import type { RecordedLike } from "./recordingAt";
import {
  along,
  block,
  hold,
  loop,
  of,
  ramp,
  raw,
  read,
  reconstruction,
  recording,
} from "./testing";

/** Datasets as the server says them: what recorded them, and what was held, repeated and read. */

const EX = ["EXCITATION"];
const EM = ["EMISSION"];
/** A part of an instrument, with what it is sold as. */
const part = (kind: InstrumentPart["kind"], id: string, label: string | null, nominal: NominalLike = {}): InstrumentPart => ({
  id,
  kind,
  label,
  nominal,
});
const light = (source: string, target: string, roles: readonly string[] = [], via?: string): InstrumentWay => ({
  kind: "LIGHT",
  source,
  target,
  roles,
  via,
});
const wire = (source: string, target: string): InstrumentWay => ({ kind: "WIRE", source, target });

/** A two-channel confocal: a laser, an emission filter and a detector per channel. */
export const CONFOCAL: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 10, 512, 512],
  recordedWith: {
    elements: [
      { id: "l405", kind: "LASER", label: "405 nm", nominal: { wavelength: "405 nm" } },
      { id: "l561", kind: "LASER", label: "561 nm", nominal: { wavelength: "561 nm" } },
      { id: "dichroic", kind: "BEAM_SPLITTER", label: "Dichroic" },
      { id: "scan", kind: "SCANNER", label: "Galvo" },
      { id: "obj", kind: "OBJECTIVE", label: "Plan Apo 60x", nominal: { magnification: 60, numericalAperture: 1.4, immersion: "OIL" } },
      { id: "stage", kind: "STAGE", label: "Stage", holds: ["dish"] },
      { id: "dish", kind: "SAMPLE", label: "Dish" },
      { id: "pinhole", kind: "PINHOLE", label: "Pinhole" },
      {
        id: "wheel",
        kind: "CHANGER",
        label: "Emission wheel",
        slots: [
          { name: "1", holds: "f450" },
          { name: "2", holds: "f600" },
        ],
      },
      { id: "f450", kind: "FILTER", label: "450/50", nominal: { bands: [{ min: "425 nm", max: "475 nm" }] } },
      { id: "f600", kind: "FILTER", label: "600/50", nominal: { bands: [{ min: "575 nm", max: "625 nm" }] } },
      { id: "pmt", kind: "DETECTOR", label: "PMT", nominal: { modes: [DetectorMode.Integrating] } },
      { id: "hyd", kind: "DETECTOR", label: "HyD", nominal: { modes: [DetectorMode.Integrating, DetectorMode.Counting] } },
    ],
    edges: [
      light("l405", "dichroic", EX),
      light("l561", "dichroic", EX),
      light("dichroic", "scan", EX, "REFLECTED"),
      light("scan", "obj", EX),
      light("obj", "dish", EX),
      light("dish", "obj", EM),
      light("obj", "scan", EM),
      light("scan", "dichroic", EM),
      light("dichroic", "pinhole", EM, "TRANSMITTED"),
      light("pinhole", "wheel", EM),
      light("wheel", "pmt", EM),
      light("wheel", "hyd", EM),
    ],
  },
  // One channel after the other in every slice.
  recording: recording(
    hold([of("PINHOLE", "pinhole", { diameter: "50 micrometer" }), of("STAGE", "stage", { temperature: "37 degree_Celsius" })], { stated: [["PINHOLE_AIRY", "pinhole", 1.2]] }, [
      loop(["z"], [
        hold([of("CHANGER", "wheel", { slot: "1" }), of("LASER", "l405", { power: ramp("z", "5 milliwatt", { stop: "14 milliwatt" }) })], {}, [
          read("pmt", { into: { c: 0 }, settings: [of("DETECTOR", "pmt", { voltage: "700 volt" })] }),
        ]),
        hold([of("CHANGER", "wheel", { slot: "2" }), of("LASER", "l561", { power: "12 milliwatt" })], {}, [
          read("hyd", { into: { c: 1 }, settings: [of("DETECTOR", "hyd", { gain: 100, mode: "COUNTING" })] }),
        ]),
      ], { how: "IN_TURN" }),
    ]),
  ),
};

const SCANNER = [
  part("CONSOLE", "scanner", "Prisma"),
  part("GRADIENT", "gradients", null),
  { ...part("MAGNET", "magnet", "Magnet", { fieldStrength: "3 T", bore: "60 cm" }), manufacturer: "Siemens" },
  part("COIL", "body", "Body", { transmits: true, receives: false }),
  part("COIL", "head", "Head 64", { transmits: false, receives: true, channels: 64 }),
];

/** An inversion-prepared 3D gradient echo: every inversion is followed by a train of 176 small pulses. */
export const MPRAGE: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [176, 256, 256],
  recordedWith: { elements: SCANNER },
  recording: recording(
    hold([of("CONSOLE", "scanner", { imaging_frequency: "123.25 megahertz" })], {}, [
      reconstruction(
        [
          raw("ky", 128, ["y"], { acceleration: 2 }),
          raw("kz", 176, ["z"], { centerIndex: 88 }),
          raw("kx", 512, ["x"], { oversampling: 2 }),
        ],
        [
          loop(["ky"], [
            hold([of("COIL", "body")], { role: "INVERSION", at: "0 millisecond", stated: [["FLIP_ANGLE", "body", "180 degree"]] }),
            loop(["kz"], [
              hold([of("COIL", "body")], { role: "FAT_SUPPRESSION" }),
              hold([of("COIL", "body")], { role: "EXCITATION", at: "0 millisecond", duration: "1 millisecond", stated: [["FLIP_ANGLE", "body", "9 degree"]] }),
              read("head", { at: "2.98 millisecond", gives: ["kx"] }),
              hold([of("COIL", "body"), of("GRADIENT", "gradients")], { role: "SPOILING" }),
            ], { at: "284 millisecond", every: "7 millisecond", how: "IN_TURN" }),
          ], { every: "2300 millisecond", how: "IN_TURN" }),
        ],
        { method: "GRAPPA" },
      ),
    ]),
    { stated: [["SEQUENCE", null, "tfl3d1_16ns"], ["SEQUENCE", null, "GRADIENT_RECALLED, INVERSION_RECOVERY", "family"]] },
  ),
};

/** A diffusion-weighted echo-planar series: the weighting and its direction change over time. */
export const DWI: RecordedLike = {
  axisNames: ["t", "z", "y", "x"],
  shape: [3, 60, 128, 128],
  recordedWith: { elements: SCANNER },
  recording: recording(
    loop(["t"], [
      reconstruction(
        [raw("ky", 96, ["y"], { fraction: 0.75, centerIndex: 32, reversed: true }), raw("kx", 128, ["x"])],
        [
          loop(["z"], [
            hold([of("COIL", "body")], {
              role: "EXCITATION",
              at: "0 millisecond",
              duration: "2 millisecond",
              stated: [["FLIP_ANGLE", "body", "90 degree"], ["MULTIBAND_FACTOR", "body", 3]],
            }),
            hold(
              [
                of("GRADIENT", "gradients", {
                  direction_x: along("t", { numbers: [0, 0.7, 0] }),
                  direction_y: along("t", { numbers: [0, 0.1, 1] }),
                  direction_z: along("t", { numbers: [0, 0.7, 0] }),
                }),
              ],
              {
                role: "DIFFUSION",
                stated: [["B_VALUE", "gradients", along("t", { numbers: [0, 1000, 2000], unit: "second / millimeter ** 2" })]],
              },
            ),
            loop(["ky"], [
              read("head", { gives: ["kx"], stated: [["PIXEL_BANDWIDTH", "head", "2003 hertz"]] }),
            ], { at: "73 millisecond", every: "0.5 millisecond" }),
          ], { starts: along("z", { numbers: Array.from({ length: 60 }, (_, z) => (z % 20) * 160), unit: "millisecond" }), how: "IN_TURN" }),
        ],
      ),
    ], { every: "3200 millisecond" }),
    { stated: [["SEQUENCE", null, "ep2d_diff"], ["SEQUENCE", null, "SPIN_ECHO, ECHO_PLANAR", "family"]] },
  ),
};

/** Structured illumination: nine pictures of stripes, three ways round, are one image. */
export const SIM: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [12, 2048, 2048],
  recordedWith: {
    elements: [
      { id: "l488", kind: "LASER", label: "488 nm", nominal: { wavelength: "488 nm" } },
      { id: "grating", kind: "MODULATOR", label: "Grating" },
      { id: "obj", kind: "OBJECTIVE", label: "Plan Apo 100x" },
      { id: "sample", kind: "SAMPLE" },
      { id: "cam", kind: "CAMERA", label: "Camera" },
    ],
    edges: [
      light("l488", "grating", EX),
      light("grating", "obj", EX),
      light("obj", "sample", EX),
      light("sample", "obj", EM),
      light("obj", "cam", EM),
    ],
  },
  recording: recording(
    hold([of("LASER", "l488", { power: "5 milliwatt" })], {}, [
      loop(["z"], [
        reconstruction(
          [
            raw("angle", 3, ["y", "x"]),
            raw("phase", 3, ["y", "x"]),
            raw("row", 1024, ["y"], { by: "FOURIER" }),
            raw("column", 1024, ["x"], { by: "FOURIER" }),
          ],
          [
            loop(["angle", "phase"], [
              hold([of("MODULATOR", "grating", { angle: along("angle", { numbers: [0, 60, 120], unit: "degree" }) })], {}, [
                read("cam", { gives: ["row", "column"], duration: "50 millisecond" }),
              ]),
            ], { every: "60 millisecond" }),
          ],
          { method: "Wiener", corrections: ["bleaching"] },
        ),
      ], { every: "1 second" }),
    ]),
  ),
};

/** A cryo tilt series on a transmission microscope. */
export const TILT_SERIES: RecordedLike = {
  axisNames: ["t", "y", "x"],
  shape: [41, 4096, 4096],
  recordedWith: {
    elements: [
      part("CONSOLE", "krios", "Titan Krios"),
      part("ELECTRON_SOURCE", "gun", "X-FEG", { emitter: EmitterType.Schottky }),
      part("ELECTRON_LENS", "c2", "C2", { column: ColumnPosition.Condenser }),
      part("APERTURE", "c2ap", "C2 aperture", { column: ColumnPosition.Condenser, diameter: "50 µm" }),
      part("STAGE", "stage", "Compustage", { maxTilt: "70 deg", cryo: true }),
      part("ELECTRON_LENS", "objective", "Objective", { column: ColumnPosition.Objective }),
      part("PHASE_PLATE", "vpp", "Volta phase plate"),
      part("ELECTRON_LENS", "projector", "Projector", { column: ColumnPosition.Projector }),
      part("ENERGY_FILTER", "filter", "BioQuantum", { inColumn: false }),
      part("CAMERA", "k3", "K3", { detectorType: DetectorType.DirectElectron }),
    ],
  },
  recording: recording(
    hold(
      [
        of("ELECTRON_SOURCE", "gun", { voltage: "300 kilovolt" }),
        of("ELECTRON_LENS", "objective"),
        of("ELECTRON_LENS", "projector"),
        of("PHASE_PLATE", "vpp", { in_beam: false }),
        of("ENERGY_FILTER", "filter", { energy_width: "20 electron_volt" }),
        of("STAGE", "stage", { temperature: "80 kelvin" }),
      ],
      { stated: [["DEFOCUS", "objective", "-3.5 micrometer"], ["MAGNIFICATION", "projector", 53000]] },
      [
        loop(["t"], [
          hold([of("STAGE", "stage", { tilt: ramp("t", "-60 degree", { stop: "60 degree" }) })], {}, [
            read("k3", { duration: "0.5 second", settings: [of("CAMERA", "k3", { counting: true })] }),
          ]),
        ]),
      ],
    ),
    { stated: [["ACQUISITION_MODE", null, "TEM"], ["DOSE", null, "3 elementary_charge / angstrom ** 2"]] },
  ),
};

/** Two detectors of a scanning transmission microscope, a channel each. */
export const STEM: RecordedLike = {
  axisNames: ["c", "y", "x"],
  shape: [2, 1024, 1024],
  recordedWith: {
    elements: [
      part("ELECTRON_SOURCE", "gun", "Cold FEG"),
      part("MONOCHROMATOR", "mono", "Monochromator"),
      part("ELECTRON_LENS", "condenser", "Condenser", { column: ColumnPosition.Condenser }),
      part("CORRECTOR", "cs", "Probe corrector", { column: ColumnPosition.Condenser, corrects: [Aberration.Spherical] }),
      part("ELECTRON_LENS", "objective", "Objective", { column: ColumnPosition.Objective }),
      part("STAGE", "stage", "Stage"),
      part("DETECTOR", "haadf", "HAADF"),
      part("DETECTOR", "bf", "BF"),
    ],
  },
  recording: recording(
    hold([of("ELECTRON_SOURCE", "gun", { voltage: "200 kilovolt", current: "50 picoampere" }), of("ELECTRON_LENS", "objective")], { stated: [["CONVERGENCE_ANGLE", "objective", "25 milliradian"]] }, [
      loop(["y", "x"], [
        read("haadf", { into: { c: 0 }, gives: [], duration: "10 microsecond", settings: [of("DETECTOR", "haadf", { signal: "HIGH_ANGLE_DARK_FIELD" })] }),
        read("bf", { into: { c: 1 }, gives: [], duration: "10 microsecond", settings: [of("DETECTOR", "bf", { signal: "BRIGHT_FIELD" })] }),
      ], { how: "TOGETHER" }),
    ]),
    { stated: [["ACQUISITION_MODE", null, "STEM"]] },
  ),
};

/** A block milled by an ion beam and imaged section by section. */
export const FIB_SEM: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 800, 2048, 2048],
  recordedWith: {
    elements: [
      part("ELECTRON_SOURCE", "gun", "Gemini"),
      part("ELECTRON_LENS", "condenser", "Condenser", { column: ColumnPosition.Condenser }),
      part("APERTURE", "aperture", "Aperture"),
      part("ELECTRON_LENS", "objective", "Objective", { column: ColumnPosition.Objective }),
      part("STAGE", "stage", "Stage"),
      part("DETECTOR", "se", "SE2"),
      part("DETECTOR", "esb", "EsB"),
      part("ION_COLUMN", "fib", "FIB", { species: "Ga" }),
    ],
  },
  // The ion beam takes a section off after every picture.
  recording: recording(
    hold(
      [
        of("ELECTRON_SOURCE", "gun", { voltage: "1.5 kilovolt", current: "1 nanoampere" }),
        of("ELECTRON_LENS", "objective"),
        of("STAGE", "stage", { tilt: "54 degree" }),
      ],
      { stated: [["WORKING_DISTANCE", "objective", "5 millimeter"]] },
      [
        loop(["z"], [
          block("TOGETHER", [
            read("se", { into: { c: 0 }, settings: [of("DETECTOR", "se", { signal: "SECONDARY" })] }),
            read("esb", { into: { c: 1 }, settings: [of("DETECTOR", "esb", { signal: "BACKSCATTERED" })] }),
          ]),
          hold([of("ION_COLUMN", "fib", { voltage: "30 kilovolt", current: "700 picoampere" })], { duration: "20 second" }),
        ], { how: "IN_TURN" }),
      ],
    ),
    { stated: [["ACQUISITION_MODE", null, "SEM"], ["SLICE_THICKNESS", null, "8 nanometer"]] },
  ),
};

const CT_SCANNER = [
  part("CONSOLE", "scanner", "Scanner"),
  part("XRAY_TUBE", "tube", "Tube", { material: "W" }),
  part("FILTER", "al", "Aluminium", { material: "Al", thickness: "0.5 mm" }),
  part("FILTER", "cu", "Copper", { material: "Cu", thickness: "0.1 mm" }),
  part("GANTRY", "gantry", "Gantry", { bore: "70 cm" }),
  part("STAGE", "table", "Table"),
  part("DETECTOR", "detector", "Detector", { rows: 64 }),
];

/** The projections of a micro-CT, before anything was reconstructed: the tube goes round with `t`. */
export const PROJECTIONS: RecordedLike = {
  axisNames: ["t", "y", "x"],
  shape: [361, 512, 512],
  recordedWith: { elements: CT_SCANNER },
  recording: recording(
    hold([of("FILTER", "cu", { in_beam: false })], {}, [
      loop(["t"], [
        hold(
          [
            of("XRAY_TUBE", "tube", { voltage: "120 kilovolt", current: "200 milliampere" }),
            of("GANTRY", "gantry", { angle: ramp("t", "0 degree", { step: "1 degree" }), source_to_detector: "1085.6 millimeter" }),
          ],
          {},
          [loop([], [read("detector", { duration: "500 millisecond" })], { times: 4, combined: "MEAN" })],
        ),
      ]),
    ]),
    {
      stated: [
        ["ACQUISITION_MODE", null, "SEQUENCED"],
        ["CT_DOSE_INDEX", null, "45.3 milligray"],
        ["TUBE_CHARGE", "tube", "100 milliampere * second"],
      ],
    },
  ),
};

/** The slices of a hospital's CT: the tube went round, and each was calculated from all it saw. */
export const CT_SLICES: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [40, 512, 512],
  recordedWith: { elements: CT_SCANNER },
  recording: recording(
    hold(
      [
        of("XRAY_TUBE", "tube", { voltage: "120 kilovolt", current: ramp("z", "180 milliampere", { step: "2 milliampere" }) }),
      ],
      {},
      [
        loop(["z"], [
          reconstruction(
            [raw("angle", 984, ["y", "x"], { by: "PROJECTION" }), raw("detector", 888, ["y", "x"], { by: "PROJECTION" })],
            [loop(["angle"], [read("detector", { gives: ["detector"] })], { every: "0.5 millisecond" })],
            { method: "FILTERED_BACK_PROJECTION", kernel: "STANDARD", corrections: ["beam hardening"] },
          ),
        ]),
      ],
    ),
    { stated: [["ACQUISITION_MODE", null, "SPIRAL"], ["SLICE_THICKNESS", null, "1.25 millimeter"], ["PITCH", "table", 0.9]] },
  ),
};

/** One pixel of a STED channel: excite, deplete, and listen until long after. */
export const STED: RecordedLike = {
  axisNames: ["y", "x"],
  shape: [64, 64],
  recordedWith: {
    elements: [
      { id: "l640", kind: "LASER", label: "640 nm" },
      { id: "l775", kind: "LASER", label: "775 nm" },
      { id: "bleach", kind: "LASER", label: "405 nm" },
      { id: "sample", kind: "SAMPLE" },
      { id: "apd", kind: "DETECTOR", label: "APD" },
    ],
    edges: [
      light("l640", "sample"),
      light("l775", "sample"),
      light("bleach", "sample"),
      light("sample", "apd", EM),
    ],
  },
  recording: recording(
    block("IN_TURN", [
      hold([of("LASER", "bleach", { power: "9 milliwatt" })], { duration: "1 second", role: "MANIPULATION" }),
      loop(["y", "x"], [
        hold([of("LASER", "l640", { power: "1 milliwatt" })], { duration: "100 picosecond", role: "EXCITATION" }),
        hold([of("LASER", "l775", { power: "200 milliwatt" })], { at: "100 picosecond", duration: "600 picosecond", role: "DEPLETION" }),
        read("apd", { gives: [], at: "750 picosecond", duration: "8 nanosecond" }),
      ], { how: "TOGETHER", every: "10 microsecond" }),
    ]),
    { startedAt: "2026-12-01T10:00:00+00:00" },
  ),
};

/** A patched cell stepped to a higher voltage from one sweep to the next, a drug from the third on. */
export const PATCHED: RecordedLike = {
  axisNames: ["sweep", "t"],
  shape: [4, 20000],
  recordedWith: {
    elements: [
      part("ELECTRODE", "pipette", "Pipette", { electrodeType: ElectrodeType.PatchPipette, resistance: "5 MΩ" }),
      part("HEADSTAGE", "headstage", "Headstage"),
      part("AMPLIFIER", "amplifier", "MultiClamp 700B"),
      part("BATH", "bath", "Bath"),
    ],
    edges: [wire("pipette", "headstage"), wire("headstage", "amplifier")],
  },
  recording: recording(
    hold(
      [
        of("AMPLIFIER", "amplifier", { clamp: "VOLTAGE_CLAMP", low_pass: "10 kilohertz" }),
        of("BATH", "bath", { temperature: "32 degree_Celsius", solution: along("sweep", { texts: ["ACSF", "ACSF", "TTX", "TTX"] }) }),
      ],
      {},
      [
        loop(["sweep"], [
          read("headstage", { gives: ["t"], duration: "1 second" }),
          block("IN_TURN", [
            hold([of("HEADSTAGE", "headstage", { voltage: "-70 millivolt" })], { duration: "100 millisecond" }),
            hold([of("HEADSTAGE", "headstage", { voltage: ramp("sweep", "-60 millivolt", { step: "20 millivolt" }) })], { at: "100 millisecond", duration: "500 millisecond" }),
            hold([of("HEADSTAGE", "headstage", { voltage: "-70 millivolt" })], { at: "600 millisecond", duration: "400 millisecond" }),
          ]),
        ], { how: "TOGETHER", every: "5 second" }),
      ],
    ),
    {
      stated: [
        ["SERIES_RESISTANCE", "headstage", along("sweep", { numbers: [12, 12, 13, 15], unit: "megaohm" })],
      ],
    },
  ),
};
