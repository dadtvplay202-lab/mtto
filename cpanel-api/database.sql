-- Base de Datos MySQL para Agromar Mtto Pro (Planta Huacho)
-- Importar este archivo desde phpMyAdmin en cPanel

CREATE TABLE IF NOT EXISTS app_state (
  id INT PRIMARY KEY,
  payload_json LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS official_forms (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(20) NOT NULL,
  correlative VARCHAR(60) NOT NULL,
  form_date DATE NOT NULL,
  line_name VARCHAR(100) DEFAULT '',
  equipment_name VARCHAR(150) DEFAULT '',
  title VARCHAR(255) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'BORRADOR',
  created_by_name VARCHAR(120) DEFAULT '',
  payload_json LONGTEXT,
  signatures_json LONGTEXT,
  updated_at DATETIME NOT NULL,
  INDEX idx_code_date (code, form_date),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
