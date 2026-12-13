package main

import (
	"net/http/httptest"
	"testing"
)

func TestHostedCookie(t *testing.T) {
	t.Setenv("APP_ORIGIN", "")
	t.Setenv("RENDER_EXTERNAL_URL", "https://voltkey.example.org/")
	w := httptest.NewRecorder()
	cookie(w, "test", 86400)
	if !w.Result().Cookies()[0].Secure || origin() != "https://voltkey.example.org" {
		t.Fatal("hosted cookie or origin")
	}
}

func TestCartLimits(t *testing.T) {
	for _, c := range []cart{
		{}, {IDs: []int64{0}, Quantities: []int{1}},
		{IDs: []int64{1, 1}, Quantities: []int{1, 1}},
		{IDs: []int64{1}, Quantities: []int{0}},
		{IDs: []int64{1}, Quantities: []int{6}},
		{IDs: []int64{1, 2}, Quantities: []int{1}},
	} {
		if c.valid() {
			t.Fatal("invalid cart accepted")
		}
	}
	valid := cart{IDs: []int64{2, 1}, Quantities: []int{5, 1}}
	rows := []line{{ID: 1, Price: 100}, {ID: 2, Price: 250}}
	if !valid.valid() || valid.total(rows) != 1350 || rows[0].Quantity != 1 || rows[1].Quantity != 5 {
		t.Fatal("quantity must follow the offer ID")
	}
}
