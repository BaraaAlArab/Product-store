// Email is sent through Resend's HTTPS API (https://resend.com).
// Gmail SMTP is not usable from Render: Gmail drops TCP connections from
// datacenter IPs (connect ETIMEDOUT), while HTTPS works fine from anywhere.

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const CONTACT_TO = () => process.env.CONTACT_TO || process.env.GMAIL_USER;
const SENDER = "Product Store <onboarding@resend.dev>";

const state = (v) => (v ? `set (length=${v.length})` : "MISSING");

export const verifyMailer = async () => {
  console.log(
    `[mailer] RESEND_API_KEY=${state(process.env.RESEND_API_KEY)} | ` +
      `CONTACT_TO=${state(CONTACT_TO())}`
  );
  if (!process.env.RESEND_API_KEY) {
    console.error("[mailer] RESEND_API_KEY is missing — contact and reset emails will not be sent.");
    return;
  }
  if (!CONTACT_TO()) {
    console.error("[mailer] CONTACT_TO is missing — nowhere to send contact notifications.");
    return;
  }
  console.log("[mailer] Email transport ready (Resend HTTPS API).");
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const sendOnce = async (message) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: SENDER,
        to: [message.to],
        reply_to: message.replyTo,
        subject: message.subject,
        text: message.text,
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Resend ${res.status}: ${data.message || res.statusText}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
};

// Background send with a short retry (network hiccups only — Resend is not IP
// blocked like Gmail, so a couple of quick retries is enough).
const sendWithRetry = async (message, label) => {
  const delays = [0, 5000, 15000];
  for (let attempt = 1; attempt <= delays.length; attempt++) {
    if (delays[attempt - 1]) await sleep(delays[attempt - 1]);
    try {
      const info = await sendOnce(message);
      console.log(`${label} sent OK (attempt ${attempt}/${delays.length}):`, info.id, "->", message.to);
      return;
    } catch (error) {
      console.log(`${label} attempt ${attempt}/${delays.length} failed:`, error.message);
    }
  }
  console.error(`${label} abandoned — check RESEND_API_KEY and the Resend dashboard.`);
};

export const sendContactNotification = async (msg) => {
  if (!process.env.RESEND_API_KEY || !CONTACT_TO()) return;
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
  if (!process.env.RESEND_API_KEY) {
    console.warn("[mailer] RESEND_API_KEY is missing — password reset code not sent.");
    return;
  }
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
