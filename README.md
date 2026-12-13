# Gaming Marketplace

A digital game marketplace internship project. VoltKey connects React and TypeScript through Vite to a Go REST service and PostgreSQL. The catalog displays the cheapest active offer from active sellers per game. All listings are fictional. See the [development plan](docs/development-plan.md) for later stages.

## Run locally

Use Node.js 26 with npm, Go 1.27.5 and a dedicated PostgreSQL development database with pg_trgm available. Start in the repository root. Commands below use Windows PowerShell.

### Windows x64 setup

On the original workstation the portable tools are already installed. On a fresh clone, install Go on PATH or extract the official Windows x64 Go zip into .dev so that .dev/go/bin/go.exe exists. Install the local PostgreSQL binaries once.

```powershell
npm.cmd install --prefix .dev --ignore-scripts @embedded-postgres/windows-x64@19.0.0-beta.20
```

In the first terminal, run the following. The helper starts PostgreSQL on loopback port 55432 and sets the API environment for this terminal. The demo setup creates missing tables and inserts sample rows in a transaction. Run setup again after upgrading from an earlier schema, including the storefront-only version. You can omit it on subsequent starts.

```powershell
.\local-db.ps1
Set-Location server
go run ./cmd/api -setup-demo
go run ./cmd/api
```

For an existing PostgreSQL server, skip the helper and set DATABASE_URL, HOST, PORT and APP_ORIGIN in your shell using .env.example as a guide. The Go service reads process environment variables directly. Use a dedicated development database. The portable setup stores its generated password and data in the ignored .dev folder. Keep that folder private. It contains the entire local database.

In another terminal at the repository root run the following. Skip npm ci when dependencies are already installed.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173. For local POST requests, use this exact origin or set APP_ORIGIN to your frontend origin without a trailing slash before starting Go. An HTTPS origin enables Secure cookies. Vite forwards /api to http://127.0.0.1:8080. Keep that API port unless you also change vite.config.ts. Stop foreground services with Ctrl+C. To stop the portable database after stopping the API, run this from the root.

```powershell
.\.dev\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe stop -D .dev/data -m fast
```

### Restart the initial background API

The first setup session launched .dev/api.exe in the background. Before switching to go run, stop only that executable from the repository root. Then follow the first terminal steps above and restart go run after backend edits.

```powershell
Get-Process -Name api -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$PWD\.dev\api.exe" } | Stop-Process
```

## Verify

```powershell
npm.cmd run lint
npm.cmd run build
Invoke-RestMethod http://localhost:5173/api/health
Invoke-RestMethod http://localhost:5173/api/products
.\local-db.ps1
Set-Location server
go test ./...
go vet ./...
```

Expect status ok and eight games on a fresh demo database. Go serves GET /api/home, /api/products?q=orbt and /api/products/night-circuit. Visit the homepage, open the spotlight and select the second seller. Search for orbt to find Orbit Breaker, then combine store filters and use Back. A missing game should show a recovery link.

To test database behavior from the server directory after running the local helper, use the commands below. The test creates and drops its own local database, so the role needs CREATEDB. It checks repeat setup, promotion expiry, search, price ordering, unavailable offers and missing games.

```powershell
$env:TEST_ADMIN_URL = $env:DATABASE_URL
go test -count=1 -v ./...
```

For the browser smoke test, start both servers with the sample database, install Chrome and run from the project root.

```powershell
npm.cmd install --prefix .dev playwright-core
node.exe tests/storefront.mjs
```

## Decisions and limits

- Go uses PostgreSQL views to select the lowest active seller price and its matching previous price. Scheduled banners, featured ranks and deals are database-driven. Original SVG covers are in public/art.
- PostgreSQL pg_trgm handles typo search. Suggestions wait 240 ms and cancel stale requests. React Router keeps the query, filters, sort and page in the URL. Filtering and pagination run locally for eight games. Move them to SQL for a larger catalog.
- Products use stable slugs. Each offer has a separate ID. The cart keeps up to 20 distinct offers with 1 to 5 units each in local storage and clears on logout or successful payment.
- The demo initializer runs additive SQL and seeds in a transaction. The local role owns the cluster and is for development only.
- The homepage ranks best sellers by purchased units and hides the section until the first paid demo order.
- Accounts use Argon2id password hashes and 24-hour database sessions. The browser receives an HttpOnly cookie. The API stores only the token hash and checks the origin and JSON media type for POST requests. Login and registration share an in-memory throttle for this demo.
- Checkout locks the selected offers and checks availability and prices. Each successful order stores the seller, offer ID, image, title, edition, platform, region, paid unit price and a unique non-redeemable key per unit. Migration 005 keeps existing purchases as unit one. An order and its items commit together. Retrying the same request ID for the same buyer returns the original receipt.
- This is a local demonstration. Payment and keys are simulated. No real card data is needed. There is no email verification, password recovery, seller dashboard or cross-device cart. The production frontend build is separate from the API. Public deployment and GitHub publishing are pending.

## Try a purchase

1. Search for Night Circuit in the store. Select Nova Keys and add it twice from the card. Open the game, confirm Nova Keys is selected, then add Pixel Supply. In the cart, check both rows, change quantities and refresh. Four Nova Keys units and one Pixel Supply unit total EUR 98.95 with the original demo prices.
2. Follow Sign in to checkout and create an account with a demo email and a unique password of at least 12 characters. Registration returns you to the cart.
3. Select the decline option and simulate payment. The cart should remain available. Clear the option and confirm again.
4. Check the quantity, seller and total on the confirmation page. Use Copy key on each purchased unit. Open Account, then Order history and reopen the receipt. The same keys should be visible. Sign out before testing another account.

The API exposes POST /api/auth/register, /api/auth/login and /api/auth/logout, GET /api/auth/me, POST /api/cart/quote and /api/checkout, and GET /api/orders and /api/orders/{id}. A quote is public. Payment and order access require a valid session.

## Full integration checks

Start Vite, install the browser test dependency described above, then run from the project root. The test process creates temporary local databases and drops them after the run. The browser test redirects only its own API calls to an isolated Go test server. Keep TEST_ADMIN_URL local.

```powershell
.\local-db.ps1
$env:TEST_ADMIN_URL = $env:DATABASE_URL
$env:TEST_BROWSER = '1'
Set-Location server
go test -count=1 -v ./...
go vet ./...
```

These checks cover account registration, duplicate emails, session refresh and expiry, cart persistence, separate sellers, quantity limits, one key per unit, copying via a simulated clipboard, declined and successful payments, concurrent retries, price changes, rollback and receipt ownership. The separate storefront smoke test uses the running API and checks search timing, Back navigation, filters and mobile layout.
