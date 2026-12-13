package main

import (
	"net/http/httptest"
	"os"
	"os/exec"
	"testing"
)

// Vite serves React. Playwright forwards only this browser's API calls to the test server.
func TestBrowser(t *testing.T) {
	if os.Getenv("TEST_BROWSER") != "1" {
		t.Skip("start Vite and set TEST_BROWSER=1")
	}
	db := testDB(t)
	srv := httptest.NewServer(routes(db))
	defer srv.Close()
	cmd := exec.Command("node", "tests/account.mjs")
	cmd.Dir = ".."
	cmd.Env = append(os.Environ(), "TEST_API="+srv.URL)
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, output)
	}
}
