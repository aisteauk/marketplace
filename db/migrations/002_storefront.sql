CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS description text,
    ADD COLUMN IF NOT EXISTS artwork text,
    ADD COLUMN IF NOT EXISTS featured_rank integer;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS previous_cents integer CHECK (previous_cents > 0);

CREATE TABLE IF NOT EXISTS promotions (
    id text PRIMARY KEY,
    product_slug text NOT NULL REFERENCES products(slug),
    label text NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at)
);

CREATE OR REPLACE VIEW available_offers AS
SELECT o.id, o.product_slug, s.name AS seller, o.price_cents, o.previous_cents
FROM offers o JOIN sellers s ON s.id = o.seller_id
WHERE s.active AND o.active;

-- Keep the discount and current price tied to the same seller.
CREATE OR REPLACE VIEW catalog AS
SELECT p.slug, p.title, p.platform, p.region, p.edition, p.artwork, p.description,
       p.featured_rank, best.price_cents, best.previous_cents
FROM products p
JOIN LATERAL (
    SELECT price_cents, previous_cents FROM available_offers
    WHERE product_slug = p.slug
    ORDER BY price_cents, seller, id LIMIT 1
) best ON true
WHERE p.active;
