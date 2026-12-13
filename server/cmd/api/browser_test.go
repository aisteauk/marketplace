package main

import (
	"net/http/httptest"
	"os"
	"os/exec"
	"testing"
)

// Use the production handler and a disposable database for every browser run.
func TestBrowser(t *testing.T) {
	if os.Getenv("TEST_BROWSER") != "1" {
		t.Skip("build React and set TEST_BROWSER=1")
	}
	db := testDB(t)
	srv := httptest.NewServer(application(db, "../dist"))
	defer srv.Close()
	t.Setenv("APP_ORIGIN", srv.URL)
	for _, script := range []string{"storefront", "account"} {
		t.Run(script, func(t *testing.T) {
			cmd := exec.Command("node", "tests/"+script+".mjs")
			cmd.Dir = ".."
			cmd.Env = append(os.Environ(), "TEST_APP="+srv.URL)
			if output, err := cmd.CombinedOutput(); err != nil {
				t.Fatalf("%v: %s", err, output)
			}
		})
	}
}
