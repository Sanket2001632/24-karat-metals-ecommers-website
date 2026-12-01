# 24 Karat Metals storefront

24 Karat Metals is a PHP 8.3 / MySQL 8 storefront with a familiar large-marketplace shopping layout adapted to the brand: compact utility bar, department-aware search, category navigation, filter sidebar, sorting, catalogue cards, account, cart and order views. Use the `Store admin` link in the top bar or open `/admin.html` for product/category maintenance, images, stock and fulfilment workflows. The integrated purchase option is cash on delivery; online payment is intentionally out of scope for this build.

## Local setup

### Docker (recommended for local development)

Run `docker compose up --build -d`. The site will be available at `http://localhost:8080`, MySQL at `127.0.0.1:3307`, the development OTP inbox at `http://localhost:8025`, and uploaded product photos and database data persist in Docker volumes. On first startup, the database initializes from `api/schema.sql` and adds clearly marked sample products from `api/seed-demo.sql`, including 120 extra catalogue fixtures for testing search, filters, stock states, product pages and pagination. If the MySQL volume already existed, apply the added fixtures with `docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" 24karat_metals' < api/seed-demo.sql`; the inserts are safe to rerun. To stop the services while keeping data, run `docker compose down`.

In the local Compose environment, customer registration skips email verification and signs the test user in immediately. This is controlled by `APP_ENV=local` and `AUTH_EMAIL_VERIFICATION=false`; set the latter to `true` to exercise verification emails through Mailpit. The API always requires verification when `APP_ENV` is not `local`, regardless of this bypass flag. Password reset and order update messages can still be previewed in Mailpit.

To create a staff account in the running stack, run `docker compose exec web php api/setup-admin.php admin@example.com 'choose-a-long-unique-password' 'Store administrator'` and then sign in at `http://localhost:8080/admin.html`. A local development admin account has been provisioned for the current running stack. The Compose fallback credentials are for local development only; set DB_PASSWORD and MYSQL_ROOT_PASSWORD in a local `.env` file before sharing the machine or deploying.

1. Create a MySQL database/user and apply `api/schema.sql`. For an existing database, back it up and apply each unapplied SQL file in `api/migrations/` in numerical order; never reinitialize or delete the Docker volume to apply a migration. For the current Docker database, migrations 002 and 003 add rate limiting and storefront settings (migration 001 adds email OTP support).
2. Export `DB_HOST`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` in the PHP server environment (see `.env.example`). Never place database credentials in frontend files.
3. Create the first administrator from a terminal: `php api/setup-admin.php admin@example.com 'a-long-unique-password' 'Store administrator'`.
4. Serve this directory through Apache with `mod_rewrite` and PHP enabled, or configure your web server so `/api/*` is routed to `api/index.php`. The included `.htaccess` supplies the Apache rewrite.
5. Configure same-origin HTTPS before using real customer data. `GET /api/health` returns a basic health response.

The static preview can still be opened with `index.html`. It uses sample data and local storage; its demo checkout does not create a real order. The API routes currently available are:

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/health`, `/api/csrf` | Public | Health and session CSRF token |
| `GET /api/store-settings`, `/sitemap.xml`, `/robots.txt` | Public | Safe published theme, published-product sitemap and crawl directives |
| `GET /api/categories`, `/api/products` | Public | Active categories and published catalogue; supports search, category, material, price range, availability, sorting and pagination |
| `POST /api/auth/register`, `/api/auth/verify-email`, `/api/auth/otp/resend`, `/api/auth/password/forgot`, `/api/auth/password/reset`, `/api/auth/login`, `/api/auth/logout` | Public/session | Email verification, OTP password recovery and customer sessions |
| `GET /api/me`, `/api/me/cart`, `/api/me/addresses`, `/api/me/orders` | Customer | Current session, persistent cart, saved addresses and own order history |
| `PATCH /api/me` | Customer | Update the signed-in customer's name and phone |
| `PUT` or `DELETE /api/me/cart` | Customer | Save or clear the signed-in customer's cart |
| `POST /api/me/addresses`, `DELETE /api/me/addresses/{id}` | Customer | Manage only the signed-in customer's saved addresses |
| `GET /api/me/orders/{id}` | Customer | View an order and immutable line/address snapshot owned by the signed-in customer |
| `POST /api/orders` | Customer | Idempotent COD order creation with locked stock decrement and order snapshots |
| `GET /api/admin/dashboard`, `/api/admin/products`, `/api/admin/orders`, `/api/admin/orders/{id}` | Store admin | Persisted counts, catalogue, searchable order list and full order detail |
| `POST` or `PATCH /api/admin/products`, `DELETE /api/admin/products/{id}` | Store admin | Create, edit, publish, unpublish, archive or safely remove products with no order/inventory history |
| `POST /api/admin/products/{id}/images` | Store admin | Upload validated JPEG, PNG or WebP product photos |
| `GET /api/admin/products/{id}/images`, `PATCH`/`DELETE /api/admin/products/{id}/images/{image_id}` | Store admin | Preview, order and safely remove product photos |
| `GET`/`POST /api/admin/categories`, `PATCH /api/admin/categories/{id}` | Store admin | Create and activate/deactivate categories |
| `POST /api/admin/inventory` | Store admin | Audited stock adjustment with a required reason |
| `GET /api/admin/store-settings`, `PATCH /api/admin/store-settings` | Store admin | Preview-approved palette selection and publish one of three safe presets |
| `PATCH /api/admin/orders/{id}` | Store admin | Apply allowed fulfilment transitions; cancellation releases stock |

The staff interface is `admin.html` (open `/admin.html` on the configured host). It includes staff sign-in, live counts, product create/edit/publish/archive, product photo upload, categories, inventory adjustment, order search/detail and status updates. The API enforces staff roles independently of the page. Local registration skips email verification for testing; password recovery sends an email code when configured, and order placement/fulfilment updates send email notifications. In Docker, retrieve local messages from Mailpit at port 8025.

Mutating browser requests must first fetch `/api/csrf` and send its token in `X-CSRF-Token`. Admin accounts are created out of band by the CLI command; there is no public admin registration.

## BRD implementation status

The schema covers users/roles, categories, products/images, addresses, persistent carts, order snapshots, payment state, inventory movements, hashed OTP challenges, request rate limits, safe theme settings and audit logs. The local Compose stack includes MySQL, the PHP storefront/API and Mailpit for development email. The storefront reads the published database catalogue, paginates and filters it, syncs signed-in carts, supports account/profile and address management, and places COD orders through the backend. The API enforces server-side totals and stock, uses transactional order snapshots and idempotency, restricts customers to their own records, applies CSRF/session protections and records inventory and order state changes.

Payment is deliberately omitted as requested. This local build uses a placeholder flat shipping charge (₹99 below ₹1,999, free above) and zero tax; the business must approve these rules before accepting real orders. Production work also depends on approved returns/privacy/terms content, production SMTP credentials, target hosting and operations ownership, and final product images/data. Accessibility, browser, security, concurrency and end-to-end acceptance evidence remain to be recorded; a successful Docker build is not that evidence. Sample products and Mailpit are local development tools and must not be deployed as live catalogue data or customer email delivery.

See the supplied `24_Karat_Metals_PRD_TRD_Professional.pdf` for the complete requirements and business decisions.
