# Digital gaming marketplace | Seven-day development plan

This proposal covers the first task in the internship brief. All features and tests below are planned.

## 1. What a reviewer should be able to do

Find a title with a slightly misspelled search, narrow the results to the right platform and region, compare sellers and buy from the second-cheapest seller. Sign in at checkout without losing the selection. After simulated payment, reopen the order and see the same seller, amount and demo key. A second account should have no access to the first buyer’s purchases.

This walkthrough tests the distinctions that matter most. A product describes what the buyer can activate. An offer says who sells it and at what price. An order records what the buyer purchased, even if a seller changes the listing later.

### Scope for one developer

- Start with 12–16 listings across three platforms, two regions and three seeded sellers. Include the same title on different platforms, at least two sellers per listing, a price tie and an inactive offer. Use original or licensed artwork and record sources.
- Assume English copy, EUR, one key per selected offer per order and demo keys generated on demand. Buyers may select different sellers for the same product. The cart stays in the current browser and survives sign-in. Clear it on successful purchase or explicit logout.
- Seed promotions and featured rankings. Derive deals from active discounts and best sellers from paid order lines. To populate sales on day one, seed documented sample purchases under a demo account.
- Defer seller dashboards, real payments, finite key inventory, reviews, wishlists, email workflows, localization and cross-device cart sync. If time runs short, reduce the number of listings and decorative effects first.

## 2. Stack and trade-offs

| Decision | Why it fits this week | Cost or alternative |
| --- | --- | --- |
| Keep React, TypeScript, Vite and Oxlint. Add React Router and use CSS variables, native fetch and a small cart context. | Preserves the starter and supports shareable searches and product links. | We handle request cancellation, loading and errors. Consider a query library if caching becomes difficult. |
| Go with net/http, pgx and versioned SQL migrations | A small REST API can be traced from HTTP request to database query. Explicit SQL makes price selection and checkout transactions easy to explain. | Go needs setup and explicit validation. PHP with Laravel is a sound choice if the developer already knows it well and values built-in conventions. |
| REST with JSON | The storefront has a few predictable operations. One homepage response can carry several sections. | GraphQL allows more flexible queries but adds schema and resolver work. |
| PostgreSQL on Neon | Relational constraints fit offers and orders. PostgreSQL also handles title similarity. | A hosted database introduces network latency. SQLite is simpler locally, but a database file on a free Render web service would be lost on restart. |
| One GitHub repository and one Render web service | Go serves both the built React files and the API under one origin. A single deployment simplifies cookie handling. | UI and API deploy together. A sleeping service can delay the first page load. |

[Render’s free service documentation](https://render.com/docs/free) describes the temporary filesystem and spin-down after 15 idle minutes. [Neon’s free plan](https://neon.com/pricing) has usage limits. Use separate development and demo databases, deploy early and check the cold start before submitting. A [multi-stage Docker build on Render](https://render.com/docs/docker) can pin Node and Go versions and package the built UI with the server. Local Docker is optional.

## 3. Application structure

Keep the existing frontend at the repository root. Add a Go module under `server/` and SQL under `db/`.

| Area | Responsibility |
| --- | --- |
| `src/pages`, `src/components`, `src/features` | Pages, shared navigation and product cards, search, cart and session state. Keep catalog filters in the URL so Back restores them. |
| `src/api` | Typed requests, consistent errors and cancellation of obsolete search requests. |
| `server/cmd/api` | Read environment variables, connect to PostgreSQL, register routes and serve the frontend. |
| `server/internal` | HTTP input validation and authentication, business rules for pricing and checkout, parameterized SQL queries. Group related code by feature. |
| `db/migrations`, `db/seeds` | Repeatable schema changes and demo data. Never reset a deployed database during startup. |

In development, Vite proxies `/api` to Go. In production, static files and client routes use the same host as `/api`. Refreshing a product URL must load React. An unknown API route must return a JSON 404.

Set `DATABASE_URL`, `APP_ORIGIN` and `PORT` through the environment. Keep real credentials out of Git, browser bundles and the transcript. Commit an example configuration with placeholders.

### Visual direction

The [Lithuanian Eneba storefront](https://www.eneba.com/lt/) puts search, category shortcuts and promotions within easy reach. Keep that discovery pattern. Give this project a graphite background, cyan action buttons, warm discount labels and readable white text. Use a single campaign banner, a responsive grid of covers and consistent platform, region and “From” price placement. Show the seller and full amount next to each purchase button. On mobile, give search its own row and put filters in a keyboard-accessible drawer. Test visible focus, contrast and wrapping with long titles and seller names.

## 4. Database design

Use primary keys on all tables and foreign keys for the relationships below. Store EUR amounts as integer cents and timestamps with time zones.

| Table | Important fields and rules |
| --- | --- |
| `users` | ID, unique normalized email, password hash, creation time. |
| `sessions` | Unique hash of a random token, user ID, expiry. Delete on logout. |
| `products` | ID, unique slug, title, edition, platform, region, description, cover URL, optional featured rank, active flag. Unique title, edition, platform and region combination. |
| `sellers` | ID, unique display name, active flag. Sellers are seeded records without login access. |
| `offers` | ID, product ID, seller ID, positive price in cents, optional higher previous price, active flag. Unique product and seller pair. |
| `promotions` | ID, heading, image URL, alternative text, button label, target product ID, start and end times, display priority. End must follow start. |
| `orders` | ID, user ID, paid time, total in cents, checkout request ID and request fingerprint. Unique user and request ID pair. Only successful demo orders are persisted. |
| `order_items` | ID, order ID, offer ID, purchased title, edition, platform, region, seller name, unit price in cents and globally unique demo key. Unique order and offer pair. |

A product represents a specific edition, platform and region. One product has many offers. A seller can list many products. One order belongs to one user and contains one or more items. Copy purchase details into each item so later edits cannot rewrite receipts. Deactivate referenced listings to preserve history.

Start with indexes for active offers by product and price, order history by user and date, and order items by order and offer. Add a title trigram index when query measurements justify it. Short fixed platform and region codes can use database constraints. Splitting titles from editions would reduce repetition at larger catalog sizes.

## 5. REST contract

| Method and path | Access | Purpose |
| --- | --- | --- |
| GET `/api/health` | Public | Verify API and database readiness without disclosing configuration. |
| GET `/api/home` | Public | Active banners, featured listings, current deals and best sellers, all from database queries. |
| GET `/api/products` | Public | Title query, platform, region, minimum and maximum cents, sort and pagination. Return cards, counts and filter options. |
| GET `/api/products/{slug}` | Public | Product details and available offers ordered by price and seller. |
| POST `/api/auth/register`, POST `/api/auth/login` | Public | Validate credentials and create a fresh session on success. |
| GET `/api/auth/me`, POST `/api/auth/logout` | Signed in | Restore the current user or invalidate the session. |
| POST `/api/cart/quote` | Public | Resolve offer IDs to current prices, availability and a server-calculated total. No purchase occurs. |
| POST `/api/checkout` | Signed in | Validate the reviewed offer prices, simulate payment and create the paid order once. |
| GET `/api/orders`, GET `/api/orders/{id}` | Signed in | List the buyer’s receipts and show one owned receipt with its keys. |

Use the same catalog search for header suggestions and the full store. Delay suggestions briefly while typing, cancel stale requests and let Enter open all results. Rank exact matches ahead of prefixes, substrings and fuzzy matches. Use literal matching for very short queries. Test a typo such as “Portla” for “Portal” against sample data and tune the similarity threshold. [PostgreSQL pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html) provides word similarity and [Neon supports the extension](https://neon.com/docs/extensions/pg-extensions).

Use the cheapest active offer from active sellers for each product’s displayed price, price filters and price sorting. Compare that same offer with its own previous price for discount labels. Allow only known sort fields, cap page sizes and use a stable ID tie-breaker. Give an empty result its own message and a clear-filters button. Report network failures separately with a retry action.

## 6. Checkout and account safeguards

1. Store only selected offer IDs in the browser cart. At review, fetch a fresh quote and show each seller. Explain that payment is simulated. Never collect card details.
2. On confirmation, require a valid session and a unique request ID for this attempt. Reuse that ID on retries. A repeated request with the same contents returns the existing receipt. Reject reuse with different contents.
3. In a PostgreSQL transaction, recheck and lock selected listings in a consistent order, reject duplicates or inactive offers, and compute the total from database prices. Any price change requires a new review. Never substitute a different seller.
4. A simulated decline leaves the cart intact and produces no paid order or key. On success, insert the order and its items and generate one unique, clearly non-redeemable DEMO key per item. Commit together before revealing any key. A database failure must undo the entire purchase.
5. Enforce the unique request constraint even if two requests arrive simultaneously. Return keys only on the owning buyer’s receipt. Filter every order lookup by session user ID and order ID. Never log keys, passwords or tokens.

Use [Argon2id for passwords](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), opaque [server-side sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and an HttpOnly, SameSite=Lax cookie with Secure on HTTPS. Validate the [origin of state-changing requests](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), require JSON, rate-limit login attempts and return generic login errors. Validate on the server even when forms have client checks.

## 7. Seven working days

| Day | Deliverable | How to verify before moving on |
| --- |---|---|
| 1 | Go setup, development database, migration and seed process, GitHub setup and first hosted slice with a React list backed by Go. | Build and lint the starter, fetch a seeded listing locally and on the demo host, change its price in development and see the updated value. Check the unavailable database response. |
| 2 | Shared layout, homepage sections and product details with comparison of sellers. | Change a promotion window in the database, verify it disappears, compare two offers, test no offers and an unknown slug. |
| 3 | Store, URL filters, sorting, pagination and global search. | Try exact, partial, mistyped and missing names. Combine filters, check price boundaries, Back navigation and slow responses. |
| 4 | Registration, login, logout, session restoration and protected endpoints. | Check duplicate email, wrong password, refresh, expiry and logout. Verify an anonymous checkout request is rejected by the server. |
| 5 | Cart, quote, order review, simulated payment and receipt. | Buy the second-cheapest offer. Check removal, refresh, login return, stale prices, decline, duplicate submission and transaction rollback. |
| 6 | Order history, integration tests, mobile layouts and accessibility. Freeze features. | Run the walkthrough with two accounts, test direct access to someone else’s receipt, revisit a key, change a seller price and verify the old receipt remains unchanged. |
| 7 | Buffer for fixes, public deployment check and submission. | Follow the README in a clean checkout, run lint, production build, Go tests and a browser purchase test. Open the public link in a private window. Verify GitHub access, transcript completeness and absence of secrets. |

Use small commits after verified steps. Each stage should record its purpose, key trade-off, exact run instructions, test outcomes and remaining issues. Keep one automated browser test for the full purchasing journey, backed by focused Go tests using a separate test database for price calculation, authentication, retries and rollback. Never run destructive test fixtures on the public demo.

The submission README should cover the project and demo links, tools, installation, environment variables, migrations and seed data, architecture, implemented features, tests, limitations and the reasons behind the main decisions. Maintain the unedited user and assistant conversation separately and check it against the original chat before submission.
