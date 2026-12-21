const pool = require('../db');

function normalizePhone(rawPhone) {
  const cleaned = String(rawPhone || '').trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (/^07\d{8}$/.test(cleaned)) return '+250' + cleaned.slice(1);
  return cleaned;
}

function isValidPhone(phone) {
  return /^\+\d{8,15}$/.test(String(phone || ''));
}

function asBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'number') return value !== 0;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

async function ensureSmsSchema() {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS feature_flags (flag_key VARCHAR(100) PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE, description VARCHAR(255) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)'
  );
  await pool.query(
    "INSERT IGNORE INTO feature_flags (flag_key, enabled, description) VALUES ('sms_sending_enabled', FALSE, 'Allow SMS notifications to be sent'), ('sms_receiving_enabled', TRUE, 'Store inbound SMS webhook messages'), ('sms_waitlist_enabled', TRUE, 'Show SMS waitlist option')"
  );
  await pool.query(
    'CREATE TABLE IF NOT EXISTS sms_settings (id TINYINT PRIMARY KEY, provider VARCHAR(50) NOT NULL DEFAULT \'africastalking\', sender_id VARCHAR(30) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)'
  );
  await pool.query("INSERT IGNORE INTO sms_settings (id, provider, sender_id) VALUES (1, 'africastalking', NULL)");
  await pool.query(
    `CREATE TABLE IF NOT EXISTS sms_messages (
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
    )`
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS sms_webhook_events (
      id INT AUTO_INCREMENT PRIMARY KEY,
      event_type VARCHAR(50) NOT NULL,
      provider VARCHAR(50) NOT NULL DEFAULT 'africastalking',
      payload TEXT NULL,
      headers TEXT NULL,
      signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sms_webhook_type (event_type)
    )`
  );
  const [phoneCols] = await pool.query("SHOW COLUMNS FROM users LIKE 'phone'");
  const [verifiedCols] = await pool.query("SHOW COLUMNS FROM users LIKE 'phone_verified'");
  const alters = [];
  if (!phoneCols.length) alters.push('ADD COLUMN phone VARCHAR(30) NULL');
  if (!verifiedCols.length) alters.push('ADD COLUMN phone_verified BOOLEAN DEFAULT FALSE');
  if (alters.length) await pool.query('ALTER TABLE users ' + alters.join(', '));
}

async function getSmsConfig() {
  const [[settings]] = await pool.query('SELECT provider, sender_id FROM sms_settings WHERE id = 1');
  const [flags] = await pool.query('SELECT flag_key, enabled FROM feature_flags');
  const values = Object.fromEntries(flags.map((row) => [row.flag_key, Boolean(row.enabled)]));
  const sendingEnabled = asBoolean(values.sms_sending_enabled, false);
  return {
    sendingEnabled,
    receivingEnabled: asBoolean(values.sms_receiving_enabled, true),
    waitlistEnabled: asBoolean(values.sms_waitlist_enabled, true),
    provider: settings?.provider || 'africastalking',
    senderId: settings?.sender_id || '',
    apiKeyConfigured: Boolean(process.env.AT_API_KEY),
    mode: sendingEnabled ? 'sms' : 'waitlist',
  };
}

async function setFeatureFlag(flagKey, enabled) {
  await pool.query(
    'INSERT INTO feature_flags (flag_key, enabled, updated_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), updated_at = NOW()',
    [flagKey, enabled ? 1 : 0]
  );
}

async function updateSmsConfig(input = {}) {
  const current = await getSmsConfig();
  const sendingEnabled = input.sendingEnabled === undefined ? current.sendingEnabled : asBoolean(input.sendingEnabled);
  const receivingEnabled = input.receivingEnabled === undefined ? current.receivingEnabled : asBoolean(input.receivingEnabled);
  const waitlistEnabled = input.waitlistEnabled === undefined ? current.waitlistEnabled : asBoolean(input.waitlistEnabled);
  const provider = String(input.provider ?? current.provider).trim().toLowerCase();
  if (!provider || !/^[a-z0-9_-]{2,50}$/.test(provider)) {
    throw new Error('Invalid SMS provider');
  }
  const senderId = String(input.senderId ?? current.senderId ?? '').trim().slice(0, 30);
  await pool.query('UPDATE sms_settings SET provider = ?, sender_id = ?, updated_at = NOW() WHERE id = 1', [provider, senderId || null]);
  await setFeatureFlag('sms_sending_enabled', sendingEnabled);
  await setFeatureFlag('sms_receiving_enabled', receivingEnabled);
  await setFeatureFlag('sms_waitlist_enabled', waitlistEnabled);
  return getSmsConfig();
}

async function queueSmsMessage({ userId = null, to, message, meta = null }) {
  const phone = normalizePhone(to);
  if (!isValidPhone(phone)) throw new Error('Use a valid international phone number, e.g. +2507XXXXXXXX');
  const text = String(message || '').trim();
  if (!text) throw new Error('Message is required');
  const [result] = await pool.query(
    "INSERT INTO sms_messages (user_id, direction, phone_number, message, status, meta) VALUES (?, 'outbound', ?, ?, 'queued', ?)",
    [userId, phone, text, meta ? JSON.stringify(meta) : null]
  );
  return { id: result.insertId, phone, message: text, status: 'queued' };
}

async function listSmsMessages({ limit = 100, direction = 'all' } = {}) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const where = direction === 'inbound' || direction === 'outbound' ? 'WHERE m.direction = ?' : '';
  const params = where ? [direction, safeLimit] : [safeLimit];
  const [rows] = await pool.query(
    `SELECT m.id, m.user_id, m.direction, m.phone_number, m.message, m.status, m.provider_message_id, m.error, m.meta, m.created_at, m.updated_at,
      u.name AS user_name, u.email AS user_email
     FROM sms_messages m LEFT JOIN users u ON u.id = m.user_id ${where}
     ORDER BY m.created_at DESC LIMIT ?`,
    params
  );
  return rows;
}

async function updateSmsMessageStatus(id, status, error = null) {
  const allowed = ['queued', 'sent', 'failed', 'received', 'delivered'];
  if (!allowed.includes(status)) throw new Error('Invalid SMS status');
  const [result] = await pool.query(
    'UPDATE sms_messages SET status = ?, error = ?, updated_at = NOW() WHERE id = ?',
    [status, error ? String(error).slice(0, 500) : null, id]
  );
  if (!result.affectedRows) throw new Error('SMS message not found');
}

function deliveryStatus(rawStatus) {
  const value = String(rawStatus || '').toLowerCase();
  if (/success|delivered|sent/.test(value)) return 'delivered';
  if (/fail|reject|invalid|undelivered/.test(value)) return 'failed';
  return 'sent';
}

async function recordWebhookEvent({ body = {}, query = {}, headers = {}, signatureValid = false }) {
  const config = await getSmsConfig();
  const eventType = String(body.eventType || body.event || (body.text && (body.from || body.phoneNumber) ? 'inbound' : body.status ? 'delivery' : 'unknown')).toLowerCase();
  const payload = JSON.stringify(body);
  const safeHeaders = JSON.stringify({
    token: Boolean(headers['x-webhook-token'] || headers['x-sms-token'] || query.token),
    contentType: headers['content-type'] || '',
  });
  await pool.query(
    'INSERT INTO sms_webhook_events (event_type, provider, payload, headers, signature_valid) VALUES (?, ?, ?, ?, ?)',
    [eventType.slice(0, 50), config.provider, payload, safeHeaders, signatureValid ? 1 : 0]
  );

  let storedMessage = null;
  if (eventType.includes('inbound')) {
    const from = body.from || body.phoneNumber || body.phone || body.msisdn;
    const text = body.text || body.message || body.body || '';
    if (config.receivingEnabled && from && text) {
      const [result] = await pool.query(
        "INSERT INTO sms_messages (direction, phone_number, message, status, provider_message_id, meta) VALUES ('inbound', ?, ?, 'received', ?, ?)",
        [normalizePhone(from), String(text), body.messageId || body.id || null, payload]
      );
      storedMessage = { id: result.insertId, direction: 'inbound' };
    }
  } else if (eventType.includes('delivery') && (body.messageId || body.id)) {
    await pool.query(
      'UPDATE sms_messages SET status = ?, error = ?, updated_at = NOW() WHERE provider_message_id = ?',
      [deliveryStatus(body.status), body.failureReason || body.error || null, body.messageId || body.id]
    );
  }

  return { received: true, eventType, storedMessage };
}

async function sendReminderSms({ to, name, title, description, remindAt }) {
  const apiKey = process.env.AT_API_KEY;
  const username = process.env.AT_USERNAME || 'sandbox';
  const atUrl = process.env.AT_API_URL || 'https://api.sandbox.africastalking.com/version1/messaging';
  const sender = (process.env.AT_SENDER || '').trim();

  if (!apiKey) throw new Error('AT_API_KEY missing. Set it in server/.env.');

  const formattedTo = normalizePhone(to);
  if (!isValidPhone(formattedTo)) {
    throw new Error('Invalid or missing SMS phone number. Use international format like +2507XXXXXXXX.');
  }

  const when = remindAt ? new Date(remindAt).toLocaleString() : '';
  const parts = [
    'Dear ' + (name || 'there') + ',',
    'we are reminding you: ' + (title || 'your event') + '.',
  ];
  if (description) parts.push('Description: ' + description + '.');
  if (when) parts.push('Scheduled for: ' + when + '.');
  parts.push('Thank you for using Remind Me.');
  const message = parts.join(' ');

  const body = new URLSearchParams();
  body.set('username', username);
  body.set('to', formattedTo);
  body.set('message', message);
  if (sender && username !== 'sandbox') body.set('from', sender);

  const res = await fetch(atUrl, {
    method: 'POST',
    headers: {
      apiKey,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.SMSMessageData?.Message || data?.message || data?.error || 'SMS API error (' + res.status + ')';
    throw new Error(msg);
  }

  const recipients = data?.SMSMessageData?.Recipients || [];
  if (Array.isArray(recipients) && recipients.length > 0) {
    const failed = recipients.find((item) => item.status && !/^Success/i.test(String(item.status)));
    if (failed) throw new Error('SMS not accepted: ' + failed.status + (failed.number ? ' (' + failed.number + ')' : ''));
  } else {
    throw new Error('SMS response had no recipients: ' + (data?.SMSMessageData?.Message || JSON.stringify(data)));
  }

  return data;
}

module.exports = {
  normalizePhone,
  isValidPhone,
  ensureSmsSchema,
  getSmsConfig,
  updateSmsConfig,
  queueSmsMessage,
  listSmsMessages,
  updateSmsMessageStatus,
  recordWebhookEvent,
  sendReminderSms,
};
