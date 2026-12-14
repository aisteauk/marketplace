package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Only run against a local cluster with permission to create a disposable database.
func testDB(t *testing.T) *pgxpool.Pool {
	url := os.Getenv("TEST_ADMIN_URL")
	if url == "" {
		t.Skip("set TEST_ADMIN_URL for PostgreSQL integration tests")
	}
	t.Chdir("../..")
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(admin.Close)
	cfg := admin.Config()
	if cfg.ConnConfig.Host != "127.0.0.1" {
		t.Fatal("requires local PostgreSQL")
	}
	name := fmt.Sprintf("store_test_%d", time.Now().UnixNano())
	if _, err = admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(ctx, "DROP DATABASE "+name); err != nil {
			t.Error(err)
		}
	})
	cfg.ConnConfig.Database = name
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	for i := 0; i < 2; i++ {
		if err := setup(ctx, db); err != nil {
			t.Fatal(err)
		}
	}

	return db
}
func TestStorefront(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	handler := routes(db)
	get := func(path string, status int, out any) {
		t.Helper()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != status {
			t.Fatalf("%s returned %d %s", path, w.Code, w.Body)
		}
		if out != nil {
			if err := json.Unmarshal(w.Body.Bytes(), out); err != nil {
				t.Fatal(err)
			}
		}
	}
	exec := func(sql string) {
		t.Helper()
		if _, err := db.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	exec("UPDATE promotions SET starts_at=now()-interval '1 day',ends_at=now()+interval '1 day'")
	var page struct {
		Banner                *struct{ Product product }
		Featured, Deals, Best []product
	}
	get("/api/home", 200, &page)
	if page.Banner == nil || page.Banner.Product.Slug != "night-circuit" || len(page.Featured) != 4 || len(page.Deals) != 4 || len(page.Best) != 4 {
		t.Fatal("unexpected homepage")
	}
	exec("UPDATE promotions SET ends_at=now()")
	get("/api/home", 200, &page)
	if page.Banner != nil {
		t.Fatal("expired promotion visible")
	}

	var results []product
	get("/api/products", 200, &results)
	if len(results) != 12 {
		t.Fatalf("expected 12 listings, received %d", len(results))
	}
	var filtered struct {
		Items []product
		Count int
	}
	get("/api/products?platform=Steam&region=Global&minCents=899&maxCents=899&page=1&sort=asc", 200, &filtered)
	if filtered.Count != 2 || len(filtered.Items) != 2 || filtered.Items[1].Slug != "sunken-echoes" || filtered.Items[0].Slug != "ember-valley-steam" || len(filtered.Items[0].Offers) != 2 {
		t.Fatal("price boundary, inactive offer or variant mismatch")
	}
	get("/api/products?region=Europe&region=Global&platform=Steam&platform=Xbox&os=Linux&os=macOS&discounted=true&sort=discount", 200, &results)
	if len(results) != 2 || results[0].Slug != "sunken-echoes" || results[1].Slug != "skyward-isles" {
		t.Fatalf("combined filters: %v", results)
	}
	get("/api/products?q=ember&os=macOS&platform=Steam", 200, &results)
	if len(results) != 1 || results[0].Slug != "ember-valley-steam" {
		t.Fatal("search with OS filter")
	}
	for key, first := range map[string]string{"popular": "dust-run", "az": "afterlight", "za": "sunken-echoes", "discount": "afterlight", "asc": "afterlight", "desc": "frostbound"} {
		get("/api/products?sort="+key, 200, &results)
		if len(results) != 12 || results[0].Slug != first {
			t.Errorf("unexpected first product for %s", key)
		}
	}
	get("/api/products?discounted=invalid", 400, nil)
	get("/api/products?sort=other", 400, nil)
	get("/api/products?minCents=300&maxCents=200", 400, nil)
	get("/api/products?pageSize=500", 400, nil)
	for _, query := range []string{"orbit+breaker", "orb", "orbt"} {
		get("/api/products?q="+query, 200, &results)
		if len(results) == 0 || results[0].Slug != "orbit-breaker" {
			t.Errorf("search failed for %s", query)
		}
	}
	get("/api/products?q=zzzzz", 200, &results)
	if results == nil || len(results) != 0 {
		t.Fatal("expected empty array")
	}
	var detail struct{ Offers []offer }
	get("/api/products/ember-valley", 200, &detail)
	if len(detail.Offers) != 2 || detail.Offers[0].PriceCents != 799 {
		t.Fatal("unexpected offers")
	}
	exec("UPDATE offers SET active=false WHERE product_slug='ember-valley'")
	get("/api/products/ember-valley", 200, &detail)
	if detail.Offers == nil || len(detail.Offers) != 0 {
		t.Fatal("expected empty offers")
	}
	get("/api/products/unknown", 404, nil)
}
