// Email is sent by one of three transports, picked by the env vars you set:
//
//   GMAIL_USER + GMAIL_APP_PASSWORD  → Gmail SMTP. Free, no signup.
//                                      Works from your machine; Render blocks
//                                      outbound SMTP, so production needs an API.
//   BREVO_API_KEY                    → Brevo HTTPS API (free 300/day, any domain)
//   RESEND_API_KEY                   → Resend HTTPS API (free 100/day)
//
// Priority: Brevo → Resend → Gmail SMTP. Nothing breaks when none is set: the
// send is skipped and logged, and reset codes still print in the console in dev.

import nodemailer from "nodemailer";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

const CONTACT_TO = () => process.env.CONTACT_TO || process.env.GMAIL_USER;
const SENDER_NAME = () => process.env.MAIL_FROM_NAME || "Product Store";

const SMTP_USER = () => process.env.SMTP_USER || process.env.GMAIL_USER;
const SMTP_PASS = () => process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;
const SMTP_HOST = () => process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = () => Number(process.env.SMTP_PORT || 465);

const smtpConfigured = () => Boolean(SMTP_USER() && SMTP_PASS());

const activeProvider = () => {
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.RESEND_API_KEY) return "resend";
  if (smtpConfigured()) return "smtp";
  return null;
};

const senderEmail = () => {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  const provider = activeProvider();
  if (provider === "smtp") return SMTP_USER();
  if (provider === "brevo") return CONTACT_TO(); // Brevo needs a verified sender
  return "onboarding@resend.dev";
};

const state = (v) => (v ? `set (length=${v.length})` : "MISSING");

let smtpTransport = null;
const getSmtpTransport = () => {
  if (smtpTransport) return smtpTransport;
  const port = SMTP_PORT();
  smtpTransport = nodemailer.createTransport({
    host: SMTP_HOST(),
    port,
    secure: port === 465, // 465 = implicit TLS, 587 = STARTTLS
    auth: {user: SMTP_USER(), pass: SMTP_PASS()},
  });
  return smtpTransport;
};

export const verifyMailer = async () => {
  const provider = activeProvider();
  console.log(
    `[mailer] provider=${provider || "NONE"} | ` +
      `BREVO_API_KEY=${state(process.env.BREVO_API_KEY)} | ` +
      `RESEND_API_KEY=${state(process.env.RESEND_API_KEY)} | ` +
      `GMAIL_USER=${state(SMTP_USER())} | ` +
      `from=${senderEmail()} | CONTACT_TO=${state(CONTACT_TO())}`
  );

  if (!provider) {
    console.error(
      "[mailer] No email provider configured — emails will only be logged to this console.\n" +
        "         For Gmail: set GMAIL_USER and GMAIL_APP_PASSWORD in backend/.env.\n" +
        "         (App password requires 2-Step Verification on the Google account.)"
    );
    return;
  }

  if (!CONTACT_TO()) {
    console.error("[mailer] CONTACT_TO is missing — nowhere to send contact notifications.");
  }

  if (provider === "smtp") {
    try {
      await getSmtpTransport().verify();
      console.log(`[mailer] Gmail SMTP login OK (${SMTP_USER()}).`);
    } catch (error) {
      console.error(
        `[mailer] SMTP login failed: ${error.message}. ` +
          "Check GMAIL_APP_PASSWORD (16 chars, no spaces) and that 2-Step Verification is on."
      );
    }
    return;
  }

  console.log(`[mailer] Email transport ready (${provider} HTTPS API).`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const postJson = async (url, headers, payload) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {"Content-Type": "application/json", ...headers},
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`${res.status}: ${data.message || data.error || res.statusText}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
};

const sendOnce = async (message) => {
  const provider = activeProvider();
  if (!provider) throw new Error("No email provider configured");

  if (provider === "smtp") {
    const info = await getSmtpTransport().sendMail({
      from: `"${SENDER_NAME()}" <${senderEmail()}>`,
      to: message.to,
      ...(message.replyTo ? {replyTo: message.replyTo} : {}),
      subject: message.subject,
      text: message.text,
    });
    return {id: info.messageId};
  }

  if (provider === "brevo") {
    return postJson(
      BREVO_ENDPOINT,
      {"api-key": process.env.BREVO_API_KEY, accept: "application/json"},
      {
        sender: {name: SENDER_NAME(), email: senderEmail()},
        to: [{email: message.to}],
        ...(message.replyTo ? {replyTo: {email: message.replyTo}} : {}),
        subject: message.subject,
        textContent: message.text,
      }
    );
  }

  return postJson(
    RESEND_ENDPOINT,
    {Authorization: `Bearer ${process.env.RESEND_API_KEY}`},
    {
      from: `${SENDER_NAME()} <${senderEmail()}>`,
      to: [message.to],
      ...(message.replyTo ? {reply_to: message.replyTo} : {}),
      subject: message.subject,
      text: message.text,
    }
  );
};

// Background send with a short retry for transient network errors.
const sendWithRetry = async (message, label) => {
  if (!activeProvider()) {
    console.warn(`[mailer] ${label} skipped — no email provider configured.`);
    return;
  }
  const delays = [0, 5000, 15000];
  for (let attempt = 1; attempt <= delays.length; attempt++) {
    if (delays[attempt - 1]) await sleep(delays[attempt - 1]);
    try {
      const info = await sendOnce(message);
      console.log(
        `${label} sent OK (attempt ${attempt}/${delays.length}):`,
        info.id || info.messageId,
        "->",
        message.to
      );
      return;
    } catch (error) {
      console.log(`${label} attempt ${attempt}/${delays.length} failed:`, error.message);
    }
  }
  console.error(`${label} abandoned — check the provider credentials.`);
};

export const sendContactNotification = async (msg) => {
  if (!CONTACT_TO()) return;
  await sendWithRetry(
    {
      to: CONTACT_TO(),
      replyTo: msg.email,
      subject: `[Product Store] New contact message from ${msg.name}`,
      text: `Name: ${msg.name}\nEmail: ${msg.email}\n\n${msg.message}`,
    },
    "Contact email"
  );
};

export const sendPasswordResetCode = async (email, code) => {
  await sendWithRetry(
    {
      to: email,
      subject: "Your Product Store password reset code",
      text:
        `Your password reset code is:\n\n${code}\n\n` +
        "It expires in 10 minutes and can be used once.\n" +
        "If you did not request this, you can ignore this email.",
    },
    "Password reset email"
  );
};

export const sendWelcomeEmail = async (email, name) => {
  await sendWithRetry(
    {
      to: email,
      subject: "Welcome to Product Store",
      text:
        `Hi ${name || "there"},\n\n` +
        "Your Product Store account was created successfully.\n" +
        "You can now sign in, place orders and track deliveries.\n\n" +
        "If you did not create this account, reply to this email.",
    },
    "Welcome email"
  );
};

export const sendPasswordChangedEmail = async (email) => {
  await sendWithRetry(
    {
      to: email,
      subject: "Your Product Store password was changed",
      text:
        "The password for your Product Store account was just changed.\n\n" +
        "If this was you, no action is needed.\n" +
        "If you did not change it, reset your password immediately and contact support.",
    },
    "Password changed email"
  );
};
