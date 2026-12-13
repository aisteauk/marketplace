package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type line struct {
	ID       int64    `json:"id"`
	Title    string   `json:"title"`
	Edition  string   `json:"edition"`
	Platform string   `json:"platform"`
	Region   string   `json:"region"`
	Seller   string   `json:"seller"`
	Price    int64    `json:"priceCents"`
	Artwork  string   `json:"artwork"`
	Quantity int      `json:"quantity"`
	Keys     []string `json:"keys,omitempty"`
}
type order struct {
	ID    int64     `json:"id"`
	Total int64     `json:"totalCents"`
	Paid  time.Time `json:"paidAt"`
}
type cart struct {
	IDs        []int64 `json:"ids"`
	Quantities []int   `json:"quantities"`
}
type checkout struct {
	cart
	Prices    []int64 `json:"prices"`
	RequestID string  `json:"requestId"`
	Decline   bool    `json:"decline"`
}

func (c cart) valid() bool {
	if len(c.IDs) < 1 || len(c.IDs) > 20 || len(c.IDs) != len(c.Quantities) {
		return false
	}
	seen := map[int64]bool{}
	for i, id := range c.IDs {
		if id < 1 || seen[id] || c.Quantities[i] < 1 || c.Quantities[i] > 5 {
			return false
		}
		seen[id] = true
	}
	return true
}

// Match quantities by offer ID even if the query returns rows in a different order.
func (c cart) total(items []line) int64 {
	quantities := make(map[int64]int, len(c.IDs))
	for i, id := range c.IDs {
		quantities[id] = c.Quantities[i]
	}
	var sum int64
	for i := range items {
		items[i].Quantity = quantities[items[i].ID]
		sum += int64(items[i].Quantity) * items[i].Price
	}
	return sum
}

const lineQuery = `SELECT o.id,p.title,p.edition,p.platform,p.region,s.name,o.price_cents,coalesce(p.artwork,''),0,NULL::text[]
 FROM offers o JOIN products p ON p.slug=o.product_slug
 JOIN sellers s ON s.id=o.seller_id
 WHERE o.id=ANY($1) AND p.active AND o.active AND s.active
 ORDER BY o.id`

func quote(db *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var c cart
		if !decode(r, &c) || !c.valid() {
			fail(w, 400, "Choose 1 to 20 different offers.")
			return
		}
		rows, err := db.Query(r.Context(), lineQuery, c.IDs)
		if err != nil {
			fail(w, 503, "Unable to load prices.")
			return
		}
		items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[line])
		if err != nil {
			fail(w, 503, "Unable to load prices.")
			return
		}
		total := c.total(items)
		respond(w, 200, map[string]any{"items": items, "totalCents": total})
	}
}

var changed = errors.New("Offers changed. Review your cart again.")
var conflict = errors.New("This request was already used for a different order.")
var declined = errors.New("Demo payment declined. No keys were issued.")

func purchase(ctx context.Context, db *pgxpool.Pool, u user, in checkout) (int64, error) {
	payload, _ := json.Marshal(in)
	fingerprint := sha256.Sum256(payload)
	var id int64
	err := pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		// Serialize retries by this buyer before checking the request ID.
		if _, err := tx.Exec(ctx, "SELECT id FROM users WHERE id=$1 FOR UPDATE", u.ID); err != nil {
			return err
		}
		var saved []byte
		err := tx.QueryRow(ctx, "SELECT id,fingerprint FROM orders WHERE user_id=$1 AND request_id=$2", u.ID, in.RequestID).Scan(&id, &saved)
		if err == nil {
			if !bytes.Equal(saved, fingerprint[:]) {
				return conflict
			}
			return nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		rows, err := tx.Query(ctx, lineQuery+" FOR SHARE OF o,p,s", in.IDs)
		if err != nil {
			return err
		}
		items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[line])
		if err != nil {
			return err
		}
		if len(items) != len(in.IDs) {
			return changed
		}
		reviewed := map[int64]int64{}
		for i, key := range in.IDs {
			reviewed[key] = in.Prices[i]
		}
		total := in.total(items)
		for _, item := range items {
			if item.Price != reviewed[item.ID] {
				return changed
			}

		}
		if in.Decline {
			return declined
		}
		err = tx.QueryRow(ctx, `INSERT INTO orders(user_id,total_cents,request_id,fingerprint)
 VALUES($1,$2,$3,$4) RETURNING id`, u.ID, total, in.RequestID, fingerprint[:]).Scan(&id)
		if err != nil {
			return err
		}
		for _, item := range items {
			for unit := 1; unit <= item.Quantity; unit++ {
				var code [12]byte
				rand.Read(code[:])
				key := "DEMO-" + strings.ToUpper(hex.EncodeToString(code[:]))
				_, err = tx.Exec(ctx, `INSERT INTO order_items(order_id,offer_id,title,edition,platform,region,seller,price_cents,demo_key,unit_number,artwork)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, id, item.ID, item.Title, item.Edition, item.Platform, item.Region, item.Seller, item.Price, key, unit, item.Artwork)
				if err != nil {
					return err
				}
			}
		}
		return nil
	})
	return id, err
}

func registerOrders(mux *http.ServeMux, db *pgxpool.Pool) {
	mux.HandleFunc("POST /api/cart/quote", jsonPost(quote(db)))
	mux.HandleFunc("POST /api/checkout", jsonPost(requireUser(db, func(w http.ResponseWriter, r *http.Request, u user) {
		var in checkout
		var requestID pgtype.UUID
		if !decode(r, &in) || !in.valid() || len(in.Prices) != len(in.IDs) || requestID.Scan(in.RequestID) != nil {
			fail(w, 400, "Invalid checkout request.")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
		defer cancel()
		id, err := purchase(ctx, db, u, in)
		switch err {
		case nil:
			respond(w, 200, map[string]int64{"id": id})
		case changed, conflict:
			fail(w, 409, err.Error())
		case declined:
			fail(w, 402, err.Error())
		default:
			fail(w, 503, "Could not confirm payment. Retry this request.")
		}
	})))
	mux.HandleFunc("GET /api/orders", requireUser(db, func(w http.ResponseWriter, r *http.Request, u user) {
		rows, err := db.Query(r.Context(), "SELECT id,total_cents,paid_at FROM orders WHERE user_id=$1 ORDER BY paid_at DESC,id DESC", u.ID)
		if err != nil {
			fail(w, 503, "Orders unavailable.")
			return
		}
		orders, err := pgx.CollectRows(rows, pgx.RowToStructByPos[order])
		if err != nil {
			fail(w, 503, "Orders unavailable.")
			return
		}
		respond(w, 200, orders)
	}))
	mux.HandleFunc("GET /api/orders/{id}", requireUser(db, func(w http.ResponseWriter, r *http.Request, u user) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil {
			fail(w, 404, "Order not found.")
			return
		}
		var o order
		err = db.QueryRow(r.Context(), "SELECT id,total_cents,paid_at FROM orders WHERE id=$1 AND user_id=$2", id, u.ID).Scan(&o.ID, &o.Total, &o.Paid)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 404, "Order not found.")
			return
		}
		if err != nil {
			fail(w, 503, "Orders unavailable.")
			return
		}
		rows, err := db.Query(r.Context(), `SELECT offer_id,title,edition,platform,region,seller,price_cents,artwork,count(*),array_agg(demo_key ORDER BY unit_number)
 FROM order_items WHERE order_id=$1 GROUP BY offer_id,title,edition,platform,region,seller,price_cents,artwork ORDER BY offer_id`, id)
		if err != nil {
			fail(w, 503, "Order unavailable.")
			return
		}
		items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[line])
		if err != nil {
			fail(w, 503, "Order unavailable.")
			return
		}
		respond(w, 200, map[string]any{"order": o, "items": items})
	}))
}
