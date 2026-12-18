-- migrate-soslive_prod-20261218.sql
-- Safe to run more than once.

-- Material receipt lines: flag receipts that are stock transfers (SosMaterialReceiptDet.stockTransfer)
ALTER TABLE sos_material_receipt_det_t
  ADD COLUMN IF NOT EXISTS stock_transfer TINYINT(1) NOT NULL DEFAULT 0;

-- Finished goods produced (SosProductionOutput). Already in soslive_prod as of the 17 Dec dump;
-- kept here so the script also works on a database that does not have it yet. Same as dev.
CREATE TABLE IF NOT EXISTS `sos_fg_produced_t` (
  `fg_produced_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `production_plan_id` bigint(20) NOT NULL,
  `fg_lot_no` varchar(150) DEFAULT NULL,
  `production_lot_no` varchar(100) DEFAULT NULL,
  `production_date` datetime NOT NULL,
  `produced_qty` decimal(15,3) NOT NULL,
  `remarks` varchar(500) DEFAULT NULL,
  `created_by` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(100) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`fg_produced_id`),
  UNIQUE KEY `uk_fg_lot_no` (`fg_lot_no`),
  KEY `idx_fg_produced_plan` (`production_plan_id`),
  KEY `idx_fg_production_lot_no` (`production_lot_no`),
  KEY `idx_fg_production_date` (`production_date`),
  CONSTRAINT `fk_fg_produced_plan` FOREIGN KEY (`production_plan_id`) REFERENCES `sos_production_plan_t` (`production_plan_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
