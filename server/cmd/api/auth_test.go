package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAccounts(t *testing.T) {
	db := testDB(t)
	handler := routes(db)
	var session *http.Cookie
	call := func(path, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		method := "POST"
		if body == "" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", origin())
		if session != nil {
			r.AddCookie(session)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body)
		}
		return w
	}
	const valid = `{"email":"Test@example.com","password":"testing-only-123"}`
	call("auth/me", "", 401)
	call("auth/register", "{}", 400)
	registered := call("auth/register", valid, 200)
	session = registered.Result().Cookies()[0]
	if !session.HttpOnly || session.SameSite != http.SameSiteLaxMode || session.MaxAge != 86400 {
		t.Fatal("session cookie")
	}
	if !strings.Contains(call("auth/me", "", 200).Body.String(), "test@example.com") {
		t.Fatal("email normalization")
	}
	call("auth/register", strings.ToLower(valid), 409)
	call("auth/logout", "{}", 200)
	call("auth/me", "", 401)
	call("auth/login", strings.Replace(valid, "123", "456", 1), 401)
	session = call("auth/login", valid, 200).Result().Cookies()[0]
	call("auth/me", "", 200)
	if _, err := db.Exec(context.Background(), "UPDATE sessions SET expires_at=now()"); err != nil {
		t.Fatal(err)
	}
	call("auth/me", "", 401)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("POST", "/api/auth/login", nil))
	if w.Code != 403 {
		t.Fatal("missing Origin accepted")
	}
}
