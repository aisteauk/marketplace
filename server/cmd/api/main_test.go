package main

import (
	"context"
	"net/http/httptest"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestUnavailableDatabase(t *testing.T) {
	db, err := pgxpool.New(context.Background(), "postgres://localhost/demo")
	if err != nil {
		t.Fatal(err)
	}
	db.Close()
	for path, status := range map[string]int{"/api/health": 503, "/api/products": 503, "/api/missing": 404} {
		w := httptest.NewRecorder()
		routes(db).ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != status || w.Header().Get("Content-Type") != "application/json" {
			t.Errorf("%s returned %d %s", path, w.Code, w.Body)
		}
	}
}
