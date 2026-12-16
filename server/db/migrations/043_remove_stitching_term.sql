-- SCOPE 13 does no stitching: reword the carried-over term in saved bill settings, only where it was never changed.
UPDATE pos_settings SET value = jsonb_set(value, '{terms}', to_jsonb('Altered garments are non-returnable. Please keep this bill for any exchange.'::text)), updated_at = now()
 WHERE key = 'invoice' AND value->>'terms' = 'Custom-stitched and altered garments are made to order and are non-returnable.';
