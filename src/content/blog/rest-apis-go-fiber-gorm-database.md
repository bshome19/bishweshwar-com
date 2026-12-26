---
title: "Adding a database to a Go Fiber API with GORM"
description: "Store the data from the last tutorial in SQLite, keep database code out of the handlers, and answer 404 when a record is missing."
pubDate: 2023-12-10
updatedDate: 2026-12-26
category: "go"
tags: ["go", "fiber", "gorm", "sqlite", "tutorial"]
original:
  name: "Dev Genius"
  url: "https://blog.devgenius.io/working-with-database-rest-apis-in-go-fiber-using-gorm-1406e6773e15"
---

In the [last tutorial](/blog/building-rest-apis-using-go-fiber/) we built an API for a list of programming languages and lost the data on every restart. Now we store it in SQLite with [GORM](https://gorm.io), a library that maps Go structs to tables. The [code of the original version](https://github.com/bshome19/programming-languages-with-db) is on GitHub.

```bash
go get gorm.io/gorm gorm.io/driver/sqlite
```

The SQLite driver uses cgo, so you need a C compiler.

## Connect

```go
type Language struct {
	ID      string `json:"id" gorm:"primaryKey"`
	Name    string `json:"name" gorm:"not null"`
	Creator string `json:"creator"`
}

func open(path string) (*gorm.DB, error) {
	db, err := gorm.Open(sqlite.Open(path), &gorm.Config{TranslateError: true})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	if err := db.AutoMigrate(&Language{}); err != nil {
		return nil, fmt.Errorf("migrate: %w", err)
	}
	return db, nil
}
```

`AutoMigrate` creates the table and adds missing columns. It never removes a column, so for a real service you will want versioned migrations.

`TranslateError` turns the driver's own errors into GORM's. We need that to recognise a duplicate id.

## Keep database code in one place

A repository holds the database connection and offers the operations we need. The handlers never see GORM.

```go
type Repository struct{ db *gorm.DB }

func (r *Repository) List(ctx context.Context) ([]Language, error) {
	languages := []Language{}
	err := r.db.WithContext(ctx).Order("name").Limit(100).Find(&languages).Error
	return languages, err
}

func (r *Repository) Get(ctx context.Context, id string) (Language, error) {
	var language Language
	err := r.db.WithContext(ctx).First(&language, "id = ?", id).Error
	return language, err
}

func (r *Repository) Create(ctx context.Context, language *Language) error {
	return r.db.WithContext(ctx).Create(language).Error
}

func (r *Repository) Delete(ctx context.Context, id string) error {
	result := r.db.WithContext(ctx).Delete(&Language{}, "id = ?", id)
	if result.Error == nil && result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return result.Error
}
```

My first version used package-level singletons for the database and the repository. Passing the connection in is just as short, and lets a test use a database of its own.

## First or Find

This one caught me. `First` returns `gorm.ErrRecordNotFound` when nothing matches. `Find` returns no error and leaves the struct empty. My original `GET /languages/:id` used `Find`, so asking for a missing language gave a 200 with empty fields.

`Delete` has the same trap: deleting nothing is not an error. That is why the code above looks at `RowsAffected`.

## The handlers

```go
type Handler struct{ repo *Repository }

func (h *Handler) get(c *fiber.Ctx) error {
	language, err := h.repo.Get(c.UserContext(), c.Params("id"))
	if err != nil {
		return respond(err)
	}
	return c.JSON(language)
}

func (h *Handler) create(c *fiber.Ctx) error {
	var language Language
	if err := c.BodyParser(&language); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "body is not valid JSON")
	}
	if language.ID == "" || language.Name == "" {
		return fiber.NewError(fiber.StatusBadRequest, "id and name are required")
	}
	if err := h.repo.Create(c.UserContext(), &language); err != nil {
		return respond(err)
	}
	return c.Status(fiber.StatusCreated).JSON(language)
}

// respond turns database errors into HTTP errors in one place.
func respond(err error) error {
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		return fiber.NewError(fiber.StatusNotFound, "language not found")
	case errors.Is(err, gorm.ErrDuplicatedKey):
		return fiber.NewError(fiber.StatusConflict, "id already exists")
	default:
		log.Printf("database error: %v", err)
		return fiber.ErrInternalServerError
	}
}
```

Log the details of a database error, but do not send them to the client. They can reveal table names and queries.

## Before production

- **Give queries a deadline.** `c.UserContext()` is an empty context by default. Set one with a timeout in a middleware, or a slow query can hold a connection for a long time.
- **Limit the connection pool.** `database/sql` opens as many connections as it is asked for. Call `SetMaxOpenConns` with a number your database can handle.
- **Move to PostgreSQL or MySQL** when several servers need the same data. With GORM that is mostly a change of driver.
