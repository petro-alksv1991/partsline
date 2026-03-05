-- Basic currencies default to EUR
ALTER TABLE products ALTER COLUMN currency SET DEFAULT 'EUR';
ALTER TABLE orders ALTER COLUMN currency SET DEFAULT 'EUR';