import { createRng } from './rng';

export interface Knapsack {
  weights: number[];
  values: number[];
  capacity: number;
}

export interface SearchOptions {
  population: number;
  /** Solutions scored in total, so that two searches with different populations get equal work. */
  evaluations: number;
  seed: number;
}

export interface SearchResult {
  best: number;
  /** Best value found so far, after every `population` evaluations. */
  history: { evaluations: number; best: number }[];
}

/** Items whose value rises with their weight, which makes the instance harder than random ones. */
export function createKnapsack(items: number, seed: number): Knapsack {
  const rng = createRng(seed);
  const weights = Array.from({ length: items }, () => 5 + Math.floor(rng() * 45));
  const values = weights.map((w) => w + 5 + Math.floor(rng() * 10));
  return { weights, values, capacity: Math.floor(weights.reduce((a, b) => a + b, 0) / 2) };
}

/** The exact optimum by dynamic programming, to judge the searches against. */
export function solveExactly({ weights, values, capacity }: Knapsack): number {
  const best = new Array<number>(capacity + 1).fill(0);
  weights.forEach((weight, i) => {
    for (let c = capacity; c >= weight; c -= 1) best[c] = Math.max(best[c]!, best[c - weight]! + values[i]!);
  });
  return best[capacity]!;
}

/** Drops random items until the selection fits, then returns its value. */
function repair(bits: Uint8Array, { weights, values, capacity }: Knapsack, rng: () => number): number {
  let weight = 0;
  let value = 0;
  bits.forEach((bit, i) => {
    if (!bit) return;
    weight += weights[i]!;
    value += values[i]!;
  });
  while (weight > capacity) {
    const i = Math.floor(rng() * bits.length);
    if (!bits[i]) continue;
    bits[i] = 0;
    weight -= weights[i]!;
    value -= values[i]!;
  }
  return value;
}

/**
 * Quantum-inspired genetic algorithm. Every gene is an angle; sin² of it is the chance of taking the item.
 * After each measurement the angles rotate a little toward the best solution found so far.
 */
export function quantumInspired(problem: Knapsack, options: SearchOptions): SearchResult {
  const rng = createRng(options.seed);
  const n = problem.weights.length;
  const step = 0.01 * Math.PI;
  // Angles stop short of 0 and 90 degrees, so no gene ever becomes certain.
  const margin = 0.03 * Math.PI;
  const angles = Array.from({ length: options.population }, () => new Float64Array(n).fill(Math.PI / 4));
  let best = 0;
  let bestBits = new Uint8Array(n);
  const history: SearchResult['history'] = [];

  for (let used = 0; used + options.population <= options.evaluations; ) {
    for (const genes of angles) {
      const bits = Uint8Array.from(genes, (angle) => (rng() < Math.sin(angle) ** 2 ? 1 : 0));
      const value = repair(bits, problem, rng);
      if (value > best) {
        best = value;
        bestBits = bits.slice();
      }
      for (let i = 0; i < n; i += 1) {
        if (bits[i] === bestBits[i]) continue;
        const next = genes[i]! + (bestBits[i] ? step : -step);
        genes[i] = Math.min(Math.PI / 2 - margin, Math.max(margin, next));
      }
    }
    used += options.population;
    history.push({ evaluations: used, best });
  }
  return { best, history };
}

/** Classical genetic algorithm: tournament selection, uniform crossover, bit-flip mutation, one elite. */
export function classicalGenetic(problem: Knapsack, options: SearchOptions): SearchResult {
  const rng = createRng(options.seed);
  const n = problem.weights.length;
  const score = (bits: Uint8Array) => ({ bits, value: repair(bits, problem, rng) });
  let people = Array.from({ length: options.population }, () =>
    score(Uint8Array.from({ length: n }, () => (rng() < 0.5 ? 1 : 0))),
  );
  const fittest = () => people.reduce((a, b) => (b.value > a.value ? b : a));
  const pick = () => {
    const a = people[Math.floor(rng() * people.length)]!;
    const b = people[Math.floor(rng() * people.length)]!;
    return a.value >= b.value ? a : b;
  };

  let best = fittest();
  const history = [{ evaluations: options.population, best: best.value }];
  for (let used = options.population; used + options.population <= options.evaluations; ) {
    const next = [best];
    while (next.length < options.population + 1) {
      const mother = pick();
      const father = pick();
      const child = Uint8Array.from({ length: n }, (_, i) => {
        const bit = rng() < 0.5 ? mother.bits[i]! : father.bits[i]!;
        return rng() < 1 / n ? 1 - bit : bit;
      });
      next.push(score(child));
    }
    people = next;
    best = fittest();
    used += options.population;
    history.push({ evaluations: used, best: best.value });
  }
  return { best: best.value, history };
}

export interface CompareOptions {
  items: number;
  population: number;
  evaluations: number;
  runs: number;
}

export interface Comparison {
  /** Best value so far as a share of the optimum, averaged over all runs. */
  quantum: number[];
  classical: number[];
  quantumWins: number;
  classicalWins: number;
}

/** Runs both searches on the same problems with the same amount of work. */
export function compareSearches({ items, runs, ...options }: CompareOptions): Comparison {
  const steps = Math.floor(options.evaluations / options.population);
  const result: Comparison = {
    quantum: new Array<number>(steps).fill(0),
    classical: new Array<number>(steps).fill(0),
    quantumWins: 0,
    classicalWins: 0,
  };
  for (let seed = 1; seed <= runs; seed += 1) {
    const problem = createKnapsack(items, seed);
    const optimum = solveExactly(problem);
    const quantum = quantumInspired(problem, { ...options, seed });
    const classical = classicalGenetic(problem, { ...options, seed });
    if (quantum.best > classical.best) result.quantumWins += 1;
    if (classical.best > quantum.best) result.classicalWins += 1;
    for (let i = 0; i < steps; i += 1) {
      result.quantum[i] = result.quantum[i]! + quantum.history[i]!.best / optimum / runs;
      result.classical[i] = result.classical[i]! + classical.history[i]!.best / optimum / runs;
    }
  }
  return result;
}
