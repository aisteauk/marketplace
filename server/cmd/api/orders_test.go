package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCheckout(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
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
	sql := func(q string) {
		if _, err := db.Exec(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	call("checkout", "{}", 401)
	call("orders", "", 401)
	call("cart/quote", `{"ids":[1,1],"quantities":[1,1]}`, 400)
	session = call("auth/register", `{"email":"test@example.com","password":"testing-only-123"}`, 200).Result().Cookies()[0]
	var id int64
	if err := db.QueryRow(ctx, "SELECT id FROM offers WHERE product_slug='orbit-breaker' AND price_cents=1499").Scan(&id); err != nil {
		t.Fatal(err)
	}
	quote := call("cart/quote", fmt.Sprintf(`{"ids":[%d],"quantities":[5]}`, id), 200)
	if !strings.Contains(quote.Body.String(), `"totalCents":7495`) {
		t.Fatal("quote mismatch")
	}
	payload := fmt.Sprintf(`{"ids":[%d],"quantities":[5],"prices":[1499],"requestId":"b50bea9d-cd35-4f91-bb26-2e86960be396","decline":false}`, id)
	for _, bad := range []string{"0", "-1", "6", "1.5", "null"} {
		call("checkout", strings.Replace(payload, "[5]", "["+bad+"]", 1), 400)
		call("cart/quote", fmt.Sprintf(`{"ids":[%d],"quantities":[%s]}`, id, bad), 400)
	}
	sql("UPDATE offers SET active=false")
	call("checkout", payload, 409)
	sql("UPDATE offers SET active=true")
	call("checkout", strings.Replace(payload, "1499", "1", 1), 409)
	call("checkout", strings.Replace(payload, "false", "true", 1), 402)
	sql("ALTER TABLE order_items ADD CONSTRAINT force_failure CHECK (unit_number < 3)")
	call("checkout", payload, 503)
	sql("ALTER TABLE order_items DROP CONSTRAINT force_failure")
	if strings.TrimSpace(call("orders", "", 200).Body.String()) != "[]" {
		t.Fatal("failed payment persisted")
	}
	// Two overlapping requests must result in the same single receipt.
	responses := make(chan *httptest.ResponseRecorder, 2)
	for i := 0; i < 2; i++ {
		go func() {
			r := httptest.NewRequest("POST", "/api/checkout", strings.NewReader(payload))
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("Origin", origin())
			r.AddCookie(session)
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			responses <- w
		}()
	}
	first, second := <-responses, <-responses
	if first.Code != 200 || second.Code != 200 || first.Body.String() != second.Body.String() {
		t.Fatal("concurrent retry mismatch")
	}
	var result struct{ ID int }
	if err := json.Unmarshal(first.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	path := fmt.Sprintf("orders/%d", result.ID)
	receipt := call(path, "", 200).Body.String()
	if strings.Count(receipt, "DEMO-") != 5 || !strings.Contains(receipt, `"quantity":5`) || !strings.Contains(receipt, `"totalCents":7495`) {
		t.Fatal("incorrect quantity or keys")
	}
	call("checkout", strings.Replace(payload, "[5]", "[3]", 1), 409)
	if !strings.Contains(receipt, "DEMO-") || !strings.Contains(receipt, "Nova Keys") {
		t.Fatal("wrong receipt")
	}
	sql("UPDATE offers SET price_cents=500")
	if first.Body.String() != call("checkout", payload, 200).Body.String() {
		t.Fatal("retry changed order")
	}
	call("checkout", strings.Replace(payload, "1499", "500", 1), 409)
	if receipt != call(path, "", 200).Body.String() {
		t.Fatal("receipt changed")
	}
	session = call("auth/register", `{"email":"other@example.com","password":"testing-only-123"}`, 200).Result().Cookies()[0]
	call(path, "", 404)
	if strings.TrimSpace(call("orders", "", 200).Body.String()) != "[]" {
		t.Fatal("leaked orders")
	}
}
