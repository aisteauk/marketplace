package main

import (
	"context"
	"encoding/json"
	"flag"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func routes(db *pgxpool.Pool) http.Handler { return application(db, "") }

func application(db *pgxpool.Pool, dist string) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 4*time.Second)
		defer cancel()
		// A reachable database can still be missing the latest migration.
		if _, err := db.Exec(ctx, "SELECT operating_systems, units_sold FROM storefront LIMIT 0"); err != nil {
			respond(w, 503, map[string]string{"error": "Database unavailable"})
			return
		}
		respond(w, 200, map[string]string{"status": "ok"})
	})
	registerCatalog(mux, db)
	registerAuth(mux, db)
	registerOrders(mux, db)
	unknown := func(w http.ResponseWriter, r *http.Request) {
		respond(w, 404, map[string]string{"error": "Unknown endpoint"})
	}
	mux.HandleFunc("/api", unknown)
	mux.HandleFunc("/api/", unknown)
	if dist != "" {
		files := http.FileServer(http.Dir(dist))
		mux.Handle("GET /assets/", files)
		mux.Handle("GET /art/", files)
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "GET" && r.Method != "HEAD" {
				http.NotFound(w, r)
				return
			}
			// Client routes must work when a receipt or product URL is opened directly.
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, filepath.Join(dist, "index.html"))
		})
	}
	return mux
}

// Run explicitly from server/. Normal server startup never modifies data.
func setup(ctx context.Context, db *pgxpool.Pool) error {
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		// Serialize simultaneous starts. Only new scripts run on redeploy.
		if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(43583701)"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, "CREATE TABLE IF NOT EXISTS applied_scripts(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"); err != nil {
			return err
		}
		for _, path := range []string{
			"../db/migrations/001_catalog.sql", "../db/migrations/002_storefront.sql",
			"../db/migrations/003_accounts.sql", "../db/migrations/004_orders.sql",
			"../db/migrations/005_units.sql", "../db/seeds/demo.sql",
			"../db/seeds/storefront.sql", "../db/seeds/variants.sql", "../db/seeds/sample_order.sql",
			"../db/migrations/006_product_systems.sql",
		} {
			tag, err := tx.Exec(ctx, "INSERT INTO applied_scripts(name) VALUES($1) ON CONFLICT DO NOTHING", path)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				continue
			}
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

func validWebOrigin() bool {
	hosted := os.Getenv("RENDER_EXTERNAL_URL") != "" || os.Getenv("RENDER") == "true"
	if os.Getenv("APP_ORIGIN") == "" && os.Getenv("RENDER_EXTERNAL_URL") == "" {
		return false
	}
	u, err := url.Parse(origin())
	if err != nil || u.Hostname() == "" || u.User != nil || origin() != u.Scheme+"://"+u.Host {
		return false
	}
	return u.Scheme == "https" || (!hosted && u.Scheme == "http")
}

func main() {
	demo := flag.Bool("setup-demo", false, "initialize the development catalog and exit")
	web := flag.String("web", "", "built React directory, relative to working directory")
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
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		if err := setup(ctx, db); err != nil {
			log.Fatal("Database setup failed. Check DATABASE_URL, database permissions and pg_trgm availability.")
		}
		log.Print("Demo catalog ready")
		return
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if *web != "" {
		if _, err := os.Stat(filepath.Join(*web, "index.html")); err != nil {
			log.Fatal("Missing React build. Run npm run build first.")
		}
		if !validWebOrigin() {
			log.Fatal("Set a valid frontend origin without a path. Render requires HTTPS.")
		}
	}
	srv := http.Server{Addr: os.Getenv("HOST") + ":" + port, Handler: application(db, *web), ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second, ReadHeaderTimeout: 5 * time.Second}
	log.Print("API listening on ", srv.Addr)
	log.Fatal(srv.ListenAndServe())
}
