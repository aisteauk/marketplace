# VoltKey

VoltKey is an internship project inspired by the shopping flow of [Eneba](https://www.eneba.com/lt/). Compare digital game offers, choose a seller, simulate payment and retrieve one demo key per purchased unit. The games, artwork, sellers and keys are fictional. No card data or real payment is involved.

[Development plan](docs/development-plan.md) · [AI conversation history](AI_CHAT_HISTORY.md)

[GitHub repository](https://github.com/aisteauk/marketplace) · [Render Blueprint](render.yaml) · [Dockerfile](Dockerfile)

The public demo URL will be assigned when the Blueprint is deployed. Use the URL from the Render dashboard for submission.

## Features and assignment coverage

| Area | Implementation and verification |
| --- | --- |
| Homepage | The Go API reads the scheduled promotion, featured rankings, paid sales and current discounts from PostgreSQL. Tests expire the promotion and check the ranking after purchase. |
| Store and search | Search from any page, filter by price, region, operating system, platform and discounts, sort and paginate. The URL preserves choices. Tests cover partial titles, typos, stale responses, empty results, price boundaries and Back navigation. |
| Product and seller selection | Cards and details show artwork, platform, region, seller and price. Product pages include descriptions and edition. A selected offer travels in the product link. An unavailable offer requires a new selection. |
| Cart and checkout | Add or remove offers, adjust 1–5 units, review the quote and simulate approval or decline. Tests include different sellers for the same title, simultaneous retries, price changes, unavailable offers and transaction rollback. |
| Accounts and delivery | Registration, login, refresh, expiry, logout, protected checkout, private history and receipts with copyable keys. Tests include a second buyer requesting the first buyer's receipt. |
| Presentation | Original SVG covers, bundled Inter and Space Grotesk fonts, responsive grids and keyboard-accessible filters. Chrome checks desktop and mobile widths. |
| Deployment | Go serves the React build, assets, deep links and REST API together. Browser tests use this production handler. Hosting still requires a GitHub repository, a hosted database and a Render service. |

## Run from a fresh clone

Use Node.js 26 with npm, Go 1.27.5 and PostgreSQL with the `pg_trgm` extension available. The examples use PowerShell in the repository root. Downloaded tools, databases, dependency folders and secrets are excluded from Git.

### 1. Install frontend and test dependencies

```powershell
npm.cmd ci
```

### 2. Connect PostgreSQL

**Windows x64 with the local helper.** Install the portable binaries once, then run the helper in each new API terminal. Go can be installed on PATH or extracted to `.dev/go/bin/go.exe`.

```powershell
npm.cmd install --prefix .dev --ignore-scripts @embedded-postgres/windows-x64@19.0.0-beta.20
.\local-db.ps1
```

The helper starts a loopback-only server on port 55432, generates a local password on first use and sets the API environment for this shell. Keep `.dev/` private. It contains the database and password. Its database owner is for local development only.

**Existing PostgreSQL on any platform.** Skip the helper, create a dedicated database and set the variables below in the shell. The role needs permission to create tables, views and `pg_trgm`. On macOS or Linux use `npm` in place of `npm.cmd` and `export NAME=value` for environment variables.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection string. Use the provider's TLS-enabled connection string for hosted data. |
| `HOST` | Use `127.0.0.1` for local development. The Blueprint binds `0.0.0.0` on Render. |
| `PORT` | Defaults to `8080`. Vite proxies `/api` to port 8080. Render supplies its own port. |
| `APP_ORIGIN` | Exact frontend origin, including scheme and port. Defaults to `http://localhost:5173` for Vite. Required with `-web` unless Render supplies `RENDER_EXTERNAL_URL`. |
| `TEST_ADMIN_URL` | Tests only. Use a disposable-capable local PostgreSQL role on `127.0.0.1` with CREATEDB. Never configure this on a public service. |
| `TEST_BROWSER` | Tests only. Set to `1` to include both Chrome scenarios. |

[.env.example](.env.example) contains placeholders. The API reads process variables directly. It does not load dotenv files. Never expose the database URL through Vite.

### 3. Initialize the demo and start both development servers

```powershell
Set-Location server
go run ./cmd/api -setup-demo
go run ./cmd/api
```

Run setup from `server/` after pulling database changes. It serializes concurrent initializations and records applied SQL filenames in `applied_scripts`. New scripts run in one transaction. Repeating setup preserves previous purchases and avoids reinserting sales. Add new scripts to the ordered list in `server/cmd/api/main.go` when changing the schema.

Use a second terminal at the root.

```powershell
npm.cmd run dev
```

Open [VoltKey](http://localhost:5173) and [API health](http://localhost:5173/api/health). Use the exact configured origin for POST requests. To stop foreground servers press Ctrl+C. On the original development machine only, a background API may already occupy port 8080. Before switching to `go run`, stop that project binary from the root.

```powershell
Get-Process -Name api -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$PWD\.dev\api.exe" } | Stop-Process
```

Stop the portable database after stopping the API with `.\.dev\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe stop -D .dev/data -m fast`.

## Store filters and ranking

Use the dropdown next to Store for all games, popular titles or current deals. Popularity ranks paid units, including the sample order. A search defaults to relevance unless you choose another sort. Highest discount compares the cheapest active offer with that seller's previous price as a percentage. Prices use inclusive bounds.

Select multiple values within a category to match any of them. Different categories apply together. For example, [discounted Steam games for Linux or macOS](http://localhost:5173/store?platform=Steam&os=Linux&os=macOS&discounted=true&sort=discount) match either operating system. Remove individual filters or use Clear all to keep the search and sorting. On narrow screens, open Filters to expand the controls.

Migration 006 adds example compatibility data to the fictional listings. Run the existing setup command after upgrading. The API exposes compatibility as `operatingSystems` and the product page displays it alongside the description.

## Reviewer walkthrough

1. Search for `orbt` to find Orbit Breaker. Search for Ember Valley to compare the Steam and Xbox listings. Test an empty query result and clear the filters.
2. Open [Night Circuit](http://localhost:5173/store?q=night). Pick Nova Keys on the card, add it twice, then open the product. Confirm Nova Keys is selected. Choose Pixel Supply and add that offer too.
3. Adjust the two cart lines to four Nova Keys units and one Pixel Supply unit. The original prices total €98.95. Refresh and verify that both sellers remain selected.
4. Sign in at checkout or register using a demo email and a unique password of at least 12 characters. Simulate a decline first. The cart remains intact. Clear the decline option and confirm payment.
5. Check the five keys, then reopen the receipt under Account → Order history. Sign out and try the same receipt URL with another account. The API should return 404.

## Run all automated checks

Install Google Chrome. Start from the root with a local database available. For an existing local cluster, replace the helper line with your own local environment setup. The browser scenarios run against a temporary Go HTTP server and the built frontend. No Vite server or existing demo account is required.

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
.\local-db.ps1
$env:TEST_ADMIN_URL = $env:DATABASE_URL
$env:TEST_BROWSER = '1'
Set-Location server
go mod verify
go vet ./...
go test -count=1 -v ./...
```

Check for skipped tests. Without `TEST_ADMIN_URL` database tests skip. Without `TEST_BROWSER=1` Chrome skips. The tests create and drop their own databases. The copy assertion uses a simulated clipboard. Run `node.exe tests/storefront.mjs` from the root for a separate, read-only smoke check of the running Vite storefront.

## Architecture and technology stack

In development, Vite forwards `/api` to Go. In production, the browser connects to one Render web service. Go serves the compiled UI from `dist/` and queries PostgreSQL over TLS for API requests. Refreshing a product or receipt URL loads the React router. Unknown API paths return JSON errors.

- **React, TypeScript, Vite and React Router** implement the browser UI under `src/`. Cart state contains offer IDs, quantities and a checkout request ID. It survives refresh and sign-in, and clears on logout or successful payment.
- **Go, net/http and pgx** implement REST handlers under `server/cmd/api/`. The browser and API share an origin in production. One service keeps cookie handling and deployment simple.
- **PostgreSQL** stores accounts, sessions, products, offers, promotions, orders and unit-level receipts. A product represents one edition, region and platform. SQL views select the cheapest active offer from active sellers and use that same offer's previous price for discounts. Money uses integer euro cents.
- **Search** ranks exact, prefix, substring and trigram matches. The header cancels stale requests. Go filters and paginates the small result set in memory. Move this into SQL for a much larger catalog.
- **Authentication** uses Argon2id hashes and 24-hour opaque sessions. Only a token hash is stored in PostgreSQL. Cookies are HttpOnly, SameSite=Lax and Secure on HTTPS. POST requests require matching Origin and JSON. Login and registration share an in-memory throttle.
- **Checkout** locks the buyer and selected offers, validates prices, availability and quantities, and commits the order and keys together. Retrying the same request ID returns the same receipt. Each purchased unit stores a unique demo key and a snapshot of the seller and product. History is scoped to the signed-in buyer.

| REST endpoint | Purpose |
| --- | --- |
| GET `/api/health`, `/api/home` | Storefront schema readiness and homepage content |
| GET `/api/products`, `/api/products/{slug}` | Bare search returns an array. With `page` or `pageSize` the response includes items, counts and filter options. Parameters include `q`, `minCents`, `maxCents`, `discounted=true`, repeated `platform`, `region` and `os` values, and `sort` (`popular`, `az`, `za`, `discount`, `asc`, `desc`). Maximum page size is 48. |
| POST `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` and GET `/api/auth/me` | Create, restore or revoke a session |
| POST `/api/cart/quote`, `/api/checkout` | Public price review and authenticated simulated payment |
| GET `/api/orders`, `/api/orders/{id}` | Private order history and key delivery |

## GitHub and public deployment

### Check the production build locally

After initialization and `npm.cmd run build`, run the following from the root in a terminal with `DATABASE_URL` set. Visit `http://127.0.0.1:8081/games/night-circuit` and refresh. The same process serves React and the API.

```powershell
$env:APP_ORIGIN = 'http://127.0.0.1:8081'
$env:PORT = '8081'
Set-Location server
go run ./cmd/api -web ../dist
```

### Push the reviewed branch

The existing remote is `https://github.com/aisteauk/marketplace.git`. Review the transcript for public sharing. Run these commands from the original repository root.

```powershell
git remote -v
git fetch origin
git status --short --branch
git log --oneline origin/main..HEAD
```

With a clean `main` branch and no commits behind `origin/main`, run `git push origin main`. If Git reports divergence, reconcile the changes before pushing. Avoid force-pushing.

### Deploy one web service on Render

1. Create a dedicated empty [Neon PostgreSQL database](https://neon.com/docs/connect/connect-from-any-app). In **Connect**, select the database and owner role, disable pooling and copy the direct connection string with TLS enabled. The role needs permission to create tables, views and the `pg_trgm` extension. Do not copy the development database or upload a local environment file.
2. In [Render](https://render.com/docs/infrastructure-as-code), select **New → Blueprint**. Authorize GitHub access to `aisteauk/marketplace`, select `main`, name the Blueprint `voltkey` and use the root [render.yaml](render.yaml). Review the single free Docker web service. PostgreSQL is external to this Blueprint.
3. Set the prompted `DATABASE_URL` secret to the hosted connection string and deploy. Keep the Docker command override empty. Render provides [PORT and RENDER_EXTERNAL_URL](https://render.com/docs/environment-variables). Leave `APP_ORIGIN` unset for the Render URL. For a custom domain, set it to the exact public HTTPS origin without a path and use that domain for checkout.
4. Check the logs for `Demo catalog ready` and `API listening`. Open the assigned URL with `/api/health` appended. Expect HTTP 200 and `{"status":"ok"}`. A 503 indicates the service could not read the storefront view. For setup failures, check the database name, TLS settings, permissions and extension availability.
5. Refresh `/games/night-circuit` directly, then run the reviewer walkthrough in a private window using the hosted URL. Check the mobile layout and verify access to the repository while signed out. Submit the repository URL and the verified demo URL. [Free services can sleep when idle](https://render.com/docs/free).

### Build and start commands

[Render builds the Dockerfile](https://render.com/docs/docker) with the repository root as the build context. The Node stage runs `npm ci` and `npm run build`. The Go stage runs the following from `/app/server`.

```sh
go mod download && go mod verify
CGO_ENABLED=0 go build -trimpath -o /app/voltkey ./cmd/api
```

The runtime image contains the binary, CA certificates, React build and SQL scripts. It runs as a non-root user from `/app/server` with this command on every start.

```sh
./voltkey -setup-demo && exec ./voltkey -web ../dist
```

Setup runs pending migrations and seeds before the server starts. If setup fails, startup stops. Keep existing scripts immutable and back up the hosted database before applying schema changes.

## Demo data and limits

The sample catalog has 12 listings across eight fictional titles, three platforms, two regions and three sellers. Four variants reuse the original artwork in `public/art/`. One seller price is tied and one low-priced inactive offer is intentionally excluded. The initial best-seller section includes a documented four-unit sample purchase under an inaccessible fixture identity in [sample_order.sql](db/seeds/sample_order.sql). Later purchases contribute to the same ranking.

This demo supports EUR, English, up to 20 distinct cart offers and 1–5 units per offer. The later quantity requirement supersedes the initial one-unit assumption. No real payments, redeemable keys, inventory management, email verification, password recovery or cross-device cart synchronization are included. Docker and the hosted service require separate verification on a machine with Docker or on Render.
