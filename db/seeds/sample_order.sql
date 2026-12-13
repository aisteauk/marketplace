-- Reserved non-email identity cannot be used by the login form or API.
-- A single illustrative order gives a fresh demo a sales ranking.
WITH buyer AS (
    INSERT INTO users(email,password_hash) VALUES ('#sample-sales', 'disabled')
    ON CONFLICT DO NOTHING RETURNING id
), items AS (
    SELECT p.*, o.id AS offer_id, o.price_cents, o.seller
    FROM products p
    JOIN LATERAL (
        SELECT * FROM available_offers WHERE product_slug=p.slug
        ORDER BY price_cents, seller, id LIMIT 1
    ) o ON true
    WHERE p.active AND p.slug IN ('dust-run','skyward-isles-xbox','ember-valley-steam','frostbound-steam')
), sample AS (
    INSERT INTO orders(user_id,total_cents,request_id,fingerprint)
    SELECT buyer.id,sum(items.price_cents),gen_random_uuid(),decode('00','hex')
    FROM buyer CROSS JOIN items GROUP BY buyer.id
    RETURNING id
)
INSERT INTO order_items(order_id,offer_id,title,edition,platform,region,seller,price_cents,demo_key,artwork)
SELECT sample.id, offer_id, title, edition, platform, region, seller, price_cents,
       'DEMO-' || gen_random_uuid()::text, artwork
FROM sample CROSS JOIN items;
