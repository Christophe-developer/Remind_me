const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
require('dotenv').config();

const pool = require('./db');
const { startReminderScheduler, processDueReminders } = require('./jobs/reminderScheduler');
const { sendVerificationEmail, sendReminderEmail } = require('./services/mailer');
const {
  normalizePhone,
  isValidPhone,
  ensureSmsSchema,
  getSmsConfig,
  updateSmsConfig,
  queueSmsMessage,
  listSmsMessages,
  updateSmsMessageStatus,
  recordWebhookEvent,
} = require('./services/sms');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const ADMIN_PIN = (process.env.ADMIN_PIN || '').trim();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const emailOk = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
const makeToken = () => crypto.randomBytes(32).toString('hex');
const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

function signUser(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: 'user' },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}
function signAdmin(admin) {
  return jwt.sign(
    { id: admin.id, email: admin.email, name: admin.name, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    if (req.user.role !== 'user') return res.status(403).json({ message: 'User access required' });
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}
function adminAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Admin authentication required' });
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    if (req.admin.role !== 'admin') return res.status(403).json({ message: 'Admin access required' });
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired admin token' });
  }
}

async function markLogin(userId) {
  try {
    await pool.query(
      'UPDATE users SET login_count = COALESCE(login_count,0) + 1, last_login_at = NOW() WHERE id = ?',
      [userId]
    );
  } catch {}
}

async function ensureAdminAndWaitlist() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  try {
    const [roleCols] = await pool.query("SHOW COLUMNS FROM users LIKE 'role'");
    if (!roleCols.length) {
      await pool.query("ALTER TABLE users ADD COLUMN role ENUM('user','admin') NOT NULL DEFAULT 'user'");
    }
    const password_hash = await bcrypt.hash(String(ADMIN_PASSWORD), 10);
    await pool.query(
      "INSERT INTO users (name, email, password_hash, is_verified, role) VALUES ('Admin', ?, ?, TRUE, 'admin') ON DUPLICATE KEY UPDATE name='Admin', password_hash=VALUES(password_hash), is_verified=TRUE, role='admin', verification_token=NULL, verification_expires=NULL",
      [ADMIN_EMAIL, password_hash]
    );
    await pool.query(
      'CREATE TABLE IF NOT EXISTS sms_waitlist (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL UNIQUE, name VARCHAR(100) NOT NULL, email VARCHAR(150) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'
    );
  } catch (err) {
    console.error('[admin] setup failed:', err.message);
  }
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', project: 'Remind Me' }));

app.get('/api/config', async (_req, res) => {
  try {
    const sms = await getSmsConfig();
    res.json({ sms, features: { sms: sms.sendingEnabled, smsReceiving: sms.receivingEnabled, smsWaitlist: sms.waitlistEnabled } });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load app configuration', error: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }
  if (!emailOk(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }
  const strong = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;
  if (!strong.test(String(password))) {
    return res.status(400).json({
      message:
        'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.',
    });
  }
  try {
    const normalized = String(email).trim().toLowerCase();
    const [existing] = await pool.query('SELECT id, is_verified FROM users WHERE email = ?', [
      normalized,
    ]);
    if (existing.length && existing[0].is_verified) {
      return res.status(409).json({ message: 'Email already registered. Please login.' });
    }
    const password_hash = await bcrypt.hash(String(password), 10);
    const verification_token = makeToken();
    const verification_expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (existing.length) {
      await pool.query(
        'UPDATE users SET name=?, password_hash=?, verification_token=?, verification_expires=?, is_verified=FALSE WHERE id=?',
        [String(name).trim(), password_hash, verification_token, verification_expires, existing[0].id]
      );
    } else {
      await pool.query(
        'INSERT INTO users (name, email, password_hash, is_verified, verification_token, verification_expires) VALUES (?, ?, ?, FALSE, ?, ?)',
        [String(name).trim(), normalized, password_hash, verification_token, verification_expires]
      );
    }
    const verifyUrl = clientUrl() + '/verify-email?token=' + verification_token;
    try {
      await sendVerificationEmail({ to: normalized, name: String(name).trim(), verifyUrl });
    } catch (mailErr) {
      console.error('[auth] verification email failed:', mailErr.message);
      return res.status(500).json({
        message:
          'Account saved but verification email could not be sent. Check SMTP settings, then use Resend verification.',
        email: normalized,
        needsVerification: true,
      });
    }
    res.status(201).json({
      message:
        'Registration successful. Please check your email to verify your account before logging in.',
      email: normalized,
      needsVerification: true,
    });
  } catch (err) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

app.get('/api/auth/verify-email', async (req, res) => {
  const { token } = req.query || {};
  if (!token) return res.status(400).json({ message: 'Verification token is required' });
  try {
    const [rows] = await pool.query(
      'SELECT id, verification_expires, is_verified FROM users WHERE verification_token = ?',
      [String(token)]
    );
    if (!rows.length) return res.status(400).json({ message: 'Invalid or expired verification link.' });
    const user = rows[0];
    if (user.is_verified) {
      return res.json({ message: 'Email already verified. You can now log in.' });
    }
    if (user.verification_expires && new Date(user.verification_expires) < new Date()) {
      return res
        .status(400)
        .json({ message: 'Verification link expired. Please request a new verification email.' });
    }
    await pool.query(
      'UPDATE users SET is_verified=TRUE, verification_token=NULL, verification_expires=NULL WHERE id=?',
      [user.id]
    );
    res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    res.status(500).json({ message: 'Verification failed', error: err.message });
  }
});

app.post('/api/auth/resend-verification', async (req, res) => {
  const { email } = req.body || {};
  if (!email || !emailOk(email)) {
    return res.status(400).json({ message: 'A valid email is required' });
  }
  try {
    const normalized = String(email).trim().toLowerCase();
    const [rows] = await pool.query('SELECT id, name, is_verified FROM users WHERE email = ?', [
      normalized,
    ]);
    if (!rows.length) return res.status(404).json({ message: 'No account found for this email.' });
    if (rows[0].is_verified) {
      return res.json({ message: 'Email is already verified. Please log in.' });
    }
    const verification_token = makeToken();
    const verification_expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await pool.query(
      'UPDATE users SET verification_token=?, verification_expires=? WHERE id=?',
      [verification_token, verification_expires, rows[0].id]
    );
    const verifyUrl = clientUrl() + '/verify-email?token=' + verification_token;
    await sendVerificationEmail({ to: normalized, name: rows[0].name, verifyUrl });
    res.json({ message: 'Verification email sent. Please check your inbox.' });
  } catch (err) {
    res.status(500).json({ message: 'Could not resend verification email', error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  try {
    const normalized = String(email).trim().toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash, is_verified, google_id, avatar_url, role FROM users WHERE email = ?',
      [normalized]
    );
    if (!rows.length) return res.status(401).json({ message: 'Invalid email or password' });
    const user = rows[0];
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Please use the admin login page for this account.' });
    }
    if (!user.password_hash && user.google_id) {
      return res
        .status(400)
        .json({ message: 'This account uses Google sign-in. Please continue with Google.' });
    }
    const ok = await bcrypt.compare(String(password), user.password_hash || '');
    if (!ok) return res.status(401).json({ message: 'Invalid email or password' });
    if (!user.is_verified) {
      return res.status(403).json({
        message:
          'Please verify your email before logging in. Check your inbox for the verification link.',
        needsVerification: true,
        email: normalized,
      });
    }
    await markLogin(user.id);
    const token = signUser(user);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar_url: user.avatar_url },
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body || {};
  if (!credential) return res.status(400).json({ message: 'Google credential is required' });
  if (!GOOGLE_CLIENT_ID) {
    return res.status(500).json({ message: 'GOOGLE_CLIENT_ID is not configured on server' });
  }
  try {
    const r = await fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential)
    );
    const payload = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw new Error(payload.error_description || payload.error || 'Invalid Google token');
    }
    if (payload.aud !== GOOGLE_CLIENT_ID) {
      throw new Error('Google token audience mismatch');
    }
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    if (!payload.email || !emailVerified) {
      throw new Error('Google email is not verified');
    }

    const normalized = String(payload.email).trim().toLowerCase();
    const googleId = payload.sub;
    const name = payload.name || normalized.split('@')[0];
    const picture = payload.picture || null;
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [normalized]);
    let user = rows[0];
    if (user && user.role === 'admin') {
      return res.status(403).json({ message: 'Admin account cannot use Google login.' });
    }
    if (!user) {
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password_hash, google_id, avatar_url, is_verified) VALUES (?, ?, ?, ?, ?, ?)',
        [name, normalized, null, googleId, picture, true]
      );
      user = { id: result.insertId, name, email: normalized, avatar_url: picture };
    } else {
      await pool.query(
        'UPDATE users SET google_id = COALESCE(google_id, ?), avatar_url = COALESCE(avatar_url, ?), name = COALESCE(name, ?), is_verified = TRUE, verification_token=NULL, verification_expires=NULL WHERE id = ?',
        [googleId, picture, name, user.id]
      );
      user = { ...user, name: user.name || name, avatar_url: user.avatar_url || picture };
    }
    await markLogin(user.id);
    const token = signUser(user);
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url || picture || null,
      },
    });
  } catch (err) {
    console.error('Google Auth Error:', err.message);
    res.status(401).json({ message: 'Google authentication failed: ' + err.message });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, email, phone, phone_verified FROM users WHERE id = ?', [req.user.id]);
    const user = rows[0] || { id: req.user.id, name: req.user.name, email: req.user.email };
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load account', error: err.message });
  }
});

app.put('/api/me/phone', auth, async (req, res) => {
  const rawPhone = String(req.body?.phone || '').trim();
  const phone = normalizePhone(rawPhone);
  if (phone && !isValidPhone(phone)) {
    return res.status(400).json({ message: 'Use a valid international phone number like +2507XXXXXXXX.' });
  }
  try {
    await pool.query('UPDATE users SET phone = ?, phone_verified = FALSE WHERE id = ?', [phone || null, req.user.id]);
    res.json({ phone, phoneVerified: false, message: phone ? 'Phone number saved.' : 'Phone number removed.' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save phone number', error: err.message });
  }
});

app.get('/api/sms/webhook', (_req, res) => res.json({ status: 'ok', message: 'SMS webhook endpoint is ready' }));

app.post('/api/sms/webhook', async (req, res) => {
  const configuredToken = String(process.env.SMS_WEBHOOK_TOKEN || '').trim();
  const suppliedToken = String(req.query.token || req.body?.token || req.headers['x-webhook-token'] || req.headers['x-sms-token'] || '').trim();
  const signatureValid = Boolean(configuredToken && suppliedToken === configuredToken);
  if (configuredToken && !signatureValid) return res.status(401).json({ message: 'Invalid webhook token' });
  try {
    const result = await recordWebhookEvent({ body: req.body || {}, query: req.query || {}, headers: req.headers || {}, signatureValid });
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: 'Failed to process SMS webhook', error: err.message });
  }
});

app.get('/api/sms-waitlist', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id FROM sms_waitlist WHERE user_id = ?', [req.user.id]);
    res.json({ joined: rows.length > 0 });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load SMS waitlist status', error: err.message });
  }
});

app.post('/api/sms-waitlist', auth, async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT id FROM sms_waitlist WHERE user_id = ?', [req.user.id]);
    if (existing.length) {
      return res.json({ joined: true, locked: true, message: 'You are already on the SMS waitlist.' });
    }
    const name = req.user.name || 'User';
    const email = String(req.user.email || '').trim().toLowerCase();
    await pool.query(
      'INSERT INTO sms_waitlist (user_id, name, email) VALUES (?, ?, ?)',
      [req.user.id, name, email]
    );
    res.json({ joined: true, locked: true, message: 'You joined the SMS waitlist.' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to join SMS waitlist', error: err.message });
  }
});

app.delete('/api/sms-waitlist', auth, async (req, res) => {
  res.status(409).json({ joined: true, locked: true, message: 'SMS waitlist submissions cannot be changed after joining.' });
});

app.post('/api/admin/login', async (req, res) => {
  const { email, password } = req.body || {};
  const normalized = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  const passwordCandidates = [...new Set([rawPassword, rawPassword.trim()].filter(Boolean))];
  const isAdminIdentifier = normalized === ADMIN_EMAIL || normalized === ADMIN_USERNAME;

  if (!normalized || !passwordCandidates.length) {
    return res.status(400).json({ message: 'Admin email/username and password are required' });
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    return res.status(500).json({ message: 'Admin credentials are not configured on server' });
  }
  if (!isAdminIdentifier) {
    return res.status(401).json({ message: 'Invalid admin credentials' });
  }

  try {
    let [rows] = await pool.query(
      "SELECT id, name, email, password_hash, is_verified, role FROM users WHERE email = ? AND role = 'admin'",
      [ADMIN_EMAIL]
    );
    if (!rows.length) {
      await ensureAdminAndWaitlist();
      [rows] = await pool.query(
        "SELECT id, name, email, password_hash, is_verified, role FROM users WHERE email = ? AND role = 'admin'",
        [ADMIN_EMAIL]
      );
    }
    if (!rows.length) {
      return res.status(401).json({ message: 'Invalid admin credentials' });
    }

    const admin = rows[0];
    let ok = false;
    for (const candidate of passwordCandidates) {
      ok = await bcrypt.compare(candidate, admin.password_hash || '');
      if (ok) break;
    }
    const envMatch =
      passwordCandidates.includes(String(ADMIN_PASSWORD)) ||
      (Boolean(ADMIN_PIN) && passwordCandidates.includes(ADMIN_PIN));
    if (!ok && envMatch) {
      const password_hash = await bcrypt.hash(rawPassword.trim() || rawPassword, 10);
      await pool.query(
        "UPDATE users SET password_hash = ?, is_verified = TRUE, role = 'admin' WHERE id = ?",
        [password_hash, admin.id]
      );
      ok = true;
      admin.password_hash = password_hash;
    }
    if (!ok) return res.status(401).json({ message: 'Invalid admin credentials' });

    await markLogin(admin.id);
    const token = signAdmin(admin);
    res.json({
      token,
      admin: { id: admin.id, email: admin.email, name: admin.name, role: 'admin' },
    });
  } catch (err) {
    res.status(500).json({ message: 'Admin login failed', error: err.message });
  }
});

app.get('/api/admin/sms/settings', adminAuth, async (_req, res) => {
  try {
    res.json(await getSmsConfig());
  } catch (err) {
    res.status(500).json({ message: 'Failed to load SMS settings', error: err.message });
  }
});

app.put('/api/admin/sms/settings', adminAuth, async (req, res) => {
  try {
    const settings = await updateSmsConfig(req.body || {});
    res.json({ settings, message: 'SMS settings saved.' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.get('/api/admin/sms/messages', adminAuth, async (req, res) => {
  try {
    const messages = await listSmsMessages({
      limit: req.query.limit,
      direction: String(req.query.direction || 'all'),
    });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load SMS messages', error: err.message });
  }
});

app.post('/api/admin/sms/messages', adminAuth, async (req, res) => {
  const { to, message } = req.body || {};
  try {
    const queued = await queueSmsMessage({ to, message, meta: { source: 'admin-dashboard-test' } });
    res.status(201).json({ ...queued, message: 'SMS queued in the database. Live sending is still disabled.' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.patch('/api/admin/sms/messages/:id', adminAuth, async (req, res) => {
  const status = String(req.body?.status || '').trim().toLowerCase();
  try {
    await updateSmsMessageStatus(req.params.id, status, req.body?.error);
    res.json({ message: 'SMS status updated.', status });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post('/api/admin/sms/receive', adminAuth, async (req, res) => {
  const { from, message, text, messageId } = req.body || {};
  try {
    const result = await recordWebhookEvent({
      body: { eventType: 'inbound', from, text: message || text, messageId },
      query: {},
      headers: {},
      signatureValid: true,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: 'Failed to store test inbound SMS', error: err.message });
  }
});

app.get('/api/admin/stats', adminAuth, async (req, res) => {
  try {
    const [[users]] = await pool.query(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN last_login_at IS NOT NULL OR COALESCE(login_count,0) > 0 THEN 1 ELSE 0 END) AS accessed,
        SUM(CASE WHEN is_verified = TRUE THEN 1 ELSE 0 END) AS verified,
        SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN 1 ELSE 0 END) AS new_week,
        SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS new_today,
        SUM(CASE WHEN last_login_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS active_week,
        SUM(CASE WHEN google_id IS NOT NULL THEN 1 ELSE 0 END) AS google_users,
        SUM(CASE WHEN google_id IS NULL THEN 1 ELSE 0 END) AS email_users
       FROM users WHERE COALESCE(role,'user') <> 'admin'`
    );
    const [[tasks]] = await pool.query(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled,
        SUM(CASE WHEN channel='email' THEN 1 ELSE 0 END) AS email_tasks,
        SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS created_today,
        SUM(CASE WHEN DATE(remind_at) = CURDATE() THEN 1 ELSE 0 END) AS due_today
       FROM reminders`
    );
    const [[waitlist]] = await pool.query('SELECT COUNT(*) AS count FROM sms_waitlist');
    const [waitlistUsers] = await pool.query(
      'SELECT id, name, email, created_at FROM sms_waitlist ORDER BY created_at DESC LIMIT 100'
    );
    const [allUsers] = await pool.query(
      `SELECT id, name, email, is_verified, login_count, last_login_at, created_at
       FROM users WHERE COALESCE(role,'user') <> 'admin' ORDER BY created_at DESC LIMIT 100`
    );
    const [allReminders] = await pool.query(
      `SELECT r.id, r.title, r.status, r.channel, r.recipient_email, r.remind_at, r.sent_at, r.created_at,
        u.name AS user_name, u.email AS user_email
       FROM reminders r LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC LIMIT 100`
    );
    const [byDay] = await pool.query(
      `SELECT DATE(created_at) AS day, COUNT(*) AS count FROM reminders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(created_at) ORDER BY day ASC`
    );
    const [usersByDay] = await pool.query(
      `SELECT DATE(created_at) AS day, COUNT(*) AS count FROM users
       WHERE COALESCE(role,'user') <> 'admin' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(created_at) ORDER BY day ASC`
    );
    const [statusRows] = await pool.query('SELECT status, COUNT(*) AS count FROM reminders GROUP BY status');
    const [activity] = await pool.query(
      `SELECT * FROM (
        SELECT 'registration' AS type, u.name AS label, u.email AS detail, u.created_at AS created_at
          FROM users u WHERE COALESCE(u.role,'user') <> 'admin'
        UNION ALL
        SELECT 'login' AS type, u.name AS label, u.email AS detail, u.last_login_at AS created_at
          FROM users u WHERE COALESCE(u.role,'user') <> 'admin' AND u.last_login_at IS NOT NULL
        UNION ALL
        SELECT 'reminder' AS type, r.title AS label, COALESCE(u.email, '') AS detail, r.created_at AS created_at
          FROM reminders r LEFT JOIN users u ON u.id = r.user_id
       ) AS activity_log WHERE created_at IS NOT NULL ORDER BY created_at DESC LIMIT 15`
    );
    const [[smsCounts]] = await pool.query(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN direction='inbound' THEN 1 ELSE 0 END) AS inbound,
        SUM(CASE WHEN direction='outbound' THEN 1 ELSE 0 END) AS outbound,
        SUM(CASE WHEN status='queued' THEN 1 ELSE 0 END) AS queued,
        SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed
       FROM sms_messages`
    );
    const smsConfig = await getSmsConfig();
    const totalTasks = Number(tasks.total || 0);
    const completedTasks = Number(tasks.completed || 0);
    res.json({
      users: {
        total: Number(users.total || 0),
        accessed: Number(users.accessed || 0),
        verified: Number(users.verified || 0),
        newWeek: Number(users.new_week || 0),
        newToday: Number(users.new_today || 0),
        activeWeek: Number(users.active_week || 0),
        google: Number(users.google_users || 0),
        email: Number(users.email_users || 0),
      },
      tasks: {
        total: totalTasks,
        pending: Number(tasks.pending || 0),
        sent: Number(tasks.sent || 0),
        completed: completedTasks,
        cancelled: Number(tasks.cancelled || 0),
        email: Number(tasks.email_tasks || 0),
        createdToday: Number(tasks.created_today || 0),
        dueToday: Number(tasks.due_today || 0),
        completionRate: totalTasks ? Number(((completedTasks / totalTasks) * 100).toFixed(1)) : 0,
      },
      waitlist: {
        count: Number(waitlist.count || 0),
        users: waitlistUsers,
      },
      usersList: allUsers,
      remindersList: allReminders,
      activity,
      byDay,
      usersByDay,
      statusRows,
      sms: {
        config: smsConfig,
        counts: {
          total: Number(smsCounts.total || 0),
          inbound: Number(smsCounts.inbound || 0),
          outbound: Number(smsCounts.outbound || 0),
          queued: Number(smsCounts.queued || 0),
          failed: Number(smsCounts.failed || 0),
        },
      },
      health: {
        database: 'Connected',
        scheduler: 'Active',
        sms: smsConfig.sendingEnabled ? 'Database enabled' : 'Database ready / send off',
        uptimeSeconds: Math.floor(process.uptime()),
        checkedAt: new Date().toISOString(),
      },
      account: { name: req.admin.name, email: req.admin.email },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load admin stats', error: err.message });
  }
});

// Reminders & Test Routes
app.post('/api/test-email', async (req, res) => {
  const { to } = req.body || {};
  if (!to) return res.status(400).json({ message: 'to is required' });
  if (!emailOk(to)) return res.status(400).json({ message: 'Invalid email address' });
  try {
    const result = await sendReminderEmail({
      to,
      name: 'Friend',
      title: 'Test reminder from Remind Me',
      description: 'This is a test notification email.',
      remindAt: new Date(),
    });
    res.json({ message: 'Test email processed', result });
  } catch (err) {
    res.status(500).json({ message: 'Failed to send test email', error: err.message });
  }
});

app.post('/api/reminders/run-due', async (_req, res) => {
  try {
    await processDueReminders();
    res.json({ message: 'Due reminder check executed' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to run due reminders', error: err.message });
  }
});

app.get('/api/reminders', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM reminders WHERE user_id = ? ORDER BY remind_at ASC',
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch reminders', error: err.message });
  }
});

app.post('/api/reminders', auth, async (req, res) => {
  const { title, description, recipient_email, remind_at, remind_dates } = req.body || {};
  const dates =
    Array.isArray(remind_dates) && remind_dates.length
      ? remind_dates
      : remind_at
        ? [remind_at]
        : [];

  if (!title || dates.length === 0) {
    return res.status(400).json({ message: 'title and at least one remind date are required' });
  }
  if (!recipient_email || !emailOk(recipient_email)) {
    return res.status(400).json({ message: 'A valid recipient email is required' });
  }

  try {
    const ids = [];
    for (const dt of dates) {
      const [result] = await pool.query(
        'INSERT INTO reminders (user_id, title, description, channel, recipient_email, remind_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          req.user.id,
          String(title).trim(),
          description || null,
          'email',
          String(recipient_email).trim().toLowerCase(),
          dt,
          'pending',
        ]
      );
      ids.push(result.insertId);
    }
    res.status(201).json({ ids, message: 'Reminder created for ' + ids.length + ' date(s)' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create reminder', error: err.message });
  }
});

app.patch('/api/reminders/:id', auth, async (req, res) => {
  const { status } = req.body || {};
  try {
    const [result] = await pool.query(
      'UPDATE reminders SET status = ? WHERE id = ? AND user_id = ?',
      [status || 'completed', req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Reminder not found' });
    res.json({ message: 'Reminder updated' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update reminder', error: err.message });
  }
});

app.delete('/api/reminders/:id', auth, async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM reminders WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Reminder not found' });
    res.json({ message: 'Reminder deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete reminder', error: err.message });
  }
});

(async () => {
  try { await ensureAdminAndWaitlist(); } catch (err) { console.error('[admin] setup failed:', err.message); }
  try { await ensureSmsSchema(); } catch (err) { console.error('[sms] setup failed:', err.message); }
  app.listen(PORT, () => {
    console.log('Remind Me API running on http://localhost:' + PORT);
    startReminderScheduler();
  });
})();