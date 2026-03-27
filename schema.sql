CREATE TABLE IF NOT EXISTS measurements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  machine VARCHAR(20) NOT NULL,
  recorded_at DATETIME NOT NULL,
  setting_a DECIMAL(10, 2) NOT NULL,
  setting_b DECIMAL(10, 2) NOT NULL,
  actual_a DECIMAL(10, 2) NOT NULL,
  actual_b DECIMAL(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_measurements_machine_time (machine, recorded_at),
  INDEX idx_measurements_recorded_at (recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
