CREATE TABLE IF NOT EXISTS orders (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id),
    paid_at timestamptz NOT NULL DEFAULT now(),
    total_cents bigint NOT NULL CHECK (total_cents > 0),
    request_id uuid NOT NULL,
    fingerprint bytea NOT NULL,
    UNIQUE (user_id, request_id)
);
CREATE INDEX IF NOT EXISTS order_history ON orders(user_id, paid_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
    order_id bigint NOT NULL REFERENCES orders(id),
    offer_id bigint NOT NULL REFERENCES offers(id),
    title text NOT NULL,
    edition text NOT NULL,
    platform text NOT NULL,
    region text NOT NULL,
    seller text NOT NULL,
    price_cents integer NOT NULL CHECK (price_cents > 0),
    demo_key text NOT NULL UNIQUE,
    PRIMARY KEY (order_id,offer_id)
);
