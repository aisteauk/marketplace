package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/mail"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/alexedwards/argon2id"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/time/rate"
)

type user struct {
	ID    int64  `json:"id"`
	Email string `json:"email"`
}
type protectedHandler func(http.ResponseWriter, *http.Request, user)

func fail(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}

func origin() string {
	if value := os.Getenv("APP_ORIGIN"); value != "" {
		return strings.TrimRight(value, "/")
	}
	if value := os.Getenv("RENDER_EXTERNAL_URL"); value != "" {
		return strings.TrimRight(value, "/")
	}
	return "http://localhost:5173"
}

func jsonPost(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Header.Get("Origin") != origin() {
			fail(w, 403, "Invalid request origin")
			return
		}
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" {
			fail(w, 415, "Expected JSON")
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 16384)
		handler(w, r)
	}
}

func decode(r *http.Request, target any) bool {
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	return d.Decode(target) == nil && d.Decode(new(any)) == io.EOF
}

const cookieName = "voltkey_session"

func tokenHash(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}
func cookie(w http.ResponseWriter, token string, seconds int) {
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: token, Path: "/", HttpOnly: true,
		SameSite: http.SameSiteLaxMode, Secure: strings.HasPrefix(origin(), "https://"), MaxAge: seconds})
}

func requireUser(db *pgxpool.Pool, next protectedHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		c, err := r.Cookie(cookieName)
		if err != nil {
			fail(w, 401, "Sign in to continue.")
			return
		}
		var u user
		err = db.QueryRow(r.Context(), `SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id
 WHERE token_hash=$1 AND expires_at>now()`, tokenHash(c.Value)).Scan(&u.ID, &u.Email)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 401, "Sign in to continue.")
			return
		}
		if err != nil {
			fail(w, 503, "Account service unavailable.")
			return
		}
		next(w, r, u)
	}
}

var params = &argon2id.Params{Memory: 32 * 1024, Iterations: 3, Parallelism: 1, SaltLength: 16, KeyLength: 32}

func registerAuth(mux *http.ServeMux, db *pgxpool.Pool) {
	// Bound total hashing work on a single demo instance.
	attempts := rate.NewLimiter(rate.Every(time.Second), 15)
	slots := make(chan struct{}, 3)
	credentials := func(register bool) http.HandlerFunc {
		return jsonPost(func(w http.ResponseWriter, r *http.Request) {
			var in struct {
				Email    string
				Password string
			}
			if !decode(r, &in) {
				fail(w, 400, "Invalid request.")
				return
			}
			email := strings.ToLower(strings.TrimSpace(in.Email))
			address, err := mail.ParseAddress(email)
			if err != nil || address.Address != email || len(email) > 254 || utf8.RuneCountInString(in.Password) < 12 || len(in.Password) > 256 {
				fail(w, 400, "Use a valid email and a password of at least 12 characters (maximum 256 bytes).")
				return
			}
			if !attempts.Allow() {
				fail(w, 429, "Too many attempts. Try again shortly.")
				return
			}
			select {
			case slots <- struct{}{}:
				defer func() { <-slots }()
			default:
				fail(w, 429, "Try again shortly.")
				return
			}

			ctx := r.Context()
			u := user{Email: email}
			var hash string
			if register {
				hash, err = argon2id.CreateHash(in.Password, params)
			} else {
				err = db.QueryRow(ctx, "SELECT id,password_hash FROM users WHERE email=$1", email).Scan(&u.ID, &hash)
				if errors.Is(err, pgx.ErrNoRows) {
					// Keep the expensive work comparable for unknown emails.
					_, _ = argon2id.CreateHash(in.Password, params)
					fail(w, 401, "Incorrect email or password.")
					return
				}
				if err == nil {
					var match bool
					match, err = argon2id.ComparePasswordAndHash(in.Password, hash)
					if err == nil && !match {
						fail(w, 401, "Incorrect email or password.")
						return
					}
				}
			}
			if err != nil {
				fail(w, 503, "Account service unavailable.")
				return
			}
			var raw [32]byte
			rand.Read(raw[:])
			token := base64.RawURLEncoding.EncodeToString(raw[:])
			err = pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
				if register {
					err := tx.QueryRow(ctx, "INSERT INTO users(email,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id", email, hash).Scan(&u.ID)
					if err != nil {
						return err
					}
				}
				var old []byte
				if c, e := r.Cookie(cookieName); e == nil {
					old = tokenHash(c.Value)
				}
				if _, e := tx.Exec(ctx, "DELETE FROM sessions WHERE expires_at<=now() OR token_hash=$1", old); e != nil {
					return e
				}
				_, e := tx.Exec(ctx, "INSERT INTO sessions VALUES($1,$2,now()+interval '24 hours')", tokenHash(token), u.ID)
				return e
			})
			if errors.Is(err, pgx.ErrNoRows) {
				fail(w, 409, "Email already registered.")
				return
			}
			if err != nil {
				fail(w, 503, "Account service unavailable.")
				return
			}
			cookie(w, token, 86400)
			respond(w, 200, u)
		})
	}
	mux.HandleFunc("POST /api/auth/register", credentials(true))
	mux.HandleFunc("POST /api/auth/login", credentials(false))
	mux.HandleFunc("GET /api/auth/me", requireUser(db, func(w http.ResponseWriter, r *http.Request, u user) { respond(w, 200, u) }))
	mux.HandleFunc("POST /api/auth/logout", jsonPost(requireUser(db, func(w http.ResponseWriter, r *http.Request, u user) {
		c, _ := r.Cookie(cookieName)
		if _, err := db.Exec(r.Context(), "DELETE FROM sessions WHERE token_hash=$1", tokenHash(c.Value)); err != nil {
			fail(w, 503, "Could not sign out.")
			return
		}
		cookie(w, "", -1)
		respond(w, 200, struct{}{})
	})))
}
