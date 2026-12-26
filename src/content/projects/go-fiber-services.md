---
title: "REST APIs with Go Fiber and GORM"
description: "Two small services that go with my tutorials: one keeps its data in memory, the other in SQLite."
status: "completed"
category: "Web services"
technologies: ["Go", "Fiber", "GORM", "SQLite"]
github: "https://github.com/bshome19/programming-languages-with-db"
order: 4
---

## What they are

Both services manage a list of programming languages: you can list, add, change and delete entries. The [first one](https://github.com/bshome19/programming-language-list-go-fiber) keeps the list in memory. The [second one](https://github.com/bshome19/programming-languages-with-db) stores it in SQLite through GORM, with handlers and database code in separate packages.

They are teaching examples, not production services. I wrote them for two tutorials:

- [Building REST APIs in Go Fiber](/blog/building-rest-apis-using-go-fiber/)
- [Adding a database with GORM](/blog/rest-apis-go-fiber-gorm-database/)

The versions here also point out what I would do differently today.
