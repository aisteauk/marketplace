INSERT INTO products (slug, title, platform, region) VALUES
    ('frostbound', 'Frostbound', 'PlayStation', 'Global'),
    ('sunken-echoes', 'Sunken Echoes', 'Steam', 'Global'),
    ('dust-run', 'Dust Run', 'Xbox', 'Global'),
    ('skyward-isles', 'Skyward Isles', 'Steam', 'Europe'),
    ('afterlight', 'Afterlight', 'PlayStation', 'Europe')
ON CONFLICT DO NOTHING;

UPDATE products p SET description = d.story, artwork = '/art/' || p.slug || '.svg', featured_rank = d.rank
FROM (VALUES
    ('night-circuit', 'Race through neon streets, master hairpin turns and chase the fastest time before sunrise.', 4),
    ('orbit-breaker', 'Pilot a salvage ship through a shattered moon. Recover lost cargo and outrun the debris field.', 1),
    ('ember-valley', 'Follow a trail of fireflies into a forgotten forest. Restore its ancient shrines and bring the valley back to life.', 2),
    ('frostbound', 'Lead a small expedition beyond the last outpost. Chart a route over icy peaks before the next storm.', 3),
    ('sunken-echoes', 'Dive beneath the waves to map a sunken city. Decode the signals drifting up from its silent towers.', NULL),
    ('dust-run', 'Take a rally car across the salt flats. Choose your route through a canyon as a sandstorm closes in.', NULL),
    ('skyward-isles', 'Sail between floating islands, trade with remote villages and rebuild your airship high above the clouds.', NULL),
    ('afterlight', 'Track a mysterious signal across a sleeping city. Each rooftop puzzle reveals another piece of the transmission.', NULL)
) AS d(slug,story,rank)
WHERE p.slug=d.slug AND p.artwork IS NULL;

INSERT INTO sellers (name) VALUES ('Key Harbor') ON CONFLICT DO NOTHING;

INSERT INTO offers (product_slug, seller_id, price_cents, previous_cents)
SELECT d.slug, s.id, d.price + CASE WHEN s.name='Key Harbor' THEN 0 ELSE 200 END, d.previous
FROM (VALUES
    ('frostbound', 2499, NULL), ('sunken-echoes', 899, 1799),
    ('dust-run', 1099, 1999), ('skyward-isles', 1599, 1999), ('afterlight', 599, 1499)
) AS d(slug,price,previous)
CROSS JOIN sellers s
WHERE s.name IN ('Key Harbor','Nova Keys')
ON CONFLICT DO NOTHING;

INSERT INTO promotions VALUES
    ('launch', 'night-circuit', 'In the spotlight', '2025-01-01', '2030-01-01')
ON CONFLICT DO NOTHING;
