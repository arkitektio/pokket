import { evaluateCallAt, parsePortCall } from "@/lib/ports/calls";

/**
 * A `Fits`: what an implementation can handle of one structure argument, a
 * comparison over that object's descriptors (`value/@pkg~1key`) and the
 * agent's hardware (`agent/memory_mib`). The server tests the same formula
 * when it picks an agent; `__tests__/fits_corpus.json` holds pokket,
 * orkestrator and the server to the same answers. orkestrator's
 * `rekuest/lib/fits.ts`.
 */
export type FitFormula = { port: string; callJson: unknown; source?: string | null };

export type FitVerdict = "yes" | "no" | "unknown";

/** What an agent reports of its machine. */
export type AgentHardwareValues = {
  cpuCount?: number | null;
  memoryMib?: number | null;
  gpus?: readonly { memoryMib?: number | null }[] | null;
};

const unescape = (segment: string) => segment.replace(/~1/g, "/").replace(/~0/g, "~");

/** A hardware name as formulas say it (`gpu_memory_mib`: the largest GPU's). */
export const readHardware = (hardware: AgentHardwareValues | null | undefined, name: string): unknown => {
  const gpus = hardware?.gpus;
  switch (name) {
    case "cpu_count":
      return hardware?.cpuCount;
    case "memory_mib":
      return hardware?.memoryMib;
    case "gpu_count":
      return gpus?.length;
    case "gpu_memory_mib": {
      const memories = (gpus ?? []).flatMap((gpu) => gpu.memoryMib ?? []);
      return memories.length ? Math.max(...memories) : null;
    }
    default:
      return undefined;
  }
};

/** Whether one object fits one formula on this hardware. A formula that cannot be read fits nothing. */
export const fitHolds = (
  callJson: unknown,
  descriptors: Record<string, unknown>,
  hardware: AgentHardwareValues | null | undefined,
): boolean => {
  const parsed = parsePortCall(callJson);
  if (!parsed.ok) return false;
  const result = evaluateCallAt(parsed.value, (path) => {
    const [root, name = ""] = path.split("/");
    const value = root === "agent" ? readHardware(hardware, name) : descriptors[unescape(name)];
    return typeof value === "number" ? value : null;
  });
  return result.ok && result.value === true;
};

/** An implementation's answer for what is picked: unknown while an object it limits is not picked or not described. */
export const fitsImplementation = (
  implementation: { fits?: readonly FitFormula[] | null; agent: { hardware?: AgentHardwareValues | null } },
  descriptors: Record<string, Record<string, unknown>>,
): { verdict: FitVerdict; refused?: FitFormula } => {
  let verdict: FitVerdict = "yes";
  for (const fit of implementation.fits ?? []) {
    const described = descriptors[fit.port];
    if (!described || Object.keys(described).length === 0) {
      verdict = "unknown";
    } else if (!fitHolds(fit.callJson, described, implementation.agent.hardware)) {
      return { verdict: "no", refused: fit };
    }
  }
  return { verdict };
};

/**
 * Where to send the run, given each live implementation's answer: when some
 * refuse, one that fits (else one that may); when all refuse, why. Nothing
 * when none states a limit, or none refuses: the server picks as it would.
 */
export const fitDecision = (
  answers: readonly { id: string; verdict: FitVerdict; refused?: FitFormula }[],
): { pin?: string; refused?: FitFormula } => {
  const refusing = answers.filter((answer) => answer.verdict === "no");
  if (refusing.length === 0) return {};
  if (refusing.length === answers.length) return { refused: refusing[0].refused };
  const pin = answers.find((answer) => answer.verdict === "yes") ?? answers.find((answer) => answer.verdict === "unknown");
  return { pin: pin?.id };
};
