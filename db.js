const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const dbPath = path.join(__dirname, 'velomart.sqlite');
const db = new DatabaseSync(dbPath);

function initDb() {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      icon TEXT DEFAULT '📦'
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      price_display TEXT NOT NULL,
      stock INTEGER DEFAULT 1,
      image_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS product_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      credentials TEXT NOT NULL,
      status TEXT DEFAULT 'available',
      order_id INTEGER REFERENCES orders(id),
      delivered_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS cart (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT,
      user_handle TEXT,
      total_amount REAL NOT NULL,
      total_display TEXT,
      status TEXT DEFAULT 'pending_payment',
      shipping_name TEXT,
      phone TEXT,
      payment_method TEXT,
      payment_proof TEXT,
      delivery_credentials TEXT,
      admin_note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      price REAL NOT NULL,
      price_display TEXT,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE,
      username TEXT UNIQUE,
      title TEXT DEFAULT 'Admin',
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id INTEGER PRIMARY KEY,
      balance_usd REAL DEFAULT 0.0,
      balance_egp REAL DEFAULT 0.0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      type TEXT NOT NULL,
      order_id INTEGER,
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS topup_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT,
      user_handle TEXT,
      payment_method TEXT NOT NULL,
      proof TEXT,
      amount REAL,
      currency TEXT DEFAULT 'USD',
      status TEXT DEFAULT 'awaiting_proof',
      admin_id INTEGER,
      locked_by INTEGER,
      locked_by_name TEXT,
      locked_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admin_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      admin_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL,
      msg_type TEXT DEFAULT 'text',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL,
      admin_name TEXT,
      action TEXT NOT NULL,
      target_entity TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS exchange_rate_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      base_rate REAL NOT NULL,
      markup_percent REAL NOT NULL,
      effective_rate REAL NOT NULL,
      source TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_prod_creds ON product_credentials (product_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id, status);
    CREATE INDEX IF NOT EXISTS idx_order_items ON order_items (order_id);
    CREATE INDEX IF NOT EXISTS idx_topup_user ON topup_requests (user_id, status);
    CREATE INDEX IF NOT EXISTS idx_admin_notifs ON admin_notifications (entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_products_cat ON products (category_id);
    CREATE INDEX IF NOT EXISTS idx_audit_admin ON admin_audit_logs (admin_id, action);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON admin_audit_logs (target_entity, target_id);
    CREATE INDEX IF NOT EXISTS idx_rate_hist_created ON exchange_rate_history (created_at DESC);
  `);

  try { db.exec("ALTER TABLE orders ADD COLUMN locked_by INTEGER;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN locked_by_name TEXT;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN locked_at DATETIME;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN refund_status TEXT DEFAULT 'none';"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN refund_amount REAL DEFAULT 0;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN refund_currency TEXT;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN refund_by INTEGER;"); } catch {}
  try { db.exec("ALTER TABLE orders ADD COLUMN refund_at DATETIME;"); } catch {}

  try { db.exec("ALTER TABLE products ADD COLUMN is_active INTEGER DEFAULT 1;"); } catch {}
  try { db.exec("ALTER TABLE products ADD COLUMN deleted_at DATETIME;"); } catch {}

  try { db.exec("ALTER TABLE product_credentials ADD COLUMN replaced_by INTEGER;"); } catch {}
  try { db.exec("ALTER TABLE product_credentials ADD COLUMN warranty_expires_at DATETIME;"); } catch {}

  try { db.exec("ALTER TABLE topup_requests ADD COLUMN locked_by INTEGER;"); } catch {}
  try { db.exec("ALTER TABLE topup_requests ADD COLUMN locked_by_name TEXT;"); } catch {}
  try { db.exec("ALTER TABLE topup_requests ADD COLUMN locked_at DATETIME;"); } catch {}

  // Default settings
  const getSetting = (k) => db.prepare('SELECT value FROM settings WHERE key = ?').get(k);
  const setSetting = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);

  if (!getSetting('admin_id')) setSetting('admin_id', '1197283910'); // User Dr.Mohamed
  if (!getSetting('vodafone_cash')) setSetting('vodafone_cash', '01069733992');
  if (!getSetting('instapay')) setSetting('instapay', 'mo7work1974@instapay');
  if (!getSetting('instapay_phone')) setSetting('instapay_phone', '01069733992');
  if (!getSetting('instapay_link')) setSetting('instapay_link', 'https://ipn.eg/S/mo7work1974/instapay/5Sgj75');
  if (!getSetting('instapay_qr')) setSetting('instapay_qr', path.join(__dirname, 'instapay_qr.jpg'));
  if (!getSetting('usdt_trc20')) setSetting('usdt_trc20', 'UQBPQl-j7IW5K3yYm7vu3WWANjyDd8Q2sUQvlxMAlcgxUbkb');

  // Seed admins
  const insertAdmin = db.prepare('INSERT OR IGNORE INTO admins (user_id, username, title) VALUES (?, ?, ?)');
  insertAdmin.run(1197283910, 'asmodeus_oos', 'Owner');
  insertAdmin.run(null, 'l_3z2', 'Co-Admin');

  const countCat = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  if (countCat === 0) {
    const insertCat = db.prepare('INSERT INTO categories (name, slug, icon) VALUES (?, ?, ?)');
    insertCat.run('AI & Productivity', 'ai-productivity', '🤖');
    insertCat.run('Design & Creative Tools', 'design-creative', '🎨');
    insertCat.run('Streaming & VPN Services', 'streaming-vpn', '🛡️');

    const insertProd = db.prepare('INSERT INTO products (category_id, name, description, price, price_display, stock, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)');

    // 1. AI & Productivity (0 stock)
    insertProd.run(1, 'Notion education', 'Notion Education upgrade / Unlimited workspace with AI blocks.', 2.00, '$2.00', 0, 'https://images.unsplash.com/photo-1517842645767-c639042777db?w=600');
    insertProd.run(1, 'Chatgpt PLus (12hr warrently not personal email)', 'ChatGPT Plus Account (12hr warranty, not personal email). Shared/pre-activated login.', 6.00, '300 EGP', 0, 'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=600');
    insertProd.run(1, 'Gemini Pro 12 month', 'Google Gemini Pro 12 Months full access / activation.', 3.00, '$3.00', 0, 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600');
    insertProd.run(1, 'Google ai plus', 'Google AI Plus subscription activation.', 1.25, '$1.25', 0, 'https://images.unsplash.com/photo-1573804633927-bfcbcd909acd?w=600');
    insertProd.run(1, 'Anydesk premium 1year', 'AnyDesk Premium license 1 Year valid access for remote desktop.', 1.50, '$1.50', 0, 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600');

    // 2. Design & Creative Tools (0 stock)
    insertProd.run(2, 'Canva Education', 'Canva Education lifetime team access to premium templates & fonts.', 0.20, '$0.20 (20 cent)', 0, 'https://images.unsplash.com/photo-1626785774573-4b799315345d?w=600');
    insertProd.run(2, 'Canva Pro', 'Canva Pro full account with 100M+ premium assets, brand kits & background remover.', 8.00, '$8.00', 0, 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600');
    insertProd.run(2, 'capcut 1month', 'CapCut Pro 1 Month subscription with full 4K, AI effects & cloud storage.', 3.00, '$3.00', 0, 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600');

    // 3. Streaming & VPN Services (0 stock)
    insertProd.run(3, 'Express Vpn (5 devices) per month', 'ExpressVPN 1 Month valid on 5 devices simultaneously. Ultra-fast private servers.', 2.00, '$2.00', 0, 'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=600');
    insertProd.run(3, 'Youtube premium 1month', 'YouTube Premium 1 Month. Ad-free streaming, background play & YouTube Music.', 2.00, '$2.00', 0, 'https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=600');
    insertProd.run(3, 'Crunchyroll', 'Crunchyroll Premium 1 Month. Full anime catalog, simulcasts & zero ads.', 1.25, '$1.25', 0, 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600');
  }
}

initDb();

function generateOrderCode() {
  for (let i = 0; i < 5; i++) {
    const code = 'VM-' + Math.floor(100000 + Math.random() * 900000);
    const existing = db.prepare('SELECT id FROM orders WHERE order_code = ?').get(code);
    if (!existing) return code;
  }
  return 'VM-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();
}

function generateTopupCode() {
  for (let i = 0; i < 5; i++) {
    const code = 'TOP-' + Math.floor(100000 + Math.random() * 900000);
    const existing = db.prepare('SELECT id FROM topup_requests WHERE request_code = ?').get(code);
    if (!existing) return code;
  }
  return 'TOP-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();
}

module.exports = {
  db,
  generateOrderCode,
  generateTopupCode,

  // Settings
  getSetting: (key) => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : null;
  },
  setSetting: (key, value) => {
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
  },

  // Categories & Products
  getCategories: () => db.prepare('SELECT * FROM categories ORDER BY id ASC').all(),
  
  getCategoriesWithStats: (userId = 0) => {
    return db.prepare(`
      SELECT 
        c.id, 
        c.name, 
        c.slug, 
        c.icon,
        COALESCE(SUM(p.stock), 0) AS total_stock,
        COALESCE((
          SELECT SUM(ca.quantity) 
          FROM cart ca 
          JOIN products pr ON ca.product_id = pr.id 
          WHERE pr.category_id = c.id AND ca.user_id = ?
        ), 0) AS cart_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id
      GROUP BY c.id
      ORDER BY c.id ASC
    `).all(userId);
  },

  getCategoryById: (id) => db.prepare('SELECT * FROM categories WHERE id = ?').get(id),
  getProductsByCategory: (catId) => db.prepare('SELECT * FROM products WHERE category_id = ? AND (is_active = 1 OR is_active IS NULL) AND deleted_at IS NULL').all(catId),
  getProductById: (id) => db.prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL').get(id),

  getProductsByCategoryWithStats: (catId, userId = 0) => {
    return db.prepare(`
      SELECT 
        p.*,
        COALESCE(ca.quantity, 0) AS in_cart
      FROM products p
      LEFT JOIN cart ca ON ca.product_id = p.id AND ca.user_id = ?
      WHERE p.category_id = ? AND (p.is_active = 1 OR p.is_active IS NULL) AND p.deleted_at IS NULL
      ORDER BY p.id ASC
    `).all(userId, catId);
  },

  getProductByIdWithStats: (prodId, userId = 0) => {
    return db.prepare(`
      SELECT 
        p.*,
        COALESCE(ca.quantity, 0) AS in_cart
      FROM products p
      LEFT JOIN cart ca ON ca.product_id = p.id AND ca.user_id = ?
      WHERE p.id = ? AND p.deleted_at IS NULL
    `).get(userId, prodId);
  },

  getAllProductsWithStats: (userId = 0) => {
    return db.prepare(`
      SELECT 
        p.*,
        COALESCE(ca.quantity, 0) AS in_cart
      FROM products p
      LEFT JOIN cart ca ON ca.product_id = p.id AND ca.user_id = ?
      WHERE (p.is_active = 1 OR p.is_active IS NULL) AND p.deleted_at IS NULL
      ORDER BY p.id ASC
    `).all(userId);
  },

  getPaginatedProducts: (page = 1, pageSize = 5, userId = 0) => {
    const totalCount = db.prepare('SELECT COUNT(*) as c FROM products WHERE (is_active = 1 OR is_active IS NULL) AND deleted_at IS NULL').get().c;
    const totalPages = Math.ceil(totalCount / pageSize) || 1;
    const currentPage = Math.max(1, Math.min(page, totalPages));
    const offset = (currentPage - 1) * pageSize;

    const products = db.prepare(`
      SELECT 
        p.*,
        COALESCE(ca.quantity, 0) AS in_cart
      FROM products p
      LEFT JOIN cart ca ON ca.product_id = p.id AND ca.user_id = ?
      WHERE (p.is_active = 1 OR p.is_active IS NULL) AND p.deleted_at IS NULL
      ORDER BY p.id ASC
      LIMIT ? OFFSET ?
    `).all(userId, pageSize, offset);

    return {
      products,
      totalCount,
      total: totalCount,
      totalPages,
      currentPage,
      pageSize
    };
  },

  searchProducts: (query, userId = 0) => {
    const term = `%${query.trim().toLowerCase()}%`;
    return db.prepare(`
      SELECT 
        p.*,
        COALESCE(ca.quantity, 0) AS in_cart
      FROM products p
      LEFT JOIN cart ca ON ca.product_id = p.id AND ca.user_id = ?
      WHERE (LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ?)
        AND (p.is_active = 1 OR p.is_active IS NULL) 
        AND p.deleted_at IS NULL
      ORDER BY p.id ASC
    `).all(userId, term, term);
  },

  // Audit Log Engine
  recordAuditLog: ({ adminId, adminName, action, targetEntity, targetId, details = null, ipAddress = null }) => {
    try {
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, admin_name, action, target_entity, target_id, details, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(adminId, adminName || null, action, targetEntity, String(targetId), typeof details === 'object' ? JSON.stringify(details) : details, ipAddress);
    } catch (err) {
      console.error('[AuditLog Error]', err);
    }
  },

  getAuditLogs: (limit = 50) => {
    return db.prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT ?').all(limit);
  },

  recordRateHistory: (baseRate, markupPercent, effectiveRate, source = '') => {
    try {
      db.prepare(`
        INSERT INTO exchange_rate_history (base_rate, markup_percent, effective_rate, source)
        VALUES (?, ?, ?, ?)
      `).run(baseRate, markupPercent, effectiveRate, source);
    } catch (err) {
      console.error('[RateHistory Error]', err);
    }
  },

  getRateHistory: (limit = 10) => {
    return db.prepare('SELECT * FROM exchange_rate_history ORDER BY id DESC LIMIT ?').all(limit);
  },

  // Admin Product Management (Full CRUD)
  getAdminProducts: () => {
    return db.prepare(`
      SELECT 
        p.*, 
        c.name as category_name, 
        c.icon as category_icon,
        (SELECT COUNT(*) FROM product_credentials pc WHERE pc.product_id = p.id AND pc.status = 'available') as available_creds,
        (SELECT COUNT(*) FROM product_credentials pc WHERE pc.product_id = p.id AND pc.status = 'delivered') as delivered_creds
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id
      ORDER BY (p.deleted_at IS NOT NULL) ASC, c.id ASC, p.id ASC
    `).all();
  },

  addProduct: ({ name, categoryId, description, price, priceDisplay, stock = 0, imageUrl = null, adminId = 0, adminName = '' }) => {
    const info = db.prepare(`
      INSERT INTO products (name, category_id, description, price, price_display, stock, image_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(name, Number(categoryId), description || '', Number(price), priceDisplay || `$${Number(price).toFixed(2)}`, Number(stock), imageUrl);
    const prodId = Number(info.lastInsertRowid);
    if (adminId) {
      module.exports.recordAuditLog({ adminId, adminName, action: 'PRODUCT_CREATE', targetEntity: 'product', targetId: prodId, details: { name, price, stock } });
    }
    return module.exports.getProductById(prodId);
  },

  updateProduct: (id, updates, adminId = 0, adminName = '') => {
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(updates)) {
      if (['name', 'category_id', 'description', 'price', 'price_display', 'stock', 'image_url', 'is_active'].includes(k)) {
        fields.push(`${k} = ?`);
        values.push(v);
      }
    }
    if (fields.length === 0) return null;
    values.push(id);
    db.prepare(`UPDATE products SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    if (adminId) {
      module.exports.recordAuditLog({ adminId, adminName, action: 'PRODUCT_UPDATE', targetEntity: 'product', targetId: id, details: updates });
    }
    return module.exports.getProductById(id);
  },

  archiveProduct: (id, adminId = 0, adminName = '') => {
    db.prepare("UPDATE products SET is_active = 0, deleted_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    if (adminId) {
      module.exports.recordAuditLog({ adminId, adminName, action: 'PRODUCT_ARCHIVE', targetEntity: 'product', targetId: id });
    }
  },

  restoreProduct: (id, adminId = 0, adminName = '') => {
    db.prepare("UPDATE products SET is_active = 1, deleted_at = NULL WHERE id = ?").run(id);
    if (adminId) {
      module.exports.recordAuditLog({ adminId, adminName, action: 'PRODUCT_RESTORE', targetEntity: 'product', targetId: id });
    }
  },

  // User Receipt Dossier Hub
  getUserReceiptDossier: (userId) => {
    const wallet = module.exports.getWallet(userId);
    const orders = db.prepare(`
      SELECT id, order_code, total_display, status, payment_method, payment_proof, delivery_credentials, created_at
      FROM orders 
      WHERE user_id = ? 
      ORDER BY id DESC
    `).all(userId);
    const topups = db.prepare(`
      SELECT id, request_code, amount, currency, payment_method, proof, status, created_at
      FROM topup_requests
      WHERE user_id = ?
      ORDER BY id DESC
    `).all(userId);
    return {
      userId,
      wallet,
      totalOrders: orders.length,
      totalTopups: topups.length,
      orders,
      topups
    };
  },

  // Warranty Credential Replacement
  issueCredentialReplacement: (orderId, oldCredId = null, adminId = 0, adminName = '') => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      if (!order) {
        db.exec('ROLLBACK');
        return { error: 'Order not found' };
      }
      const item = db.prepare('SELECT * FROM order_items WHERE order_id = ? LIMIT 1').get(orderId);
      if (!item) {
        db.exec('ROLLBACK');
        return { error: 'No items in order' };
      }

      // Check available replacement credential
      const newCred = db.prepare("SELECT * FROM product_credentials WHERE product_id = ? AND status = 'available' LIMIT 1").get(item.product_id);
      if (!newCred) {
        db.exec('ROLLBACK');
        return { error: 'out_of_stock', message: 'No available replacement credentials in pool' };
      }

      // Revoke old credential if exists
      if (oldCredId) {
        db.prepare("UPDATE product_credentials SET status = 'revoked', replaced_by = ? WHERE id = ?").run(newCred.id, oldCredId);
      } else {
        db.prepare("UPDATE product_credentials SET status = 'revoked', replaced_by = ? WHERE order_id = ? AND status = 'delivered' LIMIT 1").run(newCred.id, orderId);
      }

      // Deliver new credential
      db.prepare("UPDATE product_credentials SET status = 'delivered', order_id = ?, delivered_at = CURRENT_TIMESTAMP WHERE id = ?").run(orderId, newCred.id);

      const replacementText = `📦 Item: ${item.product_name}\n${newCred.credentials}`;
      db.prepare("UPDATE orders SET delivery_credentials = ?, admin_note = 'Warranty replacement issued' WHERE id = ?").run(replacementText, orderId);

      db.exec('COMMIT');

      if (adminId) {
        module.exports.recordAuditLog({ adminId, adminName, action: 'WARRANTY_REPLACEMENT', targetEntity: 'order', targetId: orderId, details: { newCredId: newCred.id } });
      }

      return {
        success: true,
        order,
        item,
        newCredentials: newCred.credentials,
        credentialsText: replacementText
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  searchCredentials: (term) => {
    const like = `%${term.trim()}%`;
    return db.prepare(`
      SELECT pc.*, p.name as product_name, o.order_code, o.user_id, o.user_name, o.user_handle
      FROM product_credentials pc
      JOIN products p ON pc.product_id = p.id
      LEFT JOIN orders o ON pc.order_id = o.id
      WHERE pc.credentials LIKE ?
      ORDER BY pc.id DESC
      LIMIT 30
    `).all(like);
  },

  backupDatabase: () => {
    const fs = require('node:fs');
    const backupDir = path.join(__dirname, 'backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    
    // Checkpoint WAL
    try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}

    const now = new Date();
    const dateStr = now.toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `velomart_${dateStr}.sqlite`);
    fs.copyFileSync(dbPath, backupPath);
    return backupPath;
  },

  getAllProducts: () => {
    return db.prepare(`
      SELECT p.*, c.name as category_name, c.icon as category_icon 
      FROM products p 
      JOIN categories c ON p.category_id = c.id
      ORDER BY c.id ASC, p.id ASC
    `).all();
  },

  setProductStock: (prodId, stock) => {
    db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(stock, prodId);
  },

  // Cart
  addToCart: (userId, productId, qty = 1) => {
    const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
    const prod = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId);
    if (!prod || prod.stock < 1) return;

    const existing = db.prepare('SELECT * FROM cart WHERE user_id = ? AND product_id = ?').get(userId, productId);
    if (existing) {
      const newQty = Math.min(prod.stock, existing.quantity + safeQty);
      if (newQty > 0) {
        db.prepare('UPDATE cart SET quantity = ? WHERE id = ?').run(newQty, existing.id);
      }
    } else {
      const newQty = Math.min(prod.stock, safeQty);
      if (newQty > 0) {
        db.prepare('INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)').run(userId, productId, newQty);
      }
    }
  },

  getCart: (userId) => {
    return db.prepare(`
      SELECT c.id as cart_id, c.quantity, p.id as product_id, p.name, p.price, p.price_display, p.stock, (c.quantity * p.price) as subtotal
      FROM cart c
      JOIN products p ON c.product_id = p.id
      WHERE c.user_id = ?
    `).all(userId);
  },

  clearCart: (userId) => db.prepare('DELETE FROM cart WHERE user_id = ?').run(userId),
  removeFromCart: (userId, productId) => db.prepare('DELETE FROM cart WHERE user_id = ? AND product_id = ?').run(userId, productId),

  // Orders
  createOrder: ({ userId, userName, userHandle, paymentMethod }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const items = db.prepare(`
        SELECT c.quantity, p.id as product_id, p.name, p.price, p.price_display, p.stock
        FROM cart c
        JOIN products p ON c.product_id = p.id
        WHERE c.user_id = ?
      `).all(userId);

      if (items.length === 0) {
        db.exec('ROLLBACK');
        return null;
      }

      // Validate stock availability
      for (const item of items) {
        const prod = db.prepare('SELECT stock FROM products WHERE id = ?').get(item.product_id);
        if (!prod || prod.stock < item.quantity) {
          db.exec('ROLLBACK');
          return null;
        }
      }

      let totalUsd = 0;
      let totalEgp = 0;

      for (const item of items) {
        const egpMatch = item.price_display ? item.price_display.match(/(\d+(?:\.\d+)?)\s*EGP/i) : null;
        if (egpMatch) {
          totalEgp += Number(egpMatch[1]) * item.quantity;
        } else {
          totalUsd += item.price * item.quantity;
        }
      }

      const cur = require('./currency');
      let finalTotalDisplay = '';
      if (paymentMethod === 'Vodafone Cash' || paymentMethod === 'InstaPay') {
        const convertedEgp = totalEgp + (totalUsd > 0 ? Math.round(cur.usdToEgp(totalUsd)) : 0);
        finalTotalDisplay = `${convertedEgp} EGP` + (totalUsd > 0 ? ` (~$${totalUsd.toFixed(2)})` : '');
      } else if (paymentMethod && paymentMethod.includes('USDT')) {
        const convertedUsd = totalUsd + (totalEgp > 0 ? cur.egpToUsd(totalEgp) : 0);
        finalTotalDisplay = `$${convertedUsd.toFixed(2)} USDT` + (totalEgp > 0 ? ` (~${totalEgp} EGP)` : '');
      } else {
        let totalDisplay = [];
        if (totalUsd > 0) totalDisplay.push(`$${totalUsd.toFixed(2)}`);
        if (totalEgp > 0) totalDisplay.push(`${totalEgp} EGP`);
        finalTotalDisplay = totalDisplay.length > 0 ? totalDisplay.join(' + ') : '$0.00';
      }

      const orderCode = generateOrderCode();

      const insertOrder = db.prepare(`
        INSERT INTO orders (order_code, user_id, user_name, user_handle, total_amount, total_display, status, payment_method)
        VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?)
      `);

      const info = insertOrder.run(orderCode, userId, userName || '', userHandle || '', totalUsd, finalTotalDisplay, paymentMethod || 'Vodafone Cash');
      const orderId = Number(info.lastInsertRowid);

      const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, product_name, price, price_display, quantity) VALUES (?, ?, ?, ?, ?, ?)');
      for (const item of items) {
        insertItem.run(orderId, item.product_id, item.name, item.price, item.price_display, item.quantity);
        db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?').run(item.quantity, item.product_id);
      }

      db.prepare('DELETE FROM cart WHERE user_id = ?').run(userId);
      db.exec('COMMIT');

      return {
        id: orderId,
        orderCode,
        total: totalUsd,
        totalDisplay: finalTotalDisplay,
        paymentMethod,
        items
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  attachPaymentProof: (orderId, proofText) => {
    const existing = db.prepare('SELECT payment_proof FROM orders WHERE id = ?').get(orderId);
    let combinedProof = proofText;
    if (existing && existing.payment_proof && existing.payment_proof !== proofText) {
      combinedProof = `${existing.payment_proof}\n${proofText}`;
    }
    db.prepare("UPDATE orders SET payment_proof = ?, status = 'awaiting_approval' WHERE id = ?").run(combinedProof, orderId);
  },

  // Auto-fulfill order using preloaded product_credentials
  autoFulfillOrder: (orderId) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      if (!order || order.status === 'completed' || order.status === 'rejected') {
        db.exec('ROLLBACK');
        return null;
      }

      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      const deliveredItems = [];

      for (const item of items) {
        for (let q = 0; q < item.quantity; q++) {
          const cred = db.prepare("SELECT * FROM product_credentials WHERE product_id = ? AND status = 'available' LIMIT 1").get(item.product_id);
          if (cred) {
            db.prepare("UPDATE product_credentials SET status = 'delivered', order_id = ?, delivered_at = CURRENT_TIMESTAMP WHERE id = ?").run(orderId, cred.id);
            deliveredItems.push({
              product_name: item.product_name,
              credentials: cred.credentials
            });
          }
        }
      }

      const totalRequired = items.reduce((sum, i) => sum + i.quantity, 0);
      if (deliveredItems.length < totalRequired) {
        // Incomplete stock in credentials pool - abort auto-fulfillment, defer to admin manual entry
        db.exec('ROLLBACK');
        return null;
      }

      let credentialsText = '';
      for (const d of deliveredItems) {
        credentialsText += `📦 Item: ${d.product_name}\n${d.credentials}\n\n`;
      }
      credentialsText = credentialsText.trim();

      db.prepare("UPDATE orders SET status = 'completed', delivery_credentials = ?, admin_note = 'Auto-fulfilled from stock' WHERE id = ?").run(credentialsText, orderId);
      db.exec('COMMIT');

      return {
        ...order,
        status: 'completed',
        delivery_credentials: credentialsText,
        items
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  approveAndDeliverOrder: (orderId, credentials, adminNote = 'Manual delivery') => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      if (!order || order.status === 'completed' || order.status === 'rejected') {
        db.exec('ROLLBACK');
        return null;
      }

      db.prepare("UPDATE orders SET status = 'completed', delivery_credentials = ?, admin_note = ? WHERE id = ?").run(credentials, adminNote, orderId);
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      db.exec('COMMIT');
      return { ...order, status: 'completed', delivery_credentials: credentials, items };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  rejectOrder: (orderId, reason = 'Payment not verified') => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      if (!order || order.status === 'rejected') {
        db.exec('ROLLBACK');
        return null;
      }

      db.prepare("UPDATE orders SET status = 'rejected', admin_note = ? WHERE id = ?").run(reason, orderId);
      
      // Restock items
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      for (const item of items) {
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(item.quantity, item.product_id);
        // Re-enable credentials if any were reserved
        db.prepare("UPDATE product_credentials SET status = 'available', order_id = NULL WHERE order_id = ?").run(orderId);
      }

      db.exec('COMMIT');
      return order;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  // Manual admin refund approval (User contacts support, admin runs /refund)
  refundOrder: (orderIdentifier, adminId, reason = 'Support approved refund') => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const isNum = !isNaN(Number(orderIdentifier));
      const order = db.prepare(isNum ? 'SELECT * FROM orders WHERE id = ?' : 'SELECT * FROM orders WHERE order_code = ?').get(orderIdentifier);
      if (!order) {
        db.exec('ROLLBACK');
        return { error: 'not_found' };
      }
      if (order.status === 'refunded') {
        db.exec('ROLLBACK');
        return { error: 'already_refunded' };
      }

      // Check if wallet debits exist
      const txs = db.prepare("SELECT * FROM wallet_transactions WHERE order_id = ? AND type = 'purchase'").all(order.id);
      let refundedUsd = 0;
      let refundedEgp = 0;

      if (txs.length > 0) {
        for (const tx of txs) {
          const amt = Math.abs(tx.amount);
          if (tx.currency === 'EGP') {
            db.prepare('UPDATE wallets SET balance_egp = ROUND(balance_egp + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(amt, order.user_id);
            refundedEgp += amt;
          } else {
            db.prepare('UPDATE wallets SET balance_usd = ROUND(balance_usd + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(amt, order.user_id);
            refundedUsd += amt;
          }
          db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, ?, 'refund', ?, ?)")
            .run(order.user_id, amt, tx.currency, order.id, `Manual refund by admin ${adminId || ''}: ${reason}`);
        }
      } else {
        // Fallback to order total amount
        const egpMatch = order.total_display ? order.total_display.match(/(\d+(?:\.\d+)?)\s*EGP/i) : null;
        if (egpMatch) {
          const amt = Number(egpMatch[1]);
          db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(order.user_id);
          db.prepare('UPDATE wallets SET balance_egp = ROUND(balance_egp + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(amt, order.user_id);
          db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'EGP', 'refund', ?, ?)")
            .run(order.user_id, amt, order.id, `Manual refund by admin ${adminId || ''}: ${reason}`);
          refundedEgp += amt;
        } else if (order.total_amount > 0) {
          const amt = order.total_amount;
          db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(order.user_id);
          db.prepare('UPDATE wallets SET balance_usd = ROUND(balance_usd + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(amt, order.user_id);
          db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'USD', 'refund', ?, ?)")
            .run(order.user_id, amt, order.id, `Manual refund by admin ${adminId || ''}: ${reason}`);
          refundedUsd += amt;
        }
      }

      const refundAmt = refundedEgp > 0 ? refundedEgp : refundedUsd;
      const refundCurr = refundedEgp > 0 ? 'EGP' : 'USD';
      db.prepare(`
        UPDATE orders 
        SET status = 'refunded', 
            refund_status = 'approved',
            refund_amount = ?,
            refund_currency = ?,
            refund_by = ?,
            refund_at = CURRENT_TIMESTAMP,
            admin_note = ? 
        WHERE id = ?
      `).run(refundAmt, refundCurr, adminId, `Refunded by admin ${adminId || ''}: ${reason}`, order.id);

      db.exec('COMMIT');
      const updatedWallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(order.user_id);

      if (adminId) {
        module.exports.recordAuditLog({
          adminId,
          adminName: `@admin_${adminId}`,
          action: 'REFUND_ORDER',
          targetEntity: 'order',
          targetId: order.id,
          details: { refundAmount: refundAmt, refundCurrency: refundCurr, reason }
        });
      }

      return {
        success: true,
        order,
        refundAmount: refundAmt,
        refundCurrency: refundCurr,
        refundedUsd,
        refundedEgp,
        wallet: updatedWallet
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  purgeAllOrders: () => {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.prepare('DELETE FROM order_items').run();
    db.prepare('DELETE FROM orders').run();
    db.prepare("UPDATE product_credentials SET status = 'available', order_id = NULL, delivered_at = NULL").run();
    db.exec('PRAGMA foreign_keys = ON;');
    const prods = db.prepare('SELECT id FROM products').all();
    for (const p of prods) {
      const c = db.prepare("SELECT COUNT(*) as c FROM product_credentials WHERE product_id = ? AND status = 'available'").get(p.id).c;
      db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(c, p.id);
    }
  },

  cleanupExpiredOrders: (expireMinutes = 60) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const expired = db.prepare(`
        SELECT * FROM orders 
        WHERE status = 'pending_payment' 
        AND datetime(created_at, '+' || ? || ' minutes') < datetime('now')
      `).all(expireMinutes);

      for (const o of expired) {
        db.prepare("UPDATE orders SET status = 'rejected', admin_note = 'Auto-expired unpaid order' WHERE id = ?").run(o.id);
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id);
        for (const item of items) {
          db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(item.quantity, item.product_id);
        }
      }
      db.exec('COMMIT');
      return expired.length;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  addCredentials: (productId, credList) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const insertCred = db.prepare("INSERT INTO product_credentials (product_id, credentials, status) VALUES (?, ?, 'available')");
      for (const c of credList) {
        if (c && c.trim()) insertCred.run(productId, c.trim());
      }
      const count = db.prepare("SELECT COUNT(*) as c FROM product_credentials WHERE product_id = ? AND status = 'available'").get(productId).c;
      db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(count, productId);
      db.exec('COMMIT');
      return count;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  getCredentialsStock: () => {
    return db.prepare(`
      SELECT p.id, p.name, p.price_display, p.stock,
             (SELECT COUNT(*) FROM product_credentials WHERE product_id = p.id AND status = 'available') as available_creds,
             (SELECT COUNT(*) FROM product_credentials WHERE product_id = p.id AND status = 'delivered') as delivered_creds
      FROM products p
      ORDER BY p.id ASC
    `).all();
  },

  getUserOrders: (userId) => {
    return db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 10').all(userId);
  },

  getPendingOrders: () => {
    return db.prepare("SELECT * FROM orders WHERE status = 'awaiting_approval' OR status = 'pending_payment' ORDER BY id DESC").all();
  },

  getOrderDetails: (orderId) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return null;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
    return { ...order, items };
  },

  getStoreStats: () => {
    const totalOrders = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
    const completedOrders = db.prepare("SELECT COUNT(*) as c FROM orders WHERE status = 'completed'").get().c;
    const pendingOrders = db.prepare("SELECT COUNT(*) as c FROM orders WHERE status = 'awaiting_approval'").get().c;
    const productsInStock = db.prepare('SELECT SUM(stock) as s FROM products').get().s || 0;
    return { totalOrders, completedOrders, pendingOrders, productsInStock };
  },

  getAdmins: () => db.prepare('SELECT * FROM admins ORDER BY id ASC').all(),
  
  isAdminUser: (userId, username) => {
    if (!userId) return false;
    const byId = db.prepare('SELECT * FROM admins WHERE user_id = ?').get(userId);
    if (byId) return true;

    const cleanUser = username ? username.replace('@', '').toLowerCase() : null;
    if (!cleanUser) return false;

    const byUser = db.prepare('SELECT * FROM admins WHERE LOWER(username) = ?').get(cleanUser);
    if (byUser) {
      if (!byUser.user_id) {
        // First-time binding of preconfigured admin username to Telegram ID
        db.prepare('UPDATE admins SET user_id = ? WHERE id = ?').run(userId, byUser.id);
        return true;
      }
      return Number(byUser.user_id) === Number(userId);
    }
    return false;
  },

  getAllAdminIds: () => {
    const list = db.prepare('SELECT user_id FROM admins WHERE user_id IS NOT NULL').all();
    const ids = new Set(list.map(a => Number(a.user_id)));
    const primary = db.prepare("SELECT value FROM settings WHERE key = 'admin_id'").get();
    if (primary) ids.add(Number(primary.value));
    return Array.from(ids);
  },

  addAdmin: (username, userId = null, title = 'Co-Admin') => {
    const clean = username ? username.replace('@', '').toLowerCase() : null;
    db.prepare('INSERT OR REPLACE INTO admins (user_id, username, title) VALUES (?, ?, ?)').run(userId, clean, title);
  },

  // Wallet system
  getWallet: (userId) => {
    let w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
    if (!w) {
      db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(userId);
      w = { user_id: userId, balance_usd: 0.0, balance_egp: 0.0 };
    }
    return w;
  },

  creditWallet: ({ userId, amount, currency = 'USD', note = 'Wallet recharge', adminId = null, orderId = null }) => {
    const curr = currency.toUpperCase() === 'EGP' ? 'EGP' : 'USD';
    const num = Math.abs(Number(amount));
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(userId);
      if (curr === 'EGP') {
        db.prepare('UPDATE wallets SET balance_egp = balance_egp + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(num, userId);
      } else {
        db.prepare('UPDATE wallets SET balance_usd = balance_usd + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(num, userId);
      }

      db.prepare(`
        INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note)
        VALUES (?, ?, ?, 'deposit', ?, ?)
      `).run(userId, num, curr, orderId, note + (adminId ? ` (by admin ${adminId})` : ''));

      const updated = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
      db.exec('COMMIT');
      return updated;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  debitWallet: ({ userId, amount, currency = 'USD', note = 'Wallet purchase', orderId = null }) => {
    const curr = currency.toUpperCase() === 'EGP' ? 'EGP' : 'USD';
    const num = Math.abs(Number(amount));
    db.exec('BEGIN IMMEDIATE');
    try {
      const w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
      if (!w) {
        db.exec('ROLLBACK');
        return false;
      }

      if (curr === 'EGP') {
        if (w.balance_egp < num) {
          db.exec('ROLLBACK');
          return false;
        }
        db.prepare('UPDATE wallets SET balance_egp = balance_egp - ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(num, userId);
      } else {
        if (w.balance_usd < num) {
          db.exec('ROLLBACK');
          return false;
        }
        db.prepare('UPDATE wallets SET balance_usd = balance_usd - ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(num, userId);
      }

      db.prepare(`
        INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note)
        VALUES (?, ?, ?, 'purchase', ?, ?)
      `).run(userId, -num, curr, orderId, note);

      db.exec('COMMIT');
      return true;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  createTopupRequest: ({ userId, userName, userHandle, paymentMethod }) => {
    const requestCode = generateTopupCode();
    const curr = paymentMethod.includes('USDT') ? 'USD' : 'EGP';
    const stmt = db.prepare(`
      INSERT INTO topup_requests (request_code, user_id, user_name, user_handle, payment_method, currency, status)
      VALUES (?, ?, ?, ?, ?, ?, 'awaiting_proof')
    `);
    const info = stmt.run(requestCode, userId, userName || '', userHandle || '', paymentMethod, curr);
    return {
      id: Number(info.lastInsertRowid),
      requestCode,
      paymentMethod,
      currency: curr
    };
  },

  attachTopupProof: (requestId, proofText) => {
    db.prepare("UPDATE topup_requests SET proof = ?, status = 'awaiting_approval' WHERE id = ?").run(proofText, requestId);
  },

  getTopupRequest: (requestId) => {
    return db.prepare('SELECT * FROM topup_requests WHERE id = ?').get(requestId);
  },

  getPendingTopups: () => {
    return db.prepare("SELECT * FROM topup_requests WHERE status = 'awaiting_approval' ORDER BY id DESC").all();
  },

  approveTopup: ({ requestId, amount, currency, adminId }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const req = db.prepare('SELECT * FROM topup_requests WHERE id = ?').get(requestId);
      if (!req || req.status === 'approved' || req.status === 'rejected') {
        db.exec('ROLLBACK');
        return null;
      }

      const curr = (currency || req.currency || 'USD').toUpperCase();
      const num = Number(amount);
      if (isNaN(num) || num <= 0) {
        db.exec('ROLLBACK');
        return null;
      }
      const cleanNum = Math.round(num * 100) / 100;

      db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(req.user_id);
      if (curr === 'EGP') {
        db.prepare('UPDATE wallets SET balance_egp = ROUND(balance_egp + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(cleanNum, req.user_id);
      } else {
        db.prepare('UPDATE wallets SET balance_usd = ROUND(balance_usd + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(cleanNum, req.user_id);
      }

      db.prepare(`
        INSERT INTO wallet_transactions (user_id, amount, currency, type, note)
        VALUES (?, ?, ?, 'deposit', ?)
      `).run(req.user_id, cleanNum, curr, `Top-up ${req.request_code} approved by admin ${adminId || ''}`);

      db.prepare("UPDATE topup_requests SET status = 'approved', amount = ?, currency = ?, admin_id = ? WHERE id = ?").run(cleanNum, curr, adminId || null, requestId);

      const wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(req.user_id);
      db.exec('COMMIT');

      return {
        ...req,
        status: 'approved',
        amount: num,
        currency: curr,
        wallet
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  rejectTopup: (requestId, adminId, reason = 'Proof rejected') => {
    const req = db.prepare('SELECT * FROM topup_requests WHERE id = ?').get(requestId);
    if (!req || req.status === 'approved' || req.status === 'rejected') return null;
    db.prepare("UPDATE topup_requests SET status = 'rejected', admin_id = ? WHERE id = ?").run(adminId || null, requestId);
    return req;
  },

  getWalletTransactions: (userId, limit = 10) => {
    return db.prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit);
  },

  // Instant Checkout via Wallet
  createWalletOrder: ({ userId, userName, userHandle }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const items = db.prepare(`
        SELECT c.quantity, p.id as product_id, p.name, p.price, p.price_display, p.stock
        FROM cart c
        JOIN products p ON c.product_id = p.id
        WHERE c.user_id = ?
      `).all(userId);

      if (items.length === 0) {
        db.exec('ROLLBACK');
        return { success: false, reason: 'empty_cart' };
      }

      // Check stock
      for (const item of items) {
        if (item.stock < item.quantity) {
          db.exec('ROLLBACK');
          return { success: false, reason: 'out_of_stock', item: item.name };
        }
      }

      let requiredUsd = 0;
      let requiredEgp = 0;

      for (const item of items) {
        const egpMatch = item.price_display ? item.price_display.match(/(\d+(?:\.\d+)?)\s*EGP/i) : null;
        if (egpMatch) {
          requiredEgp += Number(egpMatch[1]) * item.quantity;
        } else {
          requiredUsd += item.price * item.quantity;
        }
      }

      let w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
      if (!w) {
        db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(userId);
        w = { user_id: userId, balance_usd: 0.0, balance_egp: 0.0 };
      }

      const cur = require('./currency');
      let payUsd = 0;
      let payEgp = 0;

      if (requiredUsd > 0) {
        if (w.balance_usd >= requiredUsd) {
          payUsd = requiredUsd;
        } else {
          payUsd = w.balance_usd;
          const shortfallUsd = requiredUsd - payUsd;
          payEgp = Math.round(cur.usdToEgp(shortfallUsd));
        }
      }
      if (requiredEgp > 0) {
        payEgp += requiredEgp;
      }

      if (w.balance_usd < payUsd || w.balance_egp < payEgp) {
        db.exec('ROLLBACK');
        return {
          success: false,
          reason: 'insufficient_balance',
          requiredUsd,
          requiredEgp,
          balanceUsd: w.balance_usd,
          balanceEgp: w.balance_egp
        };
      }

      // Deduct balance
      if (payUsd > 0) {
        db.prepare('UPDATE wallets SET balance_usd = ROUND(balance_usd - ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(payUsd, userId);
      }
      if (payEgp > 0) {
        db.prepare('UPDATE wallets SET balance_egp = ROUND(balance_egp - ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(payEgp, userId);
      }

      const totalDisplay = [];
      if (payUsd > 0) totalDisplay.push(`$${payUsd.toFixed(2)}`);
      if (payEgp > 0) totalDisplay.push(`${payEgp} EGP`);
      const finalTotalDisplay = totalDisplay.length > 0 ? totalDisplay.join(' + ') : '$0.00';

      const orderCode = generateOrderCode();

      const info = db.prepare(`
        INSERT INTO orders (order_code, user_id, user_name, user_handle, total_amount, total_display, status, payment_method, admin_note)
        VALUES (?, ?, ?, ?, ?, ?, 'completed', 'Wallet Balance', 'Paid instantly via Bot Wallet')
      `).run(orderCode, userId, userName || '', userHandle || '', payUsd, finalTotalDisplay);

      const orderId = Number(info.lastInsertRowid);

      // Record transaction
      if (payUsd > 0) {
        db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'USD', 'purchase', ?, ?)")
          .run(userId, -payUsd, orderId, `Order ${orderCode}`);
      }
      if (payEgp > 0) {
        db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'EGP', 'purchase', ?, ?)")
          .run(userId, -payEgp, orderId, `Order ${orderCode}`);
      }

      // Insert items and decrease stock
      const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, product_name, price, price_display, quantity) VALUES (?, ?, ?, ?, ?, ?)');
      for (const item of items) {
        insertItem.run(orderId, item.product_id, item.name, item.price, item.price_display, item.quantity);
        db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?').run(item.quantity, item.product_id);
      }

      // Pull credentials
      const deliveredItems = [];
      for (const item of items) {
        for (let q = 0; q < item.quantity; q++) {
          const cred = db.prepare("SELECT * FROM product_credentials WHERE product_id = ? AND status = 'available' LIMIT 1").get(item.product_id);
          if (cred) {
            db.prepare("UPDATE product_credentials SET status = 'delivered', order_id = ?, delivered_at = CURRENT_TIMESTAMP WHERE id = ?").run(orderId, cred.id);
            deliveredItems.push({
              product_name: item.name,
              credentials: cred.credentials
            });
          }
        }
      }

      let credentialsText = '';
      if (deliveredItems.length > 0) {
        for (const d of deliveredItems) {
          credentialsText += `📦 Item: ${d.product_name}\n${d.credentials}\n\n`;
        }
        credentialsText = credentialsText.trim();
        db.prepare('UPDATE orders SET delivery_credentials = ? WHERE id = ?').run(credentialsText, orderId);
      }

      db.prepare('DELETE FROM cart WHERE user_id = ?').run(userId);
      db.exec('COMMIT');

      const updatedWallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);

      return {
        success: true,
        order: {
          id: orderId,
          orderCode,
          totalDisplay: finalTotalDisplay,
          items
        },
        deliveryCredentials: credentialsText,
        wallet: updatedWallet
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  // Direct 1-Click Pay Now Orders (Bypassing Cart)
  createDirectOrder: ({ userId, userName, userHandle, productId, paymentMethod }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const p = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      if (!p || p.stock < 1) {
        db.exec('ROLLBACK');
        return null;
      }

      let totalUsd = 0;
      let totalEgp = 0;
      const egpMatch = p.price_display ? p.price_display.match(/(\d+(?:\.\d+)?)\s*EGP/i) : null;
      if (egpMatch) {
        totalEgp = Number(egpMatch[1]);
      } else {
        totalUsd = p.price;
      }

      const cur = require('./currency');
      let finalTotalDisplay = '';
      if (paymentMethod === 'Vodafone Cash' || paymentMethod === 'InstaPay') {
        const convertedEgp = totalEgp + (totalUsd > 0 ? Math.round(cur.usdToEgp(totalUsd)) : 0);
        finalTotalDisplay = `${convertedEgp} EGP` + (totalUsd > 0 ? ` (~$${totalUsd.toFixed(2)})` : '');
      } else if (paymentMethod && paymentMethod.includes('USDT')) {
        const convertedUsd = totalUsd + (totalEgp > 0 ? cur.egpToUsd(totalEgp) : 0);
        finalTotalDisplay = `$${convertedUsd.toFixed(2)} USDT` + (totalEgp > 0 ? ` (~${totalEgp} EGP)` : '');
      } else {
        let totalDisplay = [];
        if (totalUsd > 0) totalDisplay.push(`$${totalUsd.toFixed(2)}`);
        if (totalEgp > 0) totalDisplay.push(`${totalEgp} EGP`);
        finalTotalDisplay = totalDisplay.length > 0 ? totalDisplay.join(' + ') : '$0.00';
      }

      const orderCode = generateOrderCode();

      const info = db.prepare(`
        INSERT INTO orders (order_code, user_id, user_name, user_handle, total_amount, total_display, status, payment_method)
        VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?)
      `).run(orderCode, userId, userName || '', userHandle || '', totalUsd, finalTotalDisplay, paymentMethod || 'Vodafone Cash');

      const orderId = Number(info.lastInsertRowid);
      db.prepare('INSERT INTO order_items (order_id, product_id, product_name, price, price_display, quantity) VALUES (?, ?, ?, ?, ?, 1)')
        .run(orderId, p.id, p.name, p.price, p.price_display);
      db.prepare('UPDATE products SET stock = MAX(0, stock - 1) WHERE id = ?').run(p.id);

      db.exec('COMMIT');
      return {
        id: orderId,
        orderCode,
        total: totalUsd,
        totalDisplay: finalTotalDisplay,
        paymentMethod,
        items: [{ product_id: p.id, product_name: p.name, price_display: p.price_display, quantity: 1 }]
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  createDirectWalletOrder: ({ userId, userName, userHandle, productId }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const p = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      if (!p || p.stock < 1) {
        db.exec('ROLLBACK');
        return { success: false, reason: 'out_of_stock', item: p?.name || 'Item' };
      }

      let requiredUsd = 0;
      let requiredEgp = 0;
      const egpMatch = p.price_display ? p.price_display.match(/(\d+(?:\.\d+)?)\s*EGP/i) : null;
      if (egpMatch) {
        requiredEgp = Number(egpMatch[1]);
      } else {
        requiredUsd = p.price;
      }

      let w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
      if (!w) {
        db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance_usd, balance_egp) VALUES (?, 0.0, 0.0)').run(userId);
        w = { user_id: userId, balance_usd: 0.0, balance_egp: 0.0 };
      }

      const cur = require('./currency');
      let payUsd = 0;
      let payEgp = 0;

      if (requiredUsd > 0) {
        if (w.balance_usd >= requiredUsd) {
          payUsd = requiredUsd;
        } else {
          payUsd = w.balance_usd;
          const shortfallUsd = requiredUsd - payUsd;
          payEgp = Math.round(cur.usdToEgp(shortfallUsd));
        }
      }
      if (requiredEgp > 0) {
        payEgp += requiredEgp;
      }

      if (w.balance_usd < payUsd || w.balance_egp < payEgp) {
        db.exec('ROLLBACK');
        return {
          success: false,
          reason: 'insufficient_balance',
          requiredUsd,
          requiredEgp,
          balanceUsd: w.balance_usd,
          balanceEgp: w.balance_egp
        };
      }

      if (payUsd > 0) {
        db.prepare('UPDATE wallets SET balance_usd = ROUND(balance_usd - ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(payUsd, userId);
      }
      if (payEgp > 0) {
        db.prepare('UPDATE wallets SET balance_egp = ROUND(balance_egp - ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(payEgp, userId);
      }

      const totalDisplay = [];
      if (payUsd > 0) totalDisplay.push(`$${payUsd.toFixed(2)}`);
      if (payEgp > 0) totalDisplay.push(`${payEgp} EGP`);
      const finalTotalDisplay = totalDisplay.length > 0 ? totalDisplay.join(' + ') : '$0.00';

      const orderCode = generateOrderCode();

      const info = db.prepare(`
        INSERT INTO orders (order_code, user_id, user_name, user_handle, total_amount, total_display, status, payment_method, admin_note)
        VALUES (?, ?, ?, ?, ?, ?, 'completed', 'Wallet Balance', 'Direct 1-Click Pay Now')
      `).run(orderCode, userId, userName || '', userHandle || '', payUsd, finalTotalDisplay);

      const orderId = Number(info.lastInsertRowid);

      if (payUsd > 0) {
        db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'USD', 'purchase', ?, ?)")
          .run(userId, -payUsd, orderId, `Order ${orderCode}`);
      }
      if (payEgp > 0) {
        db.prepare("INSERT INTO wallet_transactions (user_id, amount, currency, type, order_id, note) VALUES (?, ?, 'EGP', 'purchase', ?, ?)")
          .run(userId, -payEgp, orderId, `Order ${orderCode}`);
      }

      db.prepare('INSERT INTO order_items (order_id, product_id, product_name, price, price_display, quantity) VALUES (?, ?, ?, ?, ?, 1)')
        .run(orderId, p.id, p.name, p.price, p.price_display);
      db.prepare('UPDATE products SET stock = MAX(0, stock - 1) WHERE id = ?').run(p.id);

      // Pull credentials
      const cred = db.prepare("SELECT * FROM product_credentials WHERE product_id = ? AND status = 'available' LIMIT 1").get(p.id);
      let credentialsText = '';
      if (cred) {
        db.prepare("UPDATE product_credentials SET status = 'delivered', order_id = ?, delivered_at = CURRENT_TIMESTAMP WHERE id = ?").run(orderId, cred.id);
        credentialsText = `📦 Item: ${p.name}\n${cred.credentials}`;
        db.prepare('UPDATE orders SET delivery_credentials = ? WHERE id = ?').run(credentialsText, orderId);
      }

      db.exec('COMMIT');
      const updatedWallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);

      return {
        success: true,
        order: {
          id: orderId,
          orderCode,
          totalDisplay: finalTotalDisplay,
          items: [{ product_id: p.id, product_name: p.name, price_display: p.price_display, quantity: 1 }]
        },
        deliveryCredentials: credentialsText,
        wallet: updatedWallet
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  // Admin broadcast notification tracking
  recordAdminNotification: (entityType, entityId, adminId, messageId, msgType = 'text') => {
    db.prepare('INSERT INTO admin_notifications (entity_type, entity_id, admin_id, message_id, msg_type) VALUES (?, ?, ?, ?, ?)')
      .run(entityType, entityId, adminId, messageId, msgType);
  },

  getAdminNotifications: (entityType, entityId) => {
    return db.prepare('SELECT * FROM admin_notifications WHERE entity_type = ? AND entity_id = ?').all(entityType, entityId);
  },

  // Multi-Admin Claim Locking (Atomic conditional updates)
  claimOrder: (orderId, adminId, adminName) => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return { error: 'not_found' };
    if (order.status === 'completed' || order.status === 'rejected') {
      return { error: 'already_finished', status: order.status };
    }

    // Atomic conditional update
    const info = db.prepare(`
      UPDATE orders 
      SET locked_by = ?, locked_by_name = ?, locked_at = CURRENT_TIMESTAMP 
      WHERE id = ? 
        AND status IN ('pending_payment', 'awaiting_approval')
        AND (locked_by IS NULL OR locked_by = ? OR (strftime('%s', 'now') - strftime('%s', locked_at)) >= 180)
    `).run(adminId, adminName || `@Admin_${adminId}`, orderId, adminId);

    if (info.changes === 0) {
      const current = db.prepare('SELECT locked_by, locked_by_name, status FROM orders WHERE id = ?').get(orderId);
      if (current && (current.status === 'completed' || current.status === 'rejected')) {
        return { error: 'already_finished', status: current.status };
      }
      return { error: 'locked', lockedBy: current?.locked_by_name || `Admin ${current?.locked_by}` };
    }

    return { success: true };
  },

  releaseOrderClaim: (orderId, adminId) => {
    if (adminId) {
      db.prepare('UPDATE orders SET locked_by = NULL, locked_by_name = NULL, locked_at = NULL WHERE id = ? AND locked_by = ?').run(orderId, adminId);
    } else {
      db.prepare('UPDATE orders SET locked_by = NULL, locked_by_name = NULL, locked_at = NULL WHERE id = ?').run(orderId);
    }
  },

  claimTopup: (reqId, adminId, adminName) => {
    const req = db.prepare('SELECT * FROM topup_requests WHERE id = ?').get(reqId);
    if (!req) return { error: 'not_found' };
    if (req.status === 'approved' || req.status === 'rejected') {
      return { error: 'already_finished', status: req.status };
    }

    // Atomic conditional update
    const info = db.prepare(`
      UPDATE topup_requests 
      SET locked_by = ?, locked_by_name = ?, locked_at = CURRENT_TIMESTAMP 
      WHERE id = ? 
        AND status IN ('awaiting_proof', 'awaiting_approval')
        AND (locked_by IS NULL OR locked_by = ? OR (strftime('%s', 'now') - strftime('%s', locked_at)) >= 180)
    `).run(adminId, adminName || `@Admin_${adminId}`, reqId, adminId);

    if (info.changes === 0) {
      const current = db.prepare('SELECT locked_by, locked_by_name, status FROM topup_requests WHERE id = ?').get(reqId);
      if (current && (current.status === 'approved' || current.status === 'rejected')) {
        return { error: 'already_finished', status: current.status };
      }
      return { error: 'locked', lockedBy: current?.locked_by_name || `Admin ${current?.locked_by}` };
    }

    return { success: true };
  },

  releaseTopupClaim: (reqId, adminId) => {
    if (adminId) {
      db.prepare('UPDATE topup_requests SET locked_by = NULL, locked_by_name = NULL, locked_at = NULL WHERE id = ? AND locked_by = ?').run(reqId, adminId);
    } else {
      db.prepare('UPDATE topup_requests SET locked_by = NULL, locked_by_name = NULL, locked_at = NULL WHERE id = ?').run(reqId);
    }
  }
};
