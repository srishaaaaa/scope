-- Die-cut gap between rows on a label roll, added to the printed page height.
ALTER TABLE barcode_custom_sizes ADD COLUMN IF NOT EXISTS vertical_gap_mm NUMERIC(6,2) NOT NULL DEFAULT 0;
