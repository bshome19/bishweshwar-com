export interface CapacityInput {
  dailyUsers: number;
  readsPerUser: number;
  writesPerUser: number;
  payloadKb: number;
  /** Peak traffic divided by average traffic. */
  peakFactor: number;
  latencyMs: number;
  /** Requests one server handles at once. */
  concurrencyPerServer: number;
}

export interface CapacityResult {
  peakReads: number;
  peakWrites: number;
  egressMbps: number;
  storageTbPerYear: number;
  inFlight: number;
  servers: number;
}

const REPLICAS = 3;
const TARGET_UTILISATION = 0.7;

export function estimateCapacity(input: CapacityInput): CapacityResult {
  const perSecond = (perUser: number) => ((input.dailyUsers * perUser) / 86_400) * input.peakFactor;
  const peakReads = perSecond(input.readsPerUser);
  const peakWrites = perSecond(input.writesPerUser);
  const inFlight = ((peakReads + peakWrites) * input.latencyMs) / 1000;
  return {
    peakReads,
    peakWrites,
    egressMbps: (peakReads * input.payloadKb * 1000 * 8) / 1e6,
    storageTbPerYear: (input.dailyUsers * input.writesPerUser * input.payloadKb * 1000 * 365 * REPLICAS) / 1e12,
    inFlight,
    // One extra server, so that losing one does not push the rest past the target.
    servers: Math.ceil(inFlight / (input.concurrencyPerServer * TARGET_UTILISATION)) + 1,
  };
}
