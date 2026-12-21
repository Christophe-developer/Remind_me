DROP DATABASE IF EXISTS remind_me;
CREATE DATABASE remind_me CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE remind_me;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  google_id VARCHAR(255) NULL UNIQUE,
  avatar_url TEXT NULL,
  is_verified BOOLEAN DEFAULT FALSE,
  verification_token VARCHAR(255) NULL,
  verification_expires DATETIME NULL,
  login_count INT DEFAULT 0,
  last_login_at DATETIME NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  phone VARCHAR(30) NULL,
  phone_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO users (name, email, password_hash, is_verified, role)
VALUES ('Admin', 'remindme907@gmail.com', '$2b$10$npxdmHCB9pO2r.Kj8bmSBu/GIH0wWzMDKC0j/49iZmdlLMfkVKQCO', TRUE, 'admin');

CREATE TABLE sms_waitlist (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sms_waitlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE feature_flags (
  flag_key VARCHAR(100) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  description VARCHAR(255) NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO feature_flags (flag_key, enabled, description) VALUES
  ('sms_sending_enabled', FALSE, 'Allow SMS notifications to be sent'),
  ('sms_receiving_enabled', TRUE, 'Store inbound SMS webhook messages'),
  ('sms_waitlist_enabled', TRUE, 'Show SMS waitlist option');

CREATE TABLE sms_settings (
  id TINYINT PRIMARY KEY,
  provider VARCHAR(50) NOT NULL DEFAULT 'africastalking',
  sender_id VARCHAR(30) NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO sms_settings (id, provider, sender_id) VALUES (1, 'africastalking', NULL);

CREATE TABLE sms_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  direction ENUM('inbound','outbound') NOT NULL,
  phone_number VARCHAR(30) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('queued','sent','failed','received','delivered') NOT NULL DEFAULT 'queued',
  provider_message_id VARCHAR(100) NULL,
  error TEXT NULL,
  meta TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sms_direction_status (direction, status),
  INDEX idx_sms_phone (phone_number),
  CONSTRAINT fk_sms_messages_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE sms_webhook_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_type VARCHAR(50) NOT NULL,
  provider VARCHAR(50) NOT NULL DEFAULT 'africastalking',
  payload TEXT NULL,
  headers TEXT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sms_webhook_type (event_type)
);

CREATE TABLE reminders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  channel ENUM('email','sms') NOT NULL DEFAULT 'email',
  recipient_email VARCHAR(150) NULL,
  recipient_phone VARCHAR(30) NULL,
  remind_at DATETIME NOT NULL,
  status ENUM('pending', 'sent', 'completed', 'cancelled') DEFAULT 'pending',
  sent_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_due (user_id, status, remind_at),
  CONSTRAINT fk_reminders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Existing DB migration (run instead of DROP):
-- ALTER TABLE users ADD COLUMN login_count INT DEFAULT 0;
-- ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL;
-- ALTER TABLE reminders ADD COLUMN channel ENUM('email','sms') NOT NULL DEFAULT 'email';
-- ALTER TABLE reminders ADD COLUMN recipient_phone VARCHAR(30) NULL;
-- ALTER TABLE reminders MODIFY recipient_email VARCHAR(150) NULL;