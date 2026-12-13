package main

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type product struct {
	Slug        string  `json:"slug"`
	Title       string  `json:"title"`
	Platform    string  `json:"platform"`
	Region      string  `json:"region"`
	Edition     string  `json:"edition"`
	Artwork     string  `json:"artwork"`
	Description string  `json:"description"`
	PriceCents  int     `json:"priceCents"`
	Previous    *int    `json:"previousCents"`
	Offers      []offer `json:"offers,omitempty"`
}
type offer struct {
	ID         int64  `json:"id"`
	Seller     string `json:"seller"`
	PriceCents int    `json:"priceCents"`
	Previous   *int   `json:"previousCents"`
}

const columns = "slug,title,platform,region,edition,coalesce(artwork,''),coalesce(description,''),price_cents,previous_cents," +
	`(SELECT jsonb_agg(jsonb_build_object('id',a.id,'seller',a.seller,'priceCents',a.price_cents,
 'previousCents',a.previous_cents) ORDER BY a.price_cents,a.seller,a.id)
 FROM available_offers a WHERE a.product_slug=catalog.slug)`

func products(ctx context.Context, db *pgxpool.Pool, clause string, args ...any) ([]product, error) {
	rows, err := db.Query(ctx, "SELECT "+columns+" FROM catalog "+clause, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[product])
}

func home(ctx context.Context, db *pgxpool.Pool) (any, error) {
	featured, err := products(ctx, db, "WHERE featured_rank IS NOT NULL ORDER BY featured_rank,slug LIMIT 4")
	if err != nil {
		return nil, err
	}
	deals, err := products(ctx, db, "WHERE previous_cents > price_cents ORDER BY price_cents::numeric/previous_cents,slug LIMIT 4")
	if err != nil {
		return nil, err
	}
	rows, err := db.Query(ctx, `SELECT p.label, c.slug FROM promotions p JOIN catalog c ON c.slug=p.product_slug
 WHERE now()>=starts_at AND now()<ends_at ORDER BY starts_at DESC,p.id LIMIT 1`)
	if err != nil {
		return nil, err
	}
	promos, err := pgx.CollectRows(rows, pgx.RowToMap)
	if err != nil {
		return nil, err
	}
	var banner any
	if len(promos) > 0 {
		items, err := products(ctx, db, "WHERE slug=$1", promos[0]["slug"])
		if err != nil {
			return nil, err
		}
		if len(items) > 0 {
			banner = map[string]any{"label": promos[0]["label"], "product": items[0]}
		}
	}
	best, err := products(ctx, db, `JOIN (
 SELECT o.product_slug, count(*) AS sold FROM order_items i JOIN offers o ON o.id=i.offer_id
 GROUP BY o.product_slug
) sales ON sales.product_slug=catalog.slug ORDER BY sold DESC,slug LIMIT 4`)
	if err != nil {
		return nil, err
	}
	return map[string]any{"best": best, "banner": banner, "featured": featured, "deals": deals}, nil
}

func detail(ctx context.Context, db *pgxpool.Pool, slug string) (any, error) {
	rows, err := db.Query(ctx, `SELECT slug,title,platform,region,edition,coalesce(artwork,''),coalesce(description,''),0,NULL::integer,NULL::jsonb
 FROM products WHERE active AND slug=$1`, slug)
	if err != nil {
		return nil, err
	}
	item, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[product])
	if err != nil {
		return nil, err
	}
	rows, err = db.Query(ctx, "SELECT id,seller,price_cents,previous_cents FROM available_offers WHERE product_slug=$1 ORDER BY price_cents,seller,id", slug)
	if err != nil {
		return nil, err
	}
	offers, err := pgx.CollectRows(rows, pgx.RowToStructByPos[offer])
	if err != nil {
		return nil, err
	}
	if len(offers) > 0 {
		item.PriceCents = offers[0].PriceCents
	}
	return map[string]any{"product": item, "offers": offers}, nil
}

func registerCatalog(mux *http.ServeMux, db *pgxpool.Pool) {
	mux.HandleFunc("GET /api/home", catalogHandler(func(ctx context.Context, r *http.Request) (any, error) {
		return home(ctx, db)
	}))
	mux.HandleFunc("GET /api/products/{slug}", catalogHandler(func(ctx context.Context, r *http.Request) (any, error) {
		return detail(ctx, db, r.PathValue("slug"))
	}))
	mux.HandleFunc("GET /api/products", catalogHandler(func(ctx context.Context, r *http.Request) (any, error) {
		q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
		if q == "" {
			return products(ctx, db, "ORDER BY title,slug")
		}
		return products(ctx, db, `WHERE strpos(lower(title),$1)>0 OR
 (length($1)>=3 AND word_similarity($1,lower(title))>=0.35)
 ORDER BY CASE WHEN lower(title)=$1 THEN 0 WHEN strpos(lower(title),$1)=1 THEN 1
 WHEN strpos(lower(title),$1)>0 THEN 2 ELSE 3 END,
 word_similarity($1,lower(title)) DESC,title,slug`, q)
	}))
}

func catalogHandler(load func(context.Context, *http.Request) (any, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if len(r.URL.Query().Get("q")) > 320 {
			respond(w, 400, map[string]string{"error": "Query too long"})
			return
		}
		result, err := load(ctx, r)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			respond(w, 404, map[string]string{"error": "Game not found"})
		case err != nil:
			respond(w, 503, map[string]string{"error": "Catalog unavailable"})
		default:
			respond(w, 200, result)
		}
	}
}
