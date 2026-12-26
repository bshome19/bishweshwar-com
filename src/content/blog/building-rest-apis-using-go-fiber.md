---
title: "Building REST APIs in Go Fiber"
description: "Create, read, update and delete with the Fiber web framework, keeping the data in memory, plus the mistakes I would avoid now."
pubDate: 2023-11-30
updatedDate: 2026-12-26
category: "go"
tags: ["go", "fiber", "rest", "tutorial"]
original:
  name: "Dev Genius"
  url: "https://blog.devgenius.io/building-rest-apis-in-go-fiber-b084bcc747c2"
---

[Fiber](https://gofiber.io) is a web framework for Go. If you have used Express in Node.js, it will look familiar. In this tutorial we build a small API that manages a list of programming languages. The [code is on GitHub](https://github.com/bshome19/programming-language-list-go-fiber).

## Before you choose Fiber

Fiber is built on fasthttp and not on Go's own `net/http`. That makes it quick, and has two consequences:

- Middleware written for `net/http` does not work without an adapter.
- Fiber reuses its request objects. A string from `c.Params` or `c.Body` is only valid until your handler returns. Copy it if you want to keep it.

If either is a problem, look at Chi or the standard library, whose router has understood methods and path parameters since Go 1.22.

## Set up

```bash
go mod init example.com/languages
go get github.com/gofiber/fiber/v2
```

## The data

We keep the list in memory. Several requests can arrive at once, so a mutex protects it. My first version did not have one, and two simultaneous writes could have corrupted the list.

```go
package main

import (
	"slices"
	"sync"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/utils"
)

type Language struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Creator string `json:"creator"`
}

type Store struct {
	mu        sync.RWMutex
	languages []Language
}

// index returns the position of a language, or -1. The caller must hold the lock.
func (s *Store) index(id string) int {
	return slices.IndexFunc(s.languages, func(l Language) bool { return l.ID == id })
}
```

## Read

```go
func (s *Store) list(c *fiber.Ctx) error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return c.JSON(s.languages)
}

func (s *Store) get(c *fiber.Ctx) error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	i := s.index(c.Params("id"))
	if i < 0 {
		return fiber.NewError(fiber.StatusNotFound, "language not found")
	}
	return c.JSON(s.languages[i])
}
```

`fiber.NewError` stops the handler and sends the status code. Without the 404, a client could not tell a missing language from an empty one.

## Create

```go
func (s *Store) create(c *fiber.Ctx) error {
	var language Language
	if err := c.BodyParser(&language); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "body is not valid JSON")
	}
	if language.ID == "" || language.Name == "" {
		return fiber.NewError(fiber.StatusBadRequest, "id and name are required")
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.index(language.ID) >= 0 {
		return fiber.NewError(fiber.StatusConflict, "id already exists")
	}
	s.languages = append(s.languages, language)
	return c.Status(fiber.StatusCreated).JSON(language)
}
```

Return as soon as the body cannot be parsed. If you set the status but forget the `return`, the handler carries on and stores an empty record.

## Update and delete

```go
func (s *Store) update(c *fiber.Ctx) error {
	var language Language
	if err := c.BodyParser(&language); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "body is not valid JSON")
	}
	// The path decides which record changes. The copy outlives this request.
	language.ID = utils.CopyString(c.Params("id"))

	s.mu.Lock()
	defer s.mu.Unlock()
	i := s.index(language.ID)
	if i < 0 {
		return fiber.NewError(fiber.StatusNotFound, "language not found")
	}
	s.languages[i] = language
	return c.JSON(language)
}

func (s *Store) delete(c *fiber.Ctx) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	i := s.index(c.Params("id"))
	if i < 0 {
		return fiber.NewError(fiber.StatusNotFound, "language not found")
	}
	s.languages = slices.Delete(s.languages, i, i+1)
	return c.SendStatus(fiber.StatusNoContent)
}
```

An update answers 200, because nothing new was created. A 204 has no body, so there is nothing to send after a delete.

## Routes

```go
func main() {
	store := &Store{languages: []Language{
		{ID: "1", Name: "C", Creator: "Dennis Ritchie"},
		{ID: "2", Name: "Python", Creator: "Guido van Rossum"},
	}}

	app := fiber.New()
	app.Get("/languages", store.list)
	app.Get("/languages/:id", store.get)
	app.Post("/languages", store.create)
	app.Put("/languages/:id", store.update)
	app.Delete("/languages/:id", store.delete)

	if err := app.Listen(":8080"); err != nil {
		panic(err)
	}
}
```

Try it:

```bash
curl -X POST localhost:8080/languages \
  -H "Content-Type: application/json" \
  -d '{"id":"3","name":"Go","creator":"Griesemer, Pike and Thompson"}'
```

When you restart the server, the new entry is gone. The next post [adds a database](/blog/rest-apis-go-fiber-gorm-database/).
