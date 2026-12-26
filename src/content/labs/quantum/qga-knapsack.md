---
title: "Qubits, and a search inspired by them"
description: "Measure a qubit, then see whether the same idea helps to pack a knapsack."
category: "quantum"
technologies: ["TypeScript", "Genetic algorithms", "Dynamic programming"]
simulator: quantum
order: 3
---

## What the first simulator shows

A qubit is described by two amplitudes, $\cos\theta$ and $\sin\theta$. When you measure it you get one bit. The chance of a 1 is $\sin^2\theta$.

At 45 degrees both results are equally likely. A single measurement tells you little about the angle. You need many, and even 100 measurements rarely give exactly 50 of each.

Real amplitudes are complex numbers, and their phase is what makes quantum algorithms work. This model leaves the phase out, and so does the search below.

## What the second simulator shows

Both searches try to fill a knapsack with the most valuable items.

- The **classical genetic algorithm** keeps complete solutions, mixes good ones and flips a few bits at random.
- The **quantum-inspired** one keeps an angle for each item, measures the angles to get a solution, and turns them toward the best solution so far.

Both score the same number of solutions, start from the same seeds and repair overweight bags in the same way. The chart shows an average over 20 problems, because one lucky run proves nothing.

## What I found

- With small populations, the quantum-inspired search usually ends a little closer to the exact answer.
- With a population of 100 and only 2,000 solutions, it loses. It gets 20 rounds, too few to turn its angles far enough.
- The population size matters about as much as the choice of algorithm.

Neither gets any quantum speedup: both run on an ordinary processor. For the full explanation, read [Packing a knapsack with ideas from quantum computing](/blog/quantum-genetic-algorithm-knapsack/).
