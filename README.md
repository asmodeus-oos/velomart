# Velomart (Nexora Market) Unified Store Bot & Web API

Unified hybrid commerce backend designed for Telegram Bot storefronts and web-connected ecommerce stores.

## Features
- **Telegram Bot Storefront**: Interactive inline catalog, category browser, live cart, multi-step checkout, and order tracker.
- **Unified SQLite DB (`node:sqlite`)**: Single source of truth for categories, products, inventory, cart, and orders.
- **Web-Ready REST API (`Express`)**: Full JSON endpoints for your future React/Next.js/Vue web store.
- **Zero Heavy Native Dependencies**: Runs on standard Node.js without build failures.

## Bot Information
- **Bot**: [@velomart_official_bot](https://t.me/velomart_official_bot)
- **Token**: Set via `BOT_TOKEN` in `.env`
- **Location**: `/home/vlad/.gemini/antigravity/scratch/velomart`

## API Endpoints (`http://localhost:3000`)
- `GET /api/categories` - List departments & categories
- `GET /api/products` - List all products or filter by category (`?category_id=1`)
- `GET /api/products/:id` - Single product details
- `GET /api/cart/:userId` - Retrieve user cart & total sum
- `POST /api/cart` - Add item to cart `{ userId, productId, quantity }`
- `DELETE /api/cart/:userId/:productId` - Remove item
- `POST /api/checkout` - Place order from web store `{ userId, shippingName, phone, address }`
- `GET /api/orders/user/:userId` - Retrieve order history

