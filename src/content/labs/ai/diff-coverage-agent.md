---
title: "Generating tests for the lines nobody tested"
description: "How to give a language model a small, checkable job: write unit tests for the untested lines of one change."
category: "ai"
technologies: ["Language models", "Go coverage profiles", "CI"]
order: 5
---

At F5 I built a merge request workflow that finds changed lines without test coverage and generates unit tests for them. That code belongs to F5. This page explains the general approach, with none of their details.

## Why look at the change only

A repository with 85% coverage can accept a change that has no tests at all, and the total hardly moves. The useful question is smaller: of the lines this change touches, which ones does no test run?

It also makes a better task for a model. "Improve our tests" has no end. "Write a test that reaches lines 40 to 46 of this function" is either done or not.

## The steps

```
  changed lines          coverage report
  (git diff)             (go test -coverprofile)
        │                       │
        └───────────┬───────────┘
                    ▼
        changed lines without coverage
                    │
                    ▼
     model writes a test, given the function,
     its types and an existing test as an example
                    │
                    ▼
   does it compile, pass, and reach the lines? ── no ──▶ try again
                    │ yes                               (a few times)
                    ▼
            suggest it to the author
```

Only one of these steps uses a model. The others are ordinary programs that give the same answer every time.

## Finding the lines

Go writes coverage as blocks of lines with a count:

```
example.com/shop/cart.go:40.2,46.3 3 0
```

This block runs from line 40 to 46 and holds 3 statements, which ran 0 times. Compare that with the line numbers in the diff, and you have the list. Pass `-coverpkg=./...`, or lines that are tested from another package will look untested.

## Check, do not trust

A generated test can look convincing and be useless. Before a person sees one, it should pass these checks:

- It compiles, and `go vet` has no complaints.
- It passes several times in a row with the race detector on.
- It reaches the lines it was written for. Run coverage again to find out.
- It fails when the code is wrong. Change a condition in the function and see whether the test notices.

The last check matters most. A model asked for coverage will happily call a function and assert nothing.

## Limits to set

- **A few attempts, then stop.** If it has not worked after three tries, a person should look. The code may be hard to test for a good reason.
- **Tests only.** The workflow may not change the code under test. Otherwise it can make a test pass by changing what the program does.
- **No access to secrets.** The generated code runs in CI, and the code it is based on may come from anyone. Run it without credentials or network access.
- **The author decides.** The tests are a suggestion on the merge request. If existing behaviour is wrong, a generated test will faithfully lock in the bug.
