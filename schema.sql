-- ============================================================================
-- MySQL 8.0 Database Schema - Sistem Prediksi Okupansi Ruangan (PPD · DTEDI)
-- Dapat langsung di-import melalui phpMyAdmin atau MySQL CLI:
--   mysql -u root -p occupancy_db < schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `occupancy_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `occupancy_db`;

-- ----------------------------------------------------------------------------
-- Tabel akun operator / pengguna aplikasi
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ix_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabel daftar ruangan termonitor (Lantai 2 DTEDI SV UGM)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rooms` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `room_id` VARCHAR(50) NOT NULL,
  `connection_status` VARCHAR(20) NOT NULL DEFAULT 'ONLINE',
  `poll_ok` TINYINT(1) NOT NULL DEFAULT 1,
  `last_poll_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ix_rooms_room_id` (`room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabel pembacaan 5 fitur ML & hasil prediksi okupansi biner (0 / 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sensor_readings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `room_id` VARCHAR(50) NOT NULL,
  `temperature` DOUBLE NOT NULL,
  `humidity` DOUBLE NOT NULL,
  `light` DOUBLE NOT NULL,
  `co2` DOUBLE NOT NULL,
  `humidity_ratio` DOUBLE NOT NULL,
  `occupancy` SMALLINT NOT NULL COMMENT '0 = Tidak Ada Orang, 1 = Ada Orang',
  `confidence` DOUBLE NOT NULL,
  `recorded_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_sensor_readings_room_id` (`room_id`),
  KEY `idx_sensor_room_recorded` (`room_id`, `recorded_at`),
  KEY `idx_sensor_recorded` (`recorded_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tabel metadata & metrik evaluasi model Machine Learning aktif
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `model_metadata` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `model_name` VARCHAR(120) NOT NULL,
  `version` VARCHAR(40) NOT NULL,
  `deployed_at` VARCHAR(64) NOT NULL,
  `accuracy` DOUBLE NOT NULL,
  `precision_macro` DOUBLE NOT NULL,
  `recall_macro` DOUBLE NOT NULL,
  `f1_macro` DOUBLE NOT NULL,
  `specificity` DOUBLE NOT NULL,
  `mae` DOUBLE NOT NULL,
  `rmse` DOUBLE NOT NULL,
  `confusion_matrix_json` TEXT NOT NULL,
  `comparison_json` TEXT NOT NULL,
  `feature_correlations_json` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Seed awal 11 ruangan termonitor Lantai 2 DTEDI SV UGM
-- (Akun admin default & metadata model aktif diisi otomatis saat Backend start)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `rooms` (`room_id`, `connection_status`, `poll_ok`)
VALUES
  ('CM201',  'ONLINE', 1),
  ('CU204',  'ONLINE', 1),
  ('CU205',  'ONLINE', 1),
  ('CU206',  'ONLINE', 1),
  ('CU207',  'ONLINE', 1),
  ('CU208',  'ONLINE', 1),
  ('HU202A', 'ONLINE', 1),
  ('HU206',  'ONLINE', 1),
  ('HU207',  'ONLINE', 1),
  ('HU208',  'ONLINE', 1),
  ('HU209',  'ONLINE', 1);
