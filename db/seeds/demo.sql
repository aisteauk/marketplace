INSERT INTO products (slug, title, platform, region) VALUES
    ('orbit-breaker', 'Orbit Breaker', 'Steam', 'Global'),
    ('ember-valley', 'Ember Valley', 'Xbox', 'Europe'),
    ('night-circuit', 'Night Circuit', 'Steam', 'Europe')
ON CONFLICT DO NOTHING;

INSERT INTO sellers (name) VALUES ('Pixel Supply'), ('Nova Keys')
ON CONFLICT DO NOTHING;

INSERT INTO offers (product_slug, seller_id, price_cents)
SELECT prices.slug, sellers.id, prices.cents
FROM (VALUES
    ('orbit-breaker', 'Pixel Supply', 1299),
    ('orbit-breaker', 'Nova Keys', 1499),
    ('ember-valley', 'Pixel Supply', 999),
    ('ember-valley', 'Nova Keys', 799),
    ('night-circuit', 'Pixel Supply', 1899),
    ('night-circuit', 'Nova Keys', 1999)
) AS prices(slug, seller, cents)
JOIN sellers ON sellers.name = prices.seller
ON CONFLICT DO NOTHING;
