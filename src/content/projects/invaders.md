---
title: "Invaders in the terminal"
description: "A small arcade game I wrote to learn Rust, with drawing on a separate thread."
status: "completed"
category: "Games"
technologies: ["Rust", "crossterm"]
github: "https://github.com/bshome19/invaders"
order: 3
---

## What it does

You move a ship along the bottom of the terminal and shoot at rows of invaders before they reach you. The arrow keys move, space shoots and Escape quits.

## How it works

The game loop reads the keyboard, moves everything and builds the next frame as a grid of characters. It sends the frame through a channel to a second thread, which draws it.

The drawing thread keeps the previous frame and only prints the cells that changed. Redrawing the whole terminal every time would flicker.

## What I learned

Sending a frame through the channel gives it away. The game loop cannot touch it afterwards, so the two threads can never write to the same frame. In Go I would rely on discipline and the race detector for that. Here the compiler checks it.

There is more on this in the [Rust lab](/labs/rust/systems-concurrency/).
