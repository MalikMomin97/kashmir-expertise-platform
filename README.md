# Kashmir Expertise platform

All five phases of the SRS: accounts, services, orders, wallet, quotes, refunds, tracking, designs, support, staff, reports,
Razorpay payments, invoices, policies, CSC visits and PAN requests. Recharge and bill payments (P5-05, P5-06) are not built: they depend on the provider you sign with.

## Run on this PC
    npm install
    npm run setup -- owner@email.com 9876543210 "Owner name"   # first time only
    npm run dev                                                # http://localhost:3000

- Data, uploaded files and unsent emails are kept in `.data/`. Back it up; it is not in git.
- The owner's first password is in `.data/owner-login.txt`.
- Only one program can use the embedded database at a time: stop the server before `npm run setup`.

## Checks
    npm test
    npm run typecheck
    npm run build

## Going online (Supabase and Vercel)
1. Create a Supabase project in Mumbai (`ap-south-1`), the same place `vercel.json` runs the site. Setup creates the private file storage.
2. Fill in the values listed in `.env.example`, in `.env.local` and in Vercel. Use an `https://` `APP_URL`.
3. Run `npm run setup -- <email> <mobile>` once with `DATABASE_URL` set. Run `npm run setup` again after each update.

4. Add the Razorpay keys, first the test ones. Create a webhook for `payment.captured` at `/api/razorpay/webhook`.
5. Open **Admin > Settings > Launch checklist** and work through it. Start the live platform with an empty database.

An owner who loses their phone: `npm run reset-two-step -- owner@email.com`.

Not yet tested against a real Supabase project or Razorpay account.

## Layout
- `src/lib/core`: rules for prices, orders, login and files, with no web code. Tested in `tests/`.
- `src/app/(customer)` and `src/app/admin`: screens. `src/app/actions.ts`: everything that changes data.
- `db/migrations`: database changes, applied in name order. Never edit one that has been applied.
