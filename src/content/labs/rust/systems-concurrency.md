---
title: "What a terminal game taught me about ownership"
description: "Two threads, one frame at a time, and a compiler that will not let them share it by accident."
category: "rust"
technologies: ["Rust", "std::sync::mpsc", "crossterm"]
github: "https://github.com/bshome19/invaders"
order: 4
---

I learned my first Rust by writing [an arcade game for the terminal](/projects/invaders/). It is small, but it needs two threads, and that turned out to be the most useful part.

## Two threads

The main thread reads the keyboard, moves the invaders and builds a frame. Drawing to a terminal can be slow, so a second thread does it. They talk through a channel:

```rust
let (render_tx, render_rx) = mpsc::channel();
let render_handle = thread::spawn(move || {
    let mut last_frame = frame::new_frame();
    let mut stdout = io::stdout();
    render::render(&mut stdout, &last_frame, &last_frame, true);
    while let Ok(current_frame) = render_rx.recv() {
        render::render(&mut stdout, &last_frame, &current_frame, false);
        last_frame = current_frame;
    }
});
```

## Sending means giving away

After `render_tx.send(current_frame)`, the game loop no longer owns the frame. If I use it again, the program does not compile:

```
error[E0382]: borrow of moved value: `current_frame`
```

Go has channels too, and I use them every day. But in Go, sending a slice or a pointer leaves me with a copy of the reference. Nothing stops both goroutines from writing to the same memory, unless a test happens to trigger the race detector.

The rule behind this: a value can have many readers or one writer, but not both at the same time. A data race needs both.

## Shutting down

The loop ends when `recv` returns an error, and that happens when the sending side is gone. So the main thread has to drop it before it waits:

```rust
drop(render_tx);
render_handle.join().unwrap();
```

Without the `drop`, the main thread waits for the drawing thread, which waits for a frame that never comes. Rust prevents data races. It does not prevent deadlocks.

## Drawing less

The drawing thread compares each frame with the last and prints only the cells that changed. Redrawing everything each time would make the screen flicker.

## What I would change

- `mpsc::channel` has no size limit. If drawing falls behind, frames pile up. `sync_channel(1)` would keep that in check.
- The loop sleeps for one millisecond and runs as fast as it can. A fixed frame rate would use much less of the processor.
- If the game panics, the terminal stays in raw mode. A type that restores it when dropped would fix that.
