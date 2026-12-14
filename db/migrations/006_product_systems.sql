ALTER TABLE products ADD COLUMN operating_systems text[] NOT NULL DEFAULT '{}';

-- Compatibility data for the fictional demo editions.
UPDATE products SET operating_systems = CASE
    WHEN platform = 'Xbox' THEN ARRAY['Xbox OS']
    WHEN platform = 'PlayStation' THEN ARRAY['PlayStation OS']
    WHEN slug IN ('ember-valley-steam', 'skyward-isles') THEN ARRAY['Windows','macOS']
    WHEN slug IN ('orbit-breaker','sunken-echoes') THEN ARRAY['Windows','Linux']
    WHEN platform = 'Steam' THEN ARRAY['Windows']
    ELSE ARRAY[]::text[]
END;

-- Each paid order_items row is one unit. Include unsold listings.
CREATE VIEW storefront AS
SELECT c.*, p.operating_systems, coalesce(s.units,0) AS units_sold
FROM catalog c
JOIN products p ON p.slug=c.slug
LEFT JOIN (
    SELECT o.product_slug, count(*) AS units
    FROM order_items i JOIN offers o ON o.id=i.offer_id
    GROUP BY o.product_slug
) s ON s.product_slug=c.slug;
