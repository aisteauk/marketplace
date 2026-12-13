-- Reuse each title's description and artwork for its other platform.
INSERT INTO products(slug, title, edition, platform, region, description, artwork)
SELECT p.slug || '-' || lower(v.platform), p.title, p.edition, v.platform, v.region, p.description, p.artwork
FROM (VALUES ('ember-valley','Steam','Global'), ('dust-run','PlayStation','Europe'),
             ('skyward-isles','Xbox','Global'), ('frostbound','Steam','Global'))
     AS v(slug,platform,region)
JOIN products p ON p.slug=v.slug
ON CONFLICT DO NOTHING;

INSERT INTO offers(product_slug,seller_id,price_cents,active)
SELECT v.slug, s.id, CASE s.name WHEN 'Key Harbor' THEN v.price
   WHEN 'Nova Keys' THEN v.other ELSE 100 END, s.name <> 'Pixel Supply'
FROM (VALUES ('ember-valley-steam', 899, 899), ('dust-run-playstation', 1399, 1499),
             ('skyward-isles-xbox', 1799, 1899), ('frostbound-steam', 2099, 2199))
     AS v(slug,price,other)
JOIN sellers s ON s.name IN ('Key Harbor','Nova Keys')
   OR (v.slug = 'ember-valley-steam' AND s.name = 'Pixel Supply')
ON CONFLICT DO NOTHING;
