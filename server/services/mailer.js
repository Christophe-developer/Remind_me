const nodemailer = require('nodemailer');

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail({ to, subject, html }) {
  const from = process.env.EMAIL_FROM || (process.env.SMTP_USER ? `Remind Me <${process.env.SMTP_USER}>` : 'Remind Me <no-reply@remindme.local>');
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('SMTP_USER/SMTP_PASS missing. Set them in server/.env.');
  }
  const transporter = createTransport();
  const info = await transporter.sendMail({ from, to, subject, html });
  return { messageId: info.messageId, accepted: info.accepted, response: info.response };
}

async function sendReminderEmail({ to, name, title, description, remindAt }) {
  const safeName = escapeHtml(name || 'there');
  const safeTitle = escapeHtml(title);
  const safeDesc = description ? escapeHtml(description) : '';
  const when = remindAt ? new Date(remindAt).toLocaleString() : '';
  const subject = `Reminder: ${title}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff">
      <h2 style="color:#0F172A;margin:0 0 8px">Remind Me</h2>
      <p style="color:#334155;margin:0 0 16px">Dear ${safeName},</p>
      <p style="color:#334155;margin:0 0 16px">We are reminding you about your scheduled event.</p>
      <div style="background:#F8FAFC;border:1px solid #d1fae5;border-left:5px solid #10B981;border-radius:12px;padding:16px">
        <h3 style="margin:0 0 8px;color:#0F172A">${safeTitle}</h3>
        ${safeDesc ? `<p style="margin:0 0 8px;color:#475569"><strong>Description:</strong> ${safeDesc}</p>` : ''}
        ${when ? `<p style="margin:0;color:#475569;font-size:14px"><strong>Scheduled for:</strong> ${escapeHtml(when)}</p>` : ''}
      </div>
      <p style="color:#334155;margin:16px 0 0">Thank you for using Remind Me.</p>
      <p style="color:#64748b;font-size:12px;margin-top:16px">This is an automated reminder from Remind Me.</p>
    </div>
  `;
  return sendMail({ to, subject, html });
}

async function sendVerificationEmail({ to, name, verifyUrl }) {
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(verifyUrl);
  const subject = 'Verify your Remind Me email';
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff">
      <h2 style="color:#0F172A;margin:0 0 8px">Remind Me</h2>
      <p style="color:#334155;margin:0 0 16px">Dear ${safeName},</p>
      <p style="color:#334155;margin:0 0 16px">Thank you for registering on Remind Me. Please verify your email address to activate your account.</p>
      <p style="margin:24px 0">
        <a href="${safeUrl}" style="background:#10B981;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">Verify Email</a>
      </p>
      <p style="color:#475569;font-size:14px;margin:0 0 8px">Or copy this link:</p>
      <p style="color:#0D8A72;font-size:13px;word-break:break-all;margin:0 0 16px">${safeUrl}</p>
      <p style="color:#334155;margin:16px 0 0">Thank you for using Remind Me.</p>
    </div>
  `;
  return sendMail({ to, subject, html });
}

module.exports = { sendReminderEmail, sendVerificationEmail };
