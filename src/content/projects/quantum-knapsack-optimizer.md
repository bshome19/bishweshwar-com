---
title: "Quantum genetic algorithm for the knapsack problem"
description: "A search algorithm that borrows the idea of qubits to pack a knapsack, from my master's studies. You can run a version of it here."
status: "completed"
category: "Optimization"
technologies: ["Python", "NumPy", "Evolutionary algorithms"]
featured: true
order: 2
---

## The problem

You have a set of items, each with a weight and a value, and a bag that holds a limited weight. Which items give the most value? With 50 items there are more than $10^{15}$ combinations, so trying them all is not an option.

## The idea

A classical genetic algorithm keeps a population of candidate solutions, each a string of zeros and ones. This one stores an angle for every item instead. The angle sets the chance that the item is taken:

$$
P(x_i = 1) = \sin^2 \theta_i
$$

That is how a qubit behaves when you measure it. In each round the algorithm:

1. draws a solution from every set of angles
2. scores it, and remembers the best one so far
3. turns each angle a little toward that best solution

At first every item has an even chance. Over time the angles lean toward good choices, but never become certain, so the search can still change its mind.

## What it is not

It runs on an ordinary computer. It uses the mathematics of qubits as a way to describe probabilities, and gets no quantum speedup. "Quantum-inspired" is the accurate name.

## Does it help?

For this site I wrote a second version in TypeScript, with a classical genetic algorithm next to it. Both may score the same number of solutions, and dynamic programming gives the exact answer to compare with. In my runs the quantum-inspired version ended slightly closer to the optimum with small populations, usually by less than one percentage point. With a population of 100 and little time, the classical one did better.

[Run the comparison yourself](/labs/quantum/qga-knapsack/), or read [how the algorithm works](/blog/quantum-genetic-algorithm-knapsack/).
