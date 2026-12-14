package main

import (
	"context"
	"net/http/httptest"
	"testing"
)

func TestWebOrigin(t *testing.T) {
	t.Setenv("RENDER", "")
	t.Setenv("RENDER_EXTERNAL_URL", "")
	t.Setenv("APP_ORIGIN", "")
	if validWebOrigin() {
		t.Fatal("missing production origin accepted")
	}
	t.Setenv("APP_ORIGIN", "http://127.0.0.1:8081")
	if !validWebOrigin() {
		t.Fatal("local preview rejected")
	}
	t.Setenv("RENDER_EXTERNAL_URL", "https://example.onrender.com/")
	for _, bad := range []string{"http://localhost:5173", "https://example.org/store", "https://example.org?x", "https://user@example.org", "example.org"} {
		t.Setenv("APP_ORIGIN", bad)
		if validWebOrigin() {
			t.Errorf("accepted %q", bad)
		}
	}
	t.Setenv("APP_ORIGIN", "")
	if !validWebOrigin() || origin() != "https://example.onrender.com" {
		t.Fatal("Render origin unavailable")
	}
	t.Setenv("APP_ORIGIN", "https://shop.example.org")
	if !validWebOrigin() || origin() != "https://shop.example.org" {
		t.Fatal("custom domain unavailable")
	}
}

func TestSchemaReadiness(t *testing.T) {
	db := testDB(t)
	handler := routes(db)
	check := func(want int) {
		t.Helper()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("GET", "/api/health", nil))
		if w.Code != want {
			t.Fatalf("health returned %d, want %d", w.Code, want)
		}
	}
	check(200)
	if _, err := db.Exec(context.Background(), "ALTER VIEW storefront RENAME TO missing_storefront"); err != nil {
		t.Fatal(err)
	}
	check(503)
}
