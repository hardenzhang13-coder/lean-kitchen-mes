-- Allow fractional gram packaging specs for seasoning products (e.g. 1.5g sachets).
-- INT -> DECIMAL(10,2): existing integer values are preserved losslessly.
ALTER TABLE `standard_seasonings`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NOT NULL;
