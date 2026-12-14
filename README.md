# Product Store

A full-stack product store: Express + MongoDB backend, React (Vite) + Chakra UI frontend.

## Prerequisites

- Node.js 20.19+
- MongoDB running locally on the default port (`27017`)

## Setup

1. Install dependencies

   ```bash
   npm install
   cd frontend && npm install
   ```

2. Configure the environment

   Create `backend/.env` and fill in `MONGO_URI`, a real `JWT_SECRET`, and — if
   you want contact and password-reset emails — a `RESEND_API_KEY` plus
   `CONTACT_TO`:

   ```env
   MONGO_URI=mongodb://127.0.0.1:27017/product-store
   JWT_SECRET=<long random string>
   CONTACT_TO=you@example.com
   CLIENT_URL=http://localhost:5173
   ```

   The `.env` file is gitignored — never commit real secrets. The server refuses
   to start if `MONGO_URI` or `JWT_SECRET` is missing.

   `CLIENT_URL` is the browser origin allowed to call the API (comma-separated
   for several). Localhost origins are always allowed. If `CLIENT_URL` is
   unset, all origins are allowed and a warning is logged — so a missing value
   never breaks a deployment.

3. Create the first admin (optional, do it once)

   ```bash
   node backend/scripts/seedAdmin.js
   ```

## Run

Start MongoDB, then in two terminals:

```bash
# Backend (http://localhost:5000)
npm run dev
```

```bash
# Frontend (http://localhost:5173)
cd frontend && npm run dev
```

The Vite dev server proxies `/api` requests to the backend.

## Email (free)

`backend/config/mailer.js` picks the first transport it finds credentials for:
**Brevo → Resend → Gmail SMTP**. Set only one.

**Gmail SMTP (no signup, works locally)** — already covered by your existing vars:

```env
GMAIL_USER=you@gmail.com
GMAIL_APP_PASSWORD=the 16-character app password
```

Requires 2-Step Verification on the Google account; the app password is created
under *Google Account → Security → App passwords*. **Caveat:** Render blocks
outbound SMTP, so this transport works on your machine but not on their servers.
Use an HTTPS provider for production.

**Brevo (free 300/day, works everywhere)** — create an account, verify a sender
under *Senders & IP*, create an API key, then:

```env
BREVO_API_KEY=xkeysib-...
MAIL_FROM=your.verified.address@gmail.com
```

**Resend (free 100/day)** — set `RESEND_API_KEY`. The default
`onboarding@resend.dev` sender only reaches your own signup address until you
verify a domain.

With nothing configured, emails are skipped and the reset code prints in the
console (development only).

## Tests

```bash
npm test
```

Uses Node's built-in test runner plus `supertest` — no test framework to learn.
Unit/API tests always run; they never touch the database.

Database tests are opt-in. Add a **separate** test database to `backend/.env`
and they will run as well:

```env
TEST_MONGO_URI=mongodb+srv://.../product-store-test
```

They refuse to run if that database name does not contain `test`, and they
delete only the records they create. Run them before deploying changes to auth
or orders.

## API

| Method | Route                          | Access   | Description          |
| ------ | ------------------------------ | -------- | -------------------- |
| POST   | `/api/users/register`          | public   | Register a client    |
| POST   | `/api/users/login`             | public   | Login, returns JWT   |
| POST   | `/api/users/forgot-password`   | public   | Email a reset code   |
| POST   | `/api/users/reset-password`    | public   | Code + new password  |
| GET    | `/api/users/me`                | any user | Current user         |
| PUT    | `/api/users/me`                | any user | Update own profile   |
| PUT    | `/api/users/me/avatar`         | any user | Set/remove avatar    |
| POST   | `/api/users/changePassword`    | any user | Change password      |
| GET    | `/api/products`                | public   | List products        |
| POST   | `/api/products`                | admin    | Create product       |
| PUT    | `/api/products/:id`            | admin    | Update product       |
| DELETE | `/api/products/:id`            | admin    | Delete product       |
| POST   | `/api/orders`                  | any user | Place an order       |
| GET    | `/api/orders/my-orders`        | any user | Own orders           |
| GET    | `/api/orders/:id`              | any user | One order            |
| GET    | `/api/orders/track/:number`    | public   | Track (minimal data) |
| GET    | `/api/orders/admin/all`        | admin    | All orders           |
| PUT    | `/api/orders/admin/:id/status` | admin    | Update order status  |
| GET    | `/api/users/admin/users`       | admin    | List all users       |
| PUT    | `/api/users/admin/users/:id`   | admin    | Update a user        |
| DELETE | `/api/users/admin/users/:id`   | admin    | Delete a user        |

Phone numbers must include the country calling code and are stored in
international form, e.g. `+961 70 123 456` → `+96170123456`. Both email and
phone number are unique, so the same values cannot be used by two accounts.