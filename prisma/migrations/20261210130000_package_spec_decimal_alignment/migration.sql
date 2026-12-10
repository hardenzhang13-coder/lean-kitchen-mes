-- Align every gram-based packaging spec column to DECIMAL(10,2).
-- Same defect class as standard_seasonings.package_spec (20261210120000):
-- the spec was stored as INT, so fractional gram specs (e.g. 1.5g) could not be saved.
-- Existing integer values are preserved losslessly.
ALTER TABLE `net_ingredients`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NULL;

ALTER TABLE `sauce_ingredients`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NULL;

ALTER TABLE `cutting_orders`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NULL;

ALTER TABLE `prepped_stock_batches`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NULL;

ALTER TABLE `outbound_order_items`
    MODIFY COLUMN `package_spec` DECIMAL(10,2) NULL;
