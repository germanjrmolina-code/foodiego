# FoodieGo

FoodieGo is a Next.js App Router food-ordering prototype. The current storefront,
cart, checkout, confirmation, and order history still use browser storage. The
Supabase schema and authenticated order API in this repository are preparation
for the cloud-backed phase; the existing checkout UI does not submit to them yet.

## Run the website

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Supabase setup

The project uses `@supabase/ssr` and `@supabase/supabase-js`. To connect it:

1. Create a Supabase project and configure the Auth site URL and redirect URLs
   for your local and deployed website.
2. Copy `.env.example` to `.env.local` and replace the placeholders with your
   project URL and **publishable** key from the Supabase project’s Connect/API
   settings.
3. Keep `.env.local` private. Environment files are ignored by Git. Never put a
   Supabase service-role/secret key in a `NEXT_PUBLIC_` variable or browser code.
4. Install the Supabase CLI separately and, if using its local stack, install
   Docker Desktop. Start the local stack and apply the migration:

   ```bash
   supabase start
   supabase db reset
   ```

   `db reset` applies `supabase/migrations/` to the local database and resets
   local data. Do not use it against production.
5. To apply reviewed migrations to a hosted project, first link the intended
   project, verify the project reference, then run `supabase db push`. Never
   push this migration until you have reviewed the target and policy changes.
6. After applying migrations locally, regenerate the TypeScript database types:

   ```bash
   supabase gen types typescript --local --schema public > lib/database.types.ts
   ```

The initial migration creates the relational schema, indexes, RLS policies,
Auth profile trigger, order-submission and order-status functions, and the
`restaurant-media` and `product-images` Storage buckets. Public users can read
active restaurant/menu listings; customer and restaurant-staff access is scoped
through database policies. The first platform administrator must be assigned
through a trusted Supabase Dashboard/SQL-admin session after the account exists.
Do not grant platform-admin access from public signup metadata.

The `app/api/orders` endpoint requires a signed-in Supabase user. It asks the
database to validate available products and current prices, calculate totals,
create restaurant-specific sub-orders transactionally, and honor an
idempotency key. It is not connected to the existing checkout screen yet. Until
customer sign-in is implemented and Supabase is configured, the existing
browser-local checkout and order history remain the active prototype behavior.
Local orders are not copied to Supabase automatically.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```
