# IT Wala Cafe

A Next.js App Router application for reservations, Nashik delivery and cafe operations. It runs on Node.js with Prisma, SQLite, Tailwind CSS and Lucide icons.

## Run locally

Use Node.js 24 or newer. From this directory in PowerShell:

```powershell
Copy-Item .env.example .env
npm ci
npm run db:setup
npm run dev
```

Open [the cafe](http://localhost:3000) or [staff sign-in](http://localhost:3000/staff). Run `npm run build` to verify the production build. Run `npm start` after building to serve it. Staff cookies use HTTPS in production. For local HTTP testing with `npm start`, set `INSECURE_LOCAL_COOKIE=true` in the shell.

`npm run db:setup` applies the SQLite migrations and seeds eight menu items, six tables, one-hour slots from 10:00 AM through 11:00 PM, and eleven staff accounts. The setup script is safe to rerun against its own database and leaves existing staff passwords unchanged. Keep `.env`, `prisma/cafe.db`, and `.local-staff.json` private.

## Staff sign-in

Run `npm run db:seed` (or `node seed.js`) from the project directory to initialize the local database and create the staff roster. The script generates a separate default password for each account and saves the logins in the ignored `.local-staff.json` file. Use those credentials at `/staff`. Rerunning the script preserves existing staff passwords. Use the Owner dashboard to reset passwords, change display names, or disable accounts. Resetting a password or disabling an account revokes its sessions.

| Usernames | Permissions |
| --- | --- |
| `owner` | All operations, financial breakdowns, account management, existing menu prices and GST settings |
| `manager` | Menu content and availability, initial prices for new items, tables, slots, bookings, shift attendance, sales reports and order overrides |
| `cashier` | Accept and dispatch deliveries, record split Cash/UPI/Card payments and print invoices |
| `cook1`–`cook3` | Live kitchen board for table orders and accepted deliveries with notes, timers and ticket-level Mark Ready |
| `waiter1`–`waiter5` | Table floor map, table orders, serving, bill requests and access to their own paid table invoices |

## POS and reports

- Run `npm run db:setup` when upgrading to migrate existing invoices and payment records. If the server is running during a dependency or schema update, stop it before regenerating the Prisma client and restart it afterward.
- In Owner GST settings, enable GST for new orders and enter the cafe GSTIN. The rate field starts at 5%, split into 2.5% CGST and 2.5% SGST. Each order preserves the tax rate and amount calculated when it was placed. Taxes and payments are stored in paise. If GST rounds to an odd number of paise, the extra paise goes to SGST so the invoice and reports reconcile.
- Open an issued invoice and choose **80 mm receipt** or **A4 invoice**. For thermal printing, select the printer's 80 mm roll in the print dialog. For a PDF, choose **Save as PDF** from the A4 print dialog.
- Sales and tax reports use invoice issue dates in IST. Weeks start on Monday. Staff figures count non-cancelled orders by order date and bills by issue date. **Export CSV for Excel** downloads the selected report as UTF-8 CSV.

| JSON endpoint | Request body | Access |
| --- | --- | --- |
| `POST /api/staff` | `{ operation: "tableOrder", tableId, cart, notes }` | Owner, Waiter |
| `POST /api/staff` | `{ operation: "requestBill", id }` | Owner, Waiter |
| `POST /api/kitchen` | `{}` | Owner, Cook |
| `POST /api/staff` | `{ operation: "kitchenReady", id }` | Owner, Cook |
| `POST /api/staff` | `{ operation: "pay", id, payments: [{ method, amount }] }`, where amount is in paise | Owner, Cashier |
| `POST /api/invoice` | `{ number }` | Owner, Manager, Cashier, and the Waiter who placed the table order |
| `POST /api/reports` | `{ period, date }`, with daily, weekly or monthly period and a YYYY-MM-DD date | Owner, Manager |
| `POST /api/staff` | `{ operation: "gst", gstBps, gstin }` | Owner |

## Configure the cafe

- Set `CAFE_ADDRESS` to the verified street address. The seed displays the supplied city and state. Confirm the sample hours, menu, prices, table inventory and delivery PIN codes before taking public orders.
- Use `DELIVERY_PINCODES` as a comma-separated Nashik service-area allowlist. For a local demo, set `DEMO_SMS=true` and run `npm run dev`. For live SMS, configure the three Twilio variables with a six-digit Verify service. [Twilio Verify API](https://www.twilio.com/docs/verify/api)
- For registered GST invoices, set `CAFE_LEGAL_NAME`, `CAFE_ADDRESS`, and `CAFE_SERVICE_CODE`, then enter the applicable GST rate and GSTIN in the Owner dashboard. Orders preserve item names, unit prices and tax amounts at order time. Have the cafe's accountant confirm the printable invoice format and settings before issuing live tax invoices. [CBIC invoice rules](https://cbic-gst.gov.in/gst-invoice-rules.html)
- Cash, UPI and card selections record payments received by staff. Payment processing takes place on the cafe's existing payment terminal or UPI app.
- For deployment, use a Node.js host with HTTPS and persistent storage for the SQLite database, including backups. The local SQLite database requires a persistent filesystem.

## Project structure

```text
app/
  layout.js, page.js, style.css  Site shell, landing page and design
  menu/                         Categorized menu, cart and SMS checkout
  booking/                      Table and time-slot reservation
  track/                        Customer delivery tracking
  staff/
    page.js, login.js           Staff sign-in
    dashboard/                  Role-specific staff operations
    invoices/[number]/          Printable invoices and payment receipts
  api/[action]/route.js          JSON route handler
lib/
  auth.js, password.mjs         Sessions, rate limits and server-side RBAC
  customer.js                   Availability, booking, verification and orders
  staff.js                      Staff operations and state transitions
  db.js, format.js, request.js  Prisma and shared helpers
prisma/
  schema.prisma                 All data models, relations and unique constraints
  migrations/                   Versioned SQLite schema changes
  setup.mjs, seed.mjs            Database and account setup
```

The landing photo is illustrative. [Hanny Naibaho on Unsplash](https://unsplash.com/photos/black-ceramic-mug-with-latte-on-table-TQ3d20m1osc)
# it-wala-cafe
# it-wala-cafe
