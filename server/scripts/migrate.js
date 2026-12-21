const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'remind_me',
    multipleStatements: true,
  });

  const [tables] = await db.query("SHOW TABLES");
  console.log('tables:', JSON.stringify(tables));

  await db.query("CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(150) NOT NULL UNIQUE, password_hash VARCHAR(255) NULL, google_id VARCHAR(255) NULL UNIQUE, avatar_url TEXT NULL, is_verified BOOLEAN DEFAULT FALSE, verification_token VARCHAR(255) NULL, verification_expires DATETIME NULL, login_count INT DEFAULT 0, last_login_at DATETIME NULL, role ENUM('user','admin') NOT NULL DEFAULT 'user', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
  const [uCols] = await db.query("SHOW COLUMNS FROM users");
  const u = new Set(uCols.map(c => c.Field));
  const userAlters = [];
  if (!u.has('login_count')) userAlters.push("ADD COLUMN login_count INT DEFAULT 0");
  if (!u.has('last_login_at')) userAlters.push("ADD COLUMN last_login_at DATETIME NULL");
  if (!u.has('role')) userAlters.push("ADD COLUMN role ENUM('user','admin') NOT NULL DEFAULT 'user'");
  if (!u.has('google_id')) userAlters.push("ADD COLUMN google_id VARCHAR(255) NULL");
  if (!u.has('avatar_url')) userAlters.push("ADD COLUMN avatar_url TEXT NULL");
  if (!u.has('is_verified')) userAlters.push("ADD COLUMN is_verified BOOLEAN DEFAULT FALSE");
  if (!u.has('verification_token')) userAlters.push("ADD COLUMN verification_token VARCHAR(255) NULL");
  if (!u.has('verification_expires')) userAlters.push("ADD COLUMN verification_expires DATETIME NULL");
  if (!u.has('phone')) userAlters.push("ADD COLUMN phone VARCHAR(30) NULL");
  if (!u.has('phone_verified')) userAlters.push("ADD COLUMN phone_verified BOOLEAN DEFAULT FALSE");
  if (userAlters.length) { await db.query('ALTER TABLE users ' + userAlters.join(', ')); console.log('users altered'); }

  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (adminEmail && adminPassword) {
    const adminHash = await bcrypt.hash(adminPassword, 10);
    await db.query(
      "INSERT INTO users (name, email, password_hash, is_verified, role) VALUES ('Admin', ?, ?, TRUE, 'admin') ON DUPLICATE KEY UPDATE name='Admin', password_hash=VALUES(password_hash), is_verified=TRUE, role='admin', verification_token=NULL, verification_expires=NULL",
      [adminEmail, adminHash]
    );
    console.log('admin user ready');
  } else {
    console.log('admin user skipped: ADMIN_EMAIL or ADMIN_PASSWORD missing');
  }

  await db.query("CREATE TABLE IF NOT EXISTS sms_waitlist (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL UNIQUE, name VARCHAR(100) NOT NULL, email VARCHAR(150) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, CONSTRAINT fk_sms_waitlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)");
  console.log('sms waitlist table ready');

  await db.query("CREATE TABLE IF NOT EXISTS feature_flags (flag_key VARCHAR(100) PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE, description VARCHAR(255) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)");
  await db.query("INSERT IGNORE INTO feature_flags (flag_key, enabled, description) VALUES ('sms_sending_enabled', FALSE, 'Allow SMS notifications to be sent'), ('sms_receiving_enabled', TRUE, 'Store inbound SMS webhook messages'), ('sms_waitlist_enabled', TRUE, 'Show SMS waitlist option')");
  await db.query("CREATE TABLE IF NOT EXISTS sms_settings (id TINYINT PRIMARY KEY, provider VARCHAR(50) NOT NULL DEFAULT 'africastalking', sender_id VARCHAR(30) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)");
  await db.query("INSERT IGNORE INTO sms_settings (id, provider, sender_id) VALUES (1, 'africastalking', NULL)");
  await db.query("CREATE TABLE IF NOT EXISTS sms_messages (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NULL, direction ENUM('inbound','outbound') NOT NULL, phone_number VARCHAR(30) NOT NULL, message TEXT NOT NULL, status ENUM('queued','sent','failed','received','delivered') NOT NULL DEFAULT 'queued', provider_message_id VARCHAR(100) NULL, error TEXT NULL, meta TEXT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX idx_sms_direction_status (direction, status), INDEX idx_sms_phone (phone_number), CONSTRAINT fk_sms_messages_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL)");
  await db.query("CREATE TABLE IF NOT EXISTS sms_webhook_events (id INT AUTO_INCREMENT PRIMARY KEY, event_type VARCHAR(50) NOT NULL, provider VARCHAR(50) NOT NULL DEFAULT 'africastalking', payload TEXT NULL, headers TEXT NULL, signature_valid BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_sms_webhook_type (event_type))");
  console.log('SMS feature tables ready');

  await db.query("CREATE TABLE IF NOT EXISTS reminders (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, title VARCHAR(200) NOT NULL, description TEXT, channel ENUM('email','sms') NOT NULL DEFAULT 'email', recipient_email VARCHAR(150) NULL, recipient_phone VARCHAR(30) NULL, remind_at DATETIME NOT NULL, status ENUM('pending','sent','completed','cancelled') DEFAULT 'pending', sent_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_user_due (user_id,status,remind_at))");
  const [rCols] = await db.query("SHOW COLUMNS FROM reminders");
  const rset = new Set(rCols.map(c => c.Field));
  const remAlters = [];
  if (!rset.has('channel')) remAlters.push("ADD COLUMN channel ENUM('email','sms') NOT NULL DEFAULT 'email'");
  if (!rset.has('recipient_phone')) remAlters.push("ADD COLUMN recipient_phone VARCHAR(30) NULL");
  if (!rset.has('user_id')) remAlters.push("ADD COLUMN user_id INT NOT NULL DEFAULT 0");
  if (!rset.has('sent_at')) remAlters.push("ADD COLUMN sent_at DATETIME NULL");
  if (remAlters.length) { await db.query('ALTER TABLE reminders ' + remAlters.join(', ')); console.log('reminders altered'); }
  try { await db.query("ALTER TABLE reminders MODIFY recipient_email VARCHAR(150) NULL"); console.log('recipient_email nullable'); } catch (e) { console.log('recipient_email modify skipped:', e.message); }

  const [t2] = await db.query("SHOW TABLES");
  console.log('tables after:', JSON.stringify(t2));
  await db.end();
})().catch(e => { console.error(e.message); process.exit(1); });