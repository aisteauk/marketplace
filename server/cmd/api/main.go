package main

import (
	"context"
	"encoding/json"
	"flag"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func routes(db *pgxpool.Pool) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if db.Ping(ctx) != nil {
			respond(w, 503, map[string]string{"error": "Database unavailable"})
			return
		}
		respond(w, 200, map[string]string{"status": "ok"})
	})
	registerCatalog(mux, db)
	registerAuth(mux, db)
	registerOrders(mux, db)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		respond(w, 404, map[string]string{"error": "Unknown endpoint"})
	})
	return mux
}

// Run explicitly from server/. Normal server startup never modifies data.
func setup(ctx context.Context, db *pgxpool.Pool) error {
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		for _, path := range []string{"../db/migrations/001_catalog.sql", "../db/migrations/002_storefront.sql", "../db/migrations/003_accounts.sql", "../db/migrations/004_orders.sql", "../db/migrations/005_units.sql", "../db/seeds/demo.sql", "../db/seeds/storefront.sql"} {
			sql, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			if _, err = tx.Exec(ctx, string(sql)); err != nil {
				return err
			}
		}
		return nil
	})
}

func main() {
	demo := flag.Bool("setup-demo", false, "initialize the development catalog and exit")
	flag.Parse()
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		log.Fatal("DATABASE_URL is required")
	}
	db, err := pgxpool.New(context.Background(), url)
	if err != nil {
		log.Fatal("Invalid database configuration")
	}
	defer db.Close()
	if *demo {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		if err := setup(ctx, db); err != nil {
			log.Fatal(err)
		}
		log.Print("Demo catalog ready")
		return
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	srv := http.Server{Addr: os.Getenv("HOST") + ":" + port, Handler: routes(db), ReadHeaderTimeout: 5 * time.Second}
	log.Print("API listening on ", srv.Addr)
	log.Fatal(srv.ListenAndServe())
}
