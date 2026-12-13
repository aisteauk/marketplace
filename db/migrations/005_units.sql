-- Existing purchases represent unit one. Keep each original key and its unique constraint.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_attribute WHERE attrelid = 'order_items'::regclass
        AND attname = 'unit_number' AND NOT attisdropped
    ) THEN
        ALTER TABLE order_items
            ADD COLUMN unit_number smallint NOT NULL DEFAULT 1 CHECK (unit_number BETWEEN 1 AND 5),
            ADD COLUMN artwork text NOT NULL DEFAULT '',
            DROP CONSTRAINT order_items_pkey,
            ADD PRIMARY KEY (order_id, offer_id, unit_number);
        UPDATE order_items i SET artwork = coalesce(p.artwork, '')
        FROM offers o JOIN products p ON p.slug = o.product_slug
        WHERE i.offer_id = o.id;
    END IF;
END $$;
