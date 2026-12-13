CREATE TABLE IF NOT EXISTS products (
    slug text PRIMARY KEY,
    title text NOT NULL,
    edition text NOT NULL DEFAULT 'Standard',
    platform text NOT NULL,
    region text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    UNIQUE (title, edition, platform, region)
);

CREATE TABLE IF NOT EXISTS sellers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE,
    active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS offers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_slug text NOT NULL REFERENCES products(slug),
    seller_id bigint NOT NULL REFERENCES sellers(id),
    price_cents integer NOT NULL CHECK (price_cents > 0),
    active boolean NOT NULL DEFAULT true,
    UNIQUE (product_slug, seller_id)
);
