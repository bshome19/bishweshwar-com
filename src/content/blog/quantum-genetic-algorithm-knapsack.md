---
title: "Packing a knapsack with ideas from quantum computing"
description: "How a quantum-inspired genetic algorithm works, what the word quantum does and does not mean here, and how it compares with a classical one."
pubDate: 2023-11-10
updatedDate: 2026-12-26
category: "quantum"
tags: ["algorithms", "optimization", "genetic-algorithms", "quantum-computing"]
---

In the 0-1 knapsack problem you choose items to put in a bag. Each has a weight and a value, the bag holds a limited weight $W$, and you want the most value. Every item is either in or out, so $n$ items give $2^n$ combinations. The problem is NP-hard.

During my master's degree at Visva-Bharati University I studied quantum genetic algorithms, which approach problems like this one with a representation borrowed from quantum computing.

## Two ways to store a candidate

A classical genetic algorithm stores each candidate as bits:

$$
X = [x_1, x_2, \dots, x_n], \quad x_i \in \{0, 1\}
$$

It keeps a population of them, combines good ones and flips a few bits at random.

The quantum version stores a pair of numbers for each item, like the state of a qubit:

$$
|\psi_i\rangle = \alpha_i |0\rangle + \beta_i |1\rangle, \quad \alpha_i^2 + \beta_i^2 = 1
$$

Measuring it gives 1 with probability $\beta_i^2$ and 0 with probability $\alpha_i^2$. We only use real numbers, so one angle describes the pair: $\alpha_i = \cos\theta_i$ and $\beta_i = \sin\theta_i$.

So an individual is no longer one solution. It is a set of probabilities from which you can draw many solutions.

## What "quantum" means here

You will often read that such an individual "represents all $2^n$ states at once" and therefore searches them in parallel. On an ordinary computer that is not true. We store $n$ angles and draw one solution at a time, and each one has to be scored.

What the algorithm really does is learn a probability for each item. It belongs to the same family as estimation-of-distribution algorithms. "Quantum-inspired" is the honest name, and there is no quantum speedup.

## One round of the algorithm

**Measure.** For each item, draw a random number. The item goes in with probability $\sin^2\theta_i$.

**Repair.** If the bag is too heavy, take out random items until it fits. Giving such solutions a score of zero also works, but then most early candidates teach the search nothing.

**Rotate.** Compare the solution with the best one found so far. Where they differ, turn the angle a small step toward the best:

$$
\begin{bmatrix} \alpha_i' \\ \beta_i' \end{bmatrix} = \begin{bmatrix} \cos\Delta\theta & -\sin\Delta\theta \\ \sin\Delta\theta & \cos\Delta\theta \end{bmatrix} \begin{bmatrix} \alpha_i \\ \beta_i \end{bmatrix}
$$

Here it is in Python:

```python
import numpy as np

STEP = 0.01 * np.pi
MARGIN = 0.03 * np.pi  # keeps every item possible


def measure(angles, rng):
    return (rng.random(angles.size) < np.sin(angles) ** 2).astype(int)


def repair(bits, weights, capacity, rng):
    while bits @ weights > capacity:
        bits[rng.choice(np.flatnonzero(bits))] = 0
    return bits


def search(weights, values, capacity, population=10, rounds=500, seed=1):
    rng = np.random.default_rng(seed)
    angles = np.full((population, len(weights)), np.pi / 4)  # even odds
    best, best_value = np.zeros(len(weights), dtype=int), 0

    for _ in range(rounds):
        for row in angles:
            bits = repair(measure(row, rng), weights, capacity, rng)
            if bits @ values > best_value:
                best, best_value = bits.copy(), bits @ values
            row += STEP * (best - bits)  # +1 turns toward 1, -1 toward 0
            np.clip(row, MARGIN, np.pi / 2 - MARGIN, out=row)

    return best, best_value
```

The margin matters. Without it an angle can reach 0 or 90 degrees, and that item can never change again. The search would then get stuck on the first decent solution.

## Is it better than a classical one?

An earlier version of this post claimed a large advantage without showing any data. So I built both algorithms for this site and measured them.

Each search ran on the same 20 random problems with 100 items. Both could score 2,000 or 10,000 solutions. The table shows how close they came to the exact answer, on average.

| Population | Solutions scored | Quantum-inspired | Classical |
| ---: | ---: | ---: | ---: |
| 10 | 2,000 | 97.6% | 96.7% |
| 100 | 2,000 | 93.9% | 94.3% |
| 10 | 10,000 | 99.2% | 98.7% |
| 100 | 10,000 | 97.6% | 96.1% |

The quantum-inspired search did a little better in three of the four cases. The size of the population mattered about as much as the choice of algorithm. These are small, random problems and simple versions of both searches, so I would not draw a bigger conclusion.

You can [run the comparison in your browser](/labs/quantum/qga-knapsack/) and change the settings.

## When to use it

For a knapsack this size, use neither. Dynamic programming finds the exact answer in milliseconds, which is how I got the numbers above. Searches like these earn their place when the capacity is huge or the problem has extra rules that dynamic programming cannot express.
