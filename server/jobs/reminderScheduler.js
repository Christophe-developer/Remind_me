const cron = require('node-cron');
const pool = require('../db');
const { sendReminderEmail } = require('../services/mailer');

let running = false;

async function processDueReminders() {
  if (running) return;
  running = true;

  try {
    const [due] = await pool.query(
      "SELECT r.id, r.title, r.description, r.recipient_email, r.remind_at, u.name AS user_name, u.email AS user_email " +
        'FROM reminders r LEFT JOIN users u ON u.id = r.user_id ' +
        "WHERE r.status = 'pending' AND r.remind_at <= NOW() ORDER BY r.remind_at ASC"
    );

    for (const r of due) {
      const [claim] = await pool.query(
        "UPDATE reminders SET status = 'sent', sent_at = NOW() WHERE id = ? AND status = 'pending'",
        [r.id]
      );
      if (claim.affectedRows === 0) continue;

      try {
        const recipient = r.recipient_email || r.user_email;
        if (!recipient) throw new Error('No recipient email found for reminder #' + r.id);
        const result = await sendReminderEmail({
          to: recipient,
          name: r.user_name || 'there',
          title: r.title,
          description: r.description,
          remindAt: r.remind_at,
        });
        if (result && result.dryRun) throw new Error('Notification not sent (config missing)');
        console.log('[scheduler] Sent email reminder #' + r.id);
      } catch (err) {
        const msg = err && err.message ? err.message : typeof err === 'string' ? err : JSON.stringify(err);
        console.error('[scheduler] Failed reminder #' + r.id + ': ' + msg);
        await pool.query("UPDATE reminders SET status = 'pending', sent_at = NULL WHERE id = ?", [r.id]);
      }
    }
  } catch (err) {
    const msg = err && err.message ? err.message : typeof err === 'string' ? err : JSON.stringify(err);
    console.error('[scheduler] Error checking reminders: ' + msg);
  } finally {
    running = false;
  }
}

function startReminderScheduler() {
  cron.schedule('* * * * *', processDueReminders);
  console.log('[scheduler] Reminder scheduler started (every minute).');
  processDueReminders();
}

module.exports = { startReminderScheduler, processDueReminders };