require('dotenv').config();
const { Bot, InlineKeyboard, Keyboard, InputFile } = require('grammy');
const fs = require('node:fs');
const db = require('./db');
const cur = require('./currency');

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('FATAL: BOT_TOKEN is missing in environment variables (.env)');
  process.exit(1);
}
const bot = new Bot(token);

// Global Error Handler
bot.catch((err) => {
  console.error(`Error handling update ${err.ctx?.update?.update_id}:`, err.error || err);
});

// Sessions
const userSessions = new Map();

function escapeMd(text) {
  if (!text) return '';
  return String(text).replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
}

function safeCode(text) {
  if (!text) return '';
  return String(text).replace(/`/g, "'");
}

function isAdmin(user) {
  if (!user) return false;
  const userId = typeof user === 'object' ? user.id : user;
  const username = typeof user === 'object' ? user.username : null;
  return db.isAdminUser(userId, username);
}

// Language detection
const isAr = (ctx) => {
  const lang = (ctx.from?.language_code || '').toLowerCase();
  return lang.startsWith('ar');
};

const i18n = {
  en: {
    welcome: `👋 **Welcome to Velomart Store!**\n\nInstant delivery for AI accounts, creative tools & VPNs.\n*Accounts are released immediately upon admin payment verification.*\n\nSelect an option below to browse products:`,
    menu_bar_enabled: "🔘 **Menu Bar Enabled:** Pinned buttons are ready at the bottom of your screen!",
    btn_browse: "🛍️ Browse Products",
    btn_cart: "🛒 My Cart",
    btn_orders: "📦 My Orders",
    btn_wallet: "💰 My Wallet",
    btn_topup: "➕ Recharge Wallet",
    btn_support: "ℹ️ Support",
    btn_admin: "🛠️ Admin Dashboard",
    all_products_title: "🛍️ **All Available Products:**\n*Select an item to view details or add to cart:*",
    back_to_products: "⬅️ All Products",
    add_to_cart: "➕ Add to Cart (+1)",
    in_cart_max: "✅ In Cart (Max 1)",
    remove_from_cart: "❌ Remove from Cart",
    out_of_stock: "⛔ Out of Stock",
    in_stock_label: "available",
    in_your_cart: "In Your Cart:",
    price_label: "Price:",
    inventory_label: "In Inventory:",
    product_details: "Product Info:",
    added_to_cart: "✅ Added **{name}** to your cart!",
    keep_shopping: "🛍️ Keep Shopping",
    cart_empty: "🛒 **Your cart is empty.**\nBrowse our products to add items!",
    cart_title: "🛒 **Your Shopping Cart:**\n━━━━━━━━━━━━━━━━━━\n",
    total_label: "Total:",
    btn_checkout: "🚀 Proceed to Payment",
    btn_clear_cart: "🗑️ Clear Cart",
    no_orders: "📦 **No previous orders.**\nPlace an order from the products list to track it here.",
    recent_orders: "📦 **Your Orders:**\n━━━━━━━━━━━━━━━━━━\n",
    choose_payment: "💳 **Select Payment Method:**\n━━━━━━━━━━━━━━━━━━\n💰 Order Total: **{total}**\n\nChoose how you want to pay:",
    payment_warning: "⚠️ **CRITICAL STEP:**\nAccount credentials are **NOT** delivered automatically.\n1. Transfer the required amount.\n2. **Send your payment screenshot or transaction reference right here as a reply!**\n\n⏳ Waiting for your payment proof...",
    proof_received: "⏳ **Payment Screenshot Received!**\n━━━━━━━━━━━━━━━━━━\nOrder: `{orderCode}`\nStatus: **Awaiting Admin Approval**\n\nYour payment is being verified by admin.\nCredentials will be sent directly to this chat once confirmed!",
    proof_text_received: "⏳ **Payment Proof Received!**\n━━━━━━━━━━━━━━━━━━\nOrder: `{orderCode}`\nReference: `{ref}`\nStatus: **Awaiting Admin Approval**\n\nYour credentials will be sent directly to this chat once confirmed!",
    about_text: "🏢 **About Velomart Store**\nFast, reliable digital account & subscription fulfillment.\n\n✨ Live inventory tracking\n🔒 Guaranteed verified private logins & methods\n💳 Payments: Vodafone Cash, InstaPay, USDT\n💬 **Support:** Contact [@asmodeus_oos](https://t.me/asmodeus_oos) on Telegram",
    cancel_action: "❌ Action cancelled.",
    stock_status: "Stock:"
  },
  ar: {
    welcome: `👋 **أهلاً بك في متجر Velomart!**\n\nتسليم فوري لحسابات الذكاء الاصطناعي، أدوات التصميم واشتراكات الـ VPN.\n*لا يتم تسليم أي حساب إلا بعد تأكيد الدفع من الإدارة.*\n\nاختر من القائمة أدناه لتصفح المنتجات:`,
    menu_bar_enabled: "🔘 **تم تفعيل القائمة:** الأزرار مثبتة أسفل الشاشة للوصول السريع!",
    btn_browse: "🛍️ تصفح المنتجات",
    btn_cart: "🛒 سلة الشراء",
    btn_orders: "📦 طلباتي",
    btn_wallet: "💰 محفظتي",
    btn_topup: "➕ شحن المحفظة",
    btn_support: "ℹ️ الدعم الفني",
    btn_admin: "🛠️ لوحة التحكم",
    all_products_title: "🛍️ **جميع المنتجات المتاحة:**\n*اختر منتجاً لعرض التفاصيل أو الإضافة للسلة:*",
    back_to_products: "⬅️ قائمة المنتجات",
    add_to_cart: "➕ إضافة للسلة (+1)",
    in_cart_max: "✅ مضاف للسلة (الحد الأقصى 1)",
    remove_from_cart: "❌ حذف من السلة",
    out_of_stock: "⛔ نفذت الكمية",
    in_stock_label: "متوفر",
    in_your_cart: "في سلتك:",
    price_label: "السعر:",
    inventory_label: "المتوفر بالمخزن:",
    product_details: "معلومات المنتج:",
    added_to_cart: "✅ تمت إضافة **{name}** إلى السلة!",
    keep_shopping: "🛍️ متابعة التسوق",
    cart_empty: "🛒 **سلة المشتريات فارغة.**\nتصفح المنتجات لإضافة ما تحتاجه!",
    cart_title: "🛒 **سلة المشتريات:**\n━━━━━━━━━━━━━━━━━━\n",
    total_label: "الإجمالي:",
    btn_checkout: "🚀 المتابعة للدفع",
    btn_clear_cart: "🗑️ تفريغ السلة",
    no_orders: "📦 **لا توجد طلبات سابقة.**\nقم بالطلب من قائمة المنتجات لتتبعها هنا.",
    recent_orders: "📦 **قائمة طلباتك:**\n━━━━━━━━━━━━━━━━━━\n",
    choose_payment: "💳 **اختر وسيلة الدفع المناسبة:**\n━━━━━━━━━━━━━━━━━━\n💰 إجمالي الطلب: **{total}**\n\nحدد طريقة الدفع لإظهار بيانات التحويل:",
    payment_warning: "⚠️ **خطوة هامة جداً:**\nلن يتم تسليم بيانات الحساب تلقائياً إلا بعد التحقق من الدفع.\n1. حوّل المبلغ المطلوب للرقم/العنوان الموضح أعلاه.\n2. **أرسل سكرين شوت التحويل أو رقم العملية كرسالة هنا في المحادثة!**\n\n⏳ بانتظار إثبات التحويل...",
    proof_received: "⏳ **تم استلام إثبات الدفع بنجاح!**\n━━━━━━━━━━━━━━━━━━\nرقم الطلب: `{orderCode}`\nالحالة: **بانتظار مراجعة الإدارة**\n\nيتم مراجعة التحويل حالياً، وسيتم إرسال بيانات الحساب تلقائياً هنا فور التأكيد!",
    proof_text_received: "⏳ **تم استلام بيانات التحويل!**\n━━━━━━━━━━━━━━━━━━\nرقم الطلب: `{orderCode}`\nالمرجع: `{ref}`\nالحالة: **بانتظار مراجعة الإدارة**\n\nسيتم إرسال الحساب مباشرة هنا فور التأكيد!",
    about_text: "🏢 **عن متجر Velomart**\nمتجر متخصص لتوفير حسابات وأدوات الذكاء الاصطناعي والتصميم الرقمي.\n\n✨ تتبع فوري للمخزون\n🔒 حسابات مضمونة وطرق مفعلة رسمياً\n💳 وسائل الدفع: فودافون كاش، إنستاباي، USDT\n💬 **للتواصل والدعم الفني:** [@asmodeus_oos](https://t.me/asmodeus_oos) على تيليجرام",
    cancel_action: "❌ تم الإلغاء.",
    stock_status: "المخزون:"
  }
};

const t = (ctx, key) => {
  const lang = isAr(ctx) ? 'ar' : 'en';
  return i18n[lang][key] || i18n.en[key] || key;
};

function getCartSummary(items) {
  let totalUsd = 0;
  let egpTotal = 0;

  for (const item of items) {
    if (item.price_display && item.price_display.includes('EGP')) {
      const match = item.price_display.match(/(\d+(?:\.\d+)?)\s*EGP/i);
      egpTotal += item.quantity * (match ? Number(match[1]) : 300);
    } else {
      totalUsd += item.subtotal;
    }
  }

  const { effectiveRate } = cur.getRate();
  const totalInEgp = egpTotal + (totalUsd > 0 ? Math.round(cur.usdToEgp(totalUsd)) : 0);
  const totalInUsd = (totalUsd + (egpTotal > 0 ? cur.egpToUsd(egpTotal) : 0)).toFixed(2);

  return `$${totalInUsd} (~${totalInEgp} EGP)`;
}

function getPersistentKeyboard(ctx) {
  const kb = new Keyboard()
    .text(t(ctx, 'btn_browse'))
    .text(t(ctx, 'btn_cart'))
    .row()
    .text(t(ctx, 'btn_wallet'))
    .text(t(ctx, 'btn_orders'))
    .row()
    .text(t(ctx, 'btn_support'));

  if (isAdmin(ctx.from)) {
    kb.text(t(ctx, 'btn_admin'));
  }
  return kb.resized().persistent();
}

function getMainMenu(ctx) {
  const userId = ctx.from?.id || 0;
  const cart = db.getCart(userId);
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const w = db.getWallet(userId);
  const balDisplay = `$${w.balance_usd.toFixed(2)} | ${w.balance_egp} EGP`;

  const kb = new InlineKeyboard()
    .text(t(ctx, 'btn_browse'), 'menu_browse_products')
    .text(`${t(ctx, 'btn_cart')} (${cartCount})`, 'menu_cart')
    .row()
    .text(`💰 ${isAr(ctx) ? 'المحفظة' : 'Wallet'} (${balDisplay})`, 'menu_wallet')
    .text(t(ctx, 'btn_orders'), 'menu_orders')
    .row()
    .text(t(ctx, 'btn_support'), 'menu_about');

  if (isAdmin(ctx.from)) {
    kb.row().text(t(ctx, 'btn_admin'), 'admin_dashboard');
  }
  return kb;
}

// /start
bot.command('start', async (ctx) => {
  userSessions.delete(ctx.from.id);

  await ctx.reply(t(ctx, 'menu_bar_enabled'), {
    reply_markup: getPersistentKeyboard(ctx),
    parse_mode: 'Markdown'
  });

  await ctx.reply(t(ctx, 'welcome'), {
    parse_mode: 'Markdown',
    reply_markup: getMainMenu(ctx)
  });
});

// Text listeners for bottom keyboard in both EN and AR
bot.hears(['🛍️ Browse Products', '🛍️ تصفح المنتجات'], async (ctx) => showAllProducts(ctx));
bot.hears(['🛒 My Cart', '🛒 سلة الشراء'], async (ctx) => showCart(ctx));
bot.hears(['💰 My Wallet', '💰 محفظتي'], async (ctx) => showWallet(ctx));
bot.hears(['📦 My Orders', '📦 طلباتي'], async (ctx) => showOrders(ctx));
bot.hears(['ℹ️ Support', 'ℹ️ الدعم الفني'], async (ctx) => showAbout(ctx));
bot.hears(['🛠️ Admin Dashboard', '🛠️ لوحة التحكم'], async (ctx) => {
  if (isAdmin(ctx.from)) return showAdminDashboard(ctx);
  return ctx.reply('⛔ Admin only.');
});

bot.command(['catalog', 'products'], async (ctx) => showAllProducts(ctx));
bot.command('cart', async (ctx) => showCart(ctx));
bot.command('wallet', async (ctx) => showWallet(ctx));
bot.command('topup', async (ctx) => showTopupMethods(ctx));
bot.command('orders', async (ctx) => showOrders(ctx));
bot.command('cancel', async (ctx) => {
  userSessions.delete(ctx.from.id);
  await ctx.reply(t(ctx, 'cancel_action'), { reply_markup: getMainMenu(ctx) });
});

// Admin commands
bot.command('credit', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const targetId = Number(parts[1]);
  const amount = Number(parts[2]);
  const curr = (parts[3] || 'USD').toUpperCase();

  if (!targetId || isNaN(amount) || amount <= 0) {
    return ctx.reply('ℹ️ **Usage:** `/credit <user_id> <amount> [USD|EGP]`\n*Example:* `/credit 1197283910 10 USD` or `/credit 1197283910 300 EGP`', { parse_mode: 'Markdown' });
  }

  const updated = db.creditWallet({ userId: targetId, amount, currency: curr, adminId: ctx.from.id, note: 'Direct admin credit' });
  await ctx.reply(`✅ Credited **+${amount} ${curr}** to User \`${targetId}\`!\nNew Balance: \`$${updated.balance_usd.toFixed(2)} | ${updated.balance_egp} EGP\``, { parse_mode: 'Markdown' });

  bot.api.sendMessage(targetId, `
🎉 **Wallet Balance Credited!**
━━━━━━━━━━━━━━━━━━
💰 Added: **+${amount} ${curr}**
👛 New Balance: \`$${updated.balance_usd.toFixed(2)} | ${updated.balance_egp} EGP\`
━━━━━━━━━━━━━━━━━━
You can now make instant purchases via /catalog or /wallet!
  `.trim(), { parse_mode: 'Markdown' }).catch(() => {});
});

bot.command('refund', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const orderIdentifier = parts[1];

  if (!orderIdentifier) {
    return ctx.reply('ℹ️ **Usage:** `/refund <order_code>`\n*Example:* `/refund VM-123456`', { parse_mode: 'Markdown' });
  }

  const res = db.refundOrder(orderIdentifier, ctx.from.id);
  if (res.error === 'not_found') {
    return ctx.reply(`⚠️ Order \`${orderIdentifier}\` not found.`);
  }
  if (res.error === 'already_refunded') {
    return ctx.reply(`⚠️ Order \`${orderIdentifier}\` was already refunded.`);
  }

  const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
  const amtDisplay = [];
  if (res.refundedUsd > 0) amtDisplay.push(`$${res.refundedUsd.toFixed(2)}`);
  if (res.refundedEgp > 0) amtDisplay.push(`${res.refundedEgp} EGP`);
  const refundedText = amtDisplay.length > 0 ? amtDisplay.join(' + ') : res.order.total_display;

  await ctx.reply(`✅ **Successfully refunded order \`${res.order.order_code}\`!**\n💰 Credited: **${refundedText}** to User \`${res.order.user_id}\`\nNew Balance: \`$${res.wallet.balance_usd.toFixed(2)} | ${res.wallet.balance_egp} EGP\``, {
    parse_mode: 'Markdown'
  });

  // Notify buyer
  bot.api.sendMessage(res.order.user_id, `
🎉 **Refund Approved & Credited!**
━━━━━━━━━━━━━━━━━━
🔖 Order: \`${res.order.order_code}\`
💰 Refunded: **+${refundedText}**
👛 New Balance: \`$${res.wallet.balance_usd.toFixed(2)} | ${res.wallet.balance_egp} EGP\`
━━━━━━━━━━━━━━━━━━
Your refund request has been approved by support and added to your wallet!
  `.trim(), { parse_mode: 'Markdown' }).catch(() => {});

  // Sync across admins
  await syncAdminAlerts('order', res.order.id, `💰 **Order \`${res.order.order_code}\` REFUNDED (${refundedText}) by ${adminName}!**\n👤 User: \`${res.order.user_id}\``);
});

bot.command('replace', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const orderIdentifier = parts[1];

  if (!orderIdentifier) {
    return ctx.reply('ℹ️ **Usage:** `/replace <order_code>`\n*Example:* `/replace VM-123456`', { parse_mode: 'Markdown' });
  }

  const isNum = !isNaN(Number(orderIdentifier));
  const order = db.db.prepare(isNum ? 'SELECT id FROM orders WHERE id = ?' : 'SELECT id FROM orders WHERE order_code = ?').get(orderIdentifier);
  if (!order) return ctx.reply(`⚠️ Order \`${orderIdentifier}\` not found.`);

  const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
  const res = db.issueCredentialReplacement(order.id, null, ctx.from.id, adminName);

  if (res.error) {
    return ctx.reply(`⚠️ Replacement failed: ${res.message || res.error}`);
  }

  await ctx.reply(`✅ **Warranty Replacement Issued for \`${res.order.order_code}\`!**\n📦 Product: **${res.item.product_name}**\n🔑 New Account: \`${safeCode(res.newCredentials)}\``, {
    parse_mode: 'Markdown'
  });

  // Notify buyer immediately
  bot.api.sendMessage(res.order.user_id, `
🛡️ **WARRANTY REPLACEMENT ISSUED!**
━━━━━━━━━━━━━━━━━━
🔖 Order: \`${res.order.order_code}\`
📦 Item: **${res.item.product_name}**

🔑 **YOUR NEW LOGIN / CREDENTIALS:**
\`\`\`
${res.newCredentials}
\`\`\`
━━━━━━━━━━━━━━━━━━
Replacement account has been activated for you.
  `.trim(), { parse_mode: 'Markdown' }).catch(() => {});
});

bot.command('receipts', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const targetId = Number(parts[1]);

  if (!targetId) {
    userSessions.set(ctx.from.id, { step: 'ADMIN_ENTERING_RECEIPT_USER' });
    return ctx.reply('🧾 **User Receipt Dossier:**\nPlease send the user ID you want to inspect (e.g. `1197283910`):\n*(Click cancel to abort)*', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  return showUserReceiptDossier(ctx, targetId);
});

bot.command('searchcred', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const query = parts.slice(1).join(' ').trim();

  if (!query) {
    userSessions.set(ctx.from.id, { step: 'ADMIN_SEARCHING_CRED' });
    return ctx.reply('🔍 **Search Credentials Vault:**\nSend the email, username, or key substring to locate in the database:\n*(Click cancel to abort)*', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  return showCredentialSearchResults(ctx, query);
});

bot.command('addproduct', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  userSessions.set(ctx.from.id, { step: 'ADMIN_ADDING_PRODUCT' });
  const prompt = `
➕ **Add New Product Wizard**
━━━━━━━━━━━━━━━━━━
Please reply with product details in this exact format:
\`Name | Category ID | Price USD | Price Display | Initial Stock\`

*Category IDs:*
1: 🤖 AI & Productivity
2: 🎨 Design & Creative
3: 🛡️ Streaming & VPN

*Example:*
\`Canva Pro Team | 2 | 5.00 | 250 EGP | 5\`
  `.trim();
  return ctx.reply(prompt, {
    parse_mode: 'Markdown',
    reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
  });
});

// Admin commands
bot.command('addstock', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const parts = ctx.message.text.trim().split(/\s+/);
  const prodId = Number(parts[1]);
  const creds = ctx.message.text.substring(ctx.message.text.indexOf(parts[1]) + String(parts[1]).length).trim();

  if (!prodId || !creds) {
    return ctx.reply('ℹ️ **Usage:** `/addstock <product_id> <login details>`\n*Example:* `/addstock 1 user:pass`', { parse_mode: 'Markdown' });
  }

  const p = db.getProductById(prodId);
  if (!p) return ctx.reply(`⚠️ Product with ID ${prodId} not found.`);

  // Support multiple entries separated by line breaks or '---'
  const entries = creds.split('\n---\n').map(s => s.trim()).filter(Boolean);
  const totalAvailable = db.addCredentials(prodId, entries.length > 0 ? entries : [creds]);

  await ctx.reply(`✅ **Added credentials for \`${p.name}\`!**\n📦 Total in stock now: **${totalAvailable}**`, {
    parse_mode: 'Markdown',
    reply_markup: new InlineKeyboard().text('🔑 View Credential Pool', 'admin_creds_pool')
  });
});

bot.command('cleanup', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  const count = db.cleanupExpiredOrders(60);
  await ctx.reply(`🧹 Cleaned **${count}** unpaid expired orders (> 60 mins). Products restored to stock.`);
});

bot.command('resetorders', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  db.purgeAllOrders();
  await ctx.reply('🗑️ **All orders & history cleared.** Stock & credentials restored to available.');
});

bot.command('backup', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
  try {
    const backupPath = db.backupDatabase();
    await ctx.reply('💾 **Generating SQLite snapshot...**');
    await ctx.replyWithDocument(new InputFile(backupPath), {
      caption: `📦 **Velomart Database Backup**\n📅 Created: \`${new Date().toISOString()}\``,
      parse_mode: 'Markdown'
    });
  } catch (err) {
    await ctx.reply(`⚠️ Backup failed: ${err.message}`);
  }
});

bot.command('search', async (ctx) => {
  const query = ctx.message.text.replace('/search', '').trim();
  if (!query) {
    userSessions.set(ctx.from.id, { step: 'SEARCH_QUERY' });
    return ctx.reply(isAr(ctx) ? '🔍 **أرسل اسم المنتج الذي تبحث عنه:**\n(مثال: `Canva`, `VPN`, `ChatGPT`, `Gemini`)' : '🔍 **Send the product name you are looking for:**\n(e.g., `Canva`, `VPN`, `ChatGPT`, `Gemini`)', { parse_mode: 'Markdown' });
  }
  return showSearchResults(ctx, query);
});

// Auto-cleanup worker for abandoned orders (runs every 30 minutes)
setInterval(() => {
  try {
    const expiredCount = db.cleanupExpiredOrders(60);
    if (expiredCount > 0) {
      console.log(`[Auto-Cleanup] Restored stock from ${expiredCount} expired orders.`);
    }
  } catch (err) {
    console.error('[Auto-Cleanup] Error:', err);
  }
}, 30 * 60 * 1000);

// Daily automated SQLite snapshot backup (runs every 24 hours)
setInterval(() => {
  try {
    const p = db.backupDatabase();
    console.log(`[Backup] Automated daily SQLite snapshot created: ${p}`);
  } catch (err) {
    console.error('[Backup] Daily backup error:', err);
  }
}, 24 * 60 * 60 * 1000);

// /rate (CBE Exchange Rate)
bot.command('rate', async (ctx) => {
  const r = cur.getRate();
  const text = `
💱 **Central Bank of Egypt (CBE) Exchange Rate**
━━━━━━━━━━━━━━━━━━
🏦 **CBE Official Rate:** 1 USD = \`${r.baseRate} EGP\`
📈 **Store Bank Margin (+0.018):** \`+${r.markupPercent}%\`
⚡ **Effective Store Rate:** 1 USD = \`${r.effectiveRate} EGP\`
🔄 **Auto-Update:** \`Active (Every 15 mins)\`
📡 **Source:** \`${r.source || 'CBE Feed'}\`
🕒 **Last Synced:** \`${r.updatedAt ? r.updatedAt.slice(0, 19).replace('T', ' ') : 'Live'}\`
━━━━━━━━━━━━━━━━━━
💡 *All Vodafone Cash, InstaPay, and wallet purchases automatically convert using this live official rate.*
  `.trim();
  const kb = isAdmin(ctx.from) ? new InlineKeyboard().text('🔄 Force Sync from CBE Now', 'admin_rate_refresh') : null;
  return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
});

// /admin
bot.command('admin', async (ctx) => {
  if (!isAdmin(ctx.from)) return ctx.reply('⛔ Access denied. Admin only.');
  await ctx.reply('🛠️ **Admin Mode Active**', {
    reply_markup: getPersistentKeyboard(ctx),
    parse_mode: 'Markdown'
  });
  return showAdminDashboard(ctx);
});

// PAGINATED PRODUCTS VIEW
async function showAllProducts(ctx, page = 1) {
  const userId = ctx.from.id;
  const { products, totalPages, currentPage, totalCount } = db.getPaginatedProducts(page, 5, userId);
  const kb = new InlineKeyboard();

  for (const p of products) {
    const cartTag = p.in_cart > 0 ? ` [🛒 ${p.in_cart}]` : '';
    const stockTag = p.stock > 0 ? `(${t(ctx, 'stock_status')} ${p.stock})` : `(${t(ctx, 'out_of_stock')})`;
    kb.text(`${p.name} - ${p.price_display} ${stockTag}${cartTag}`, `prod_${p.id}`).row();
  }

  // Pagination navigation row
  if (totalPages > 1) {
    if (currentPage > 1) {
      kb.text(isAr(ctx) ? '◀️ السابق' : '◀️ Prev', `catalog_page_${currentPage - 1}`);
    }
    kb.text(isAr(ctx) ? `📄 صفحة ${currentPage}/${totalPages}` : `📄 Page ${currentPage}/${totalPages}`, 'noop');
    if (currentPage < totalPages) {
      kb.text(isAr(ctx) ? 'التالي ▶️' : 'Next ▶️', `catalog_page_${currentPage + 1}`);
    }
    kb.row();
  }

  const cart = db.getCart(userId);
  const totalInCart = cart.reduce((s, i) => s + i.quantity, 0);

  kb.text(isAr(ctx) ? '🔍 بحث عن منتج' : '🔍 Search Products', 'catalog_search_prompt')
    .text(`${t(ctx, 'btn_cart')} (${totalInCart})`, 'menu_cart')
    .row()
    .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');

  const title = isAr(ctx)
    ? `🛍️ **جميع المنتجات المتاحة (${totalCount} منتج - صفحة ${currentPage}/${totalPages}):**\n*اختر منتجاً لعرض التفاصيل أو الشراء:*`
    : `🛍️ **All Available Products (${totalCount} items - Page ${currentPage}/${totalPages}):**\n*Select an item to view details or buy:*`;

  if (ctx.callbackQuery) {
    await ctx.editMessageText(title, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(title, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(title, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// SEARCH RESULTS VIEW
async function showSearchResults(ctx, query) {
  const userId = ctx.from.id;
  const results = db.searchProducts(query, userId);

  if (results.length === 0) {
    const kb = new InlineKeyboard()
      .text(isAr(ctx) ? '🔍 بحث بكلمة أخرى' : '🔍 Search Again', 'catalog_search_prompt')
      .text(t(ctx, 'btn_browse'), 'menu_browse_products');
    const msg = isAr(ctx)
      ? `🔍 لا توجد نتائج مطابقة لـ: **"${query}"**\nتأكد من كتابة اسم المنتج بشكل صحيح أو تصفح القائمة الكاملة.`
      : `🔍 No products found matching: **"${query}"**\nPlease try another keyword or browse all products.`;
    return ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb });
  }

  const kb = new InlineKeyboard();
  for (const p of results) {
    const cartTag = p.in_cart > 0 ? ` [🛒 ${p.in_cart}]` : '';
    const stockTag = p.stock > 0 ? `(${t(ctx, 'stock_status')} ${p.stock})` : `(${t(ctx, 'out_of_stock')})`;
    kb.text(`${p.name} - ${p.price_display} ${stockTag}${cartTag}`, `prod_${p.id}`).row();
  }

  kb.text(isAr(ctx) ? '🔍 بحث آخر' : '🔍 Search Again', 'catalog_search_prompt')
    .text(t(ctx, 'btn_browse'), 'menu_browse_products')
    .row()
    .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');

  const title = isAr(ctx)
    ? `🔍 **نتائج البحث عن "${query}" (${results.length} منتج):**`
    : `🔍 **Search Results for "${query}" (${results.length} found):**`;

  return ctx.reply(title, { parse_mode: 'Markdown', reply_markup: kb });
}

// Single product details
async function showProduct(ctx, prodId) {
  const userId = ctx.from.id;
  const p = db.getProductByIdWithStats(prodId, userId);
  if (!p) {
    return ctx.reply('⚠️ Product not found.', { reply_markup: getMainMenu(ctx) });
  }

  const kb = new InlineKeyboard();

  if (p.stock > 0) {
    kb.text(isAr(ctx) ? '⚡ شراء فوري' : '⚡ Pay Now', `buynow_${p.id}`);
    if (p.in_cart >= p.stock) {
      kb.text(t(ctx, 'in_cart_max'), 'noop');
    } else {
      kb.text(t(ctx, 'add_to_cart'), `add_${p.id}`);
    }
    kb.row();
  } else {
    kb.text(t(ctx, 'out_of_stock'), 'noop').row();
  }

  if (p.in_cart > 0) {
    kb.text(t(ctx, 'remove_from_cart'), `del_${p.id}`).row();
  }

  kb.row()
    .text(t(ctx, 'btn_cart'), 'menu_cart')
    .text(t(ctx, 'back_to_products'), 'menu_browse_products');

  const caption = `
✨ **${p.name}**
━━━━━━━━━━━━━━━━━━
💰 **${t(ctx, 'price_label')}** ${cur.formatProductPrice(p.price, p.price_display)}
📦 **${t(ctx, 'inventory_label')}** ${p.stock} ${t(ctx, 'in_stock_label')}
🛒 **${t(ctx, 'in_your_cart')}** ${p.in_cart}
━━━━━━━━━━━━━━━━━━
📄 **${t(ctx, 'product_details')}**
${p.description}
  `.trim();

  if (p.image_url && ctx.callbackQuery) {
    try {
      await ctx.deleteMessage();
      await ctx.replyWithPhoto(p.image_url, {
        caption,
        parse_mode: 'Markdown',
        reply_markup: kb
      });
      return;
    } catch {
      // fallback
    }
  }

  if (ctx.callbackQuery) {
    await ctx.editMessageText(caption, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(caption, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(caption, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Cart view
async function showCart(ctx) {
  const userId = ctx.from.id;
  const items = db.getCart(userId);

  if (items.length === 0) {
    const kb = new InlineKeyboard()
      .text(t(ctx, 'btn_browse'), 'menu_browse_products')
      .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');
    const msg = t(ctx, 'cart_empty');
    return ctx.callbackQuery ? ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb })) : ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb });
  }

  let text = t(ctx, 'cart_title');
  const kb = new InlineKeyboard();

  items.forEach((item, idx) => {
    text += `${idx + 1}. **${item.name}**\n   Qty: **${item.quantity}** × ${item.price_display}\n`;
    kb.text(`❌ ${isAr(ctx) ? 'حذف' : 'Remove'} ${item.name.slice(0, 16)}...`, `del_${item.product_id}`).row();
  });

  const totalText = getCartSummary(items);
  text += `━━━━━━━━━━━━━━━━━━\n💳 **${t(ctx, 'total_label')} ${totalText}**`;

  kb.text(t(ctx, 'btn_checkout'), 'cart_select_payment').row();
  kb.text(t(ctx, 'btn_clear_cart'), 'cart_clear')
    .text(t(ctx, 'keep_shopping'), 'menu_browse_products');

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Orders view
async function showOrders(ctx) {
  const userId = ctx.from.id;
  const orders = db.getUserOrders(userId);

  const kb = new InlineKeyboard()
    .text(t(ctx, 'btn_browse'), 'menu_browse_products')
    .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');

  if (orders.length === 0) {
    const msg = t(ctx, 'no_orders');
    return ctx.callbackQuery ? ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb })) : ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb });
  }

  let text = t(ctx, 'recent_orders');
  for (const o of orders) {
    const statusIcon = o.status === 'completed' ? '🟢 COMPLETED' : o.status === 'awaiting_approval' ? '⏳ AWAITING APPROVAL' : o.status === 'rejected' ? '🔴 REJECTED' : '🟡 PENDING PAYMENT';
    text += `🔖 **Order \`${o.order_code}\`**\n`;
    text += `• Total: ${o.total_display}\n`;
    text += `• Status: ${statusIcon}\n`;
    if (o.delivery_credentials) {
      text += `• 🔑 **Credentials Delivered:**\n\`${o.delivery_credentials}\`\n`;
    }
    text += `• Date: ${o.created_at}\n\n`;
  }

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Support / About view
async function showAbout(ctx) {
  const text = t(ctx, 'about_text');
  const kb = new InlineKeyboard()
    .url(isAr(ctx) ? '💬 فتح محادثة الدعم (@asmodeus_oos)' : '💬 Contact Support (@asmodeus_oos)', 'https://t.me/asmodeus_oos')
    .row()
    .text(t(ctx, 'btn_browse'), 'menu_browse_products')
    .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Wallet view
async function showWallet(ctx) {
  const userId = ctx.from.id;
  const w = db.getWallet(userId);
  const txs = db.getWalletTransactions(userId, 5);

  let txText = '';
  if (txs.length > 0) {
    txText = `\n━━━━━━━━━━━━━━━━━━\n📜 **${isAr(ctx) ? 'آخر العمليات:' : 'Recent Transactions:'}**\n`;
    for (const tx of txs) {
      const sign = tx.amount > 0 ? '➕' : '➖';
      txText += `${sign} **${Math.abs(tx.amount)} ${tx.currency}** - ${tx.note || tx.type}\n`;
    }
  }

  const text = isAr(ctx)
    ? `👛 **محفظة متجر Velomart الخاصة بك**\n━━━━━━━━━━━━━━━━━━\n💵 **رصيد الدولار (USD):** \`$${w.balance_usd.toFixed(2)}\`\n⚡ **رصيد الجنيه (EGP):** \`${w.balance_egp} EGP\`\n━━━━━━━━━━━━━━━━━━\n💡 **مزايا الدفع من المحفظة:**\n• شحن الرصيد لمرة واحدة والشراء بضغطة زر واحدة.\n• تسليم فوري للحسابات دون انتظار مراجعة الإدارة لكل طلب.${txText}`
    : `👛 **Your Velomart Wallet**\n━━━━━━━━━━━━━━━━━━\n💵 **USD Balance:** \`$${w.balance_usd.toFixed(2)}\`\n⚡ **EGP Balance:** \`${w.balance_egp} EGP\`\n━━━━━━━━━━━━━━━━━━\n💡 **Wallet Benefits:**\n• One-click checkout without waiting for individual order reviews.\n• Instant automatic delivery of credentials directly to this chat.${txText}`;

  const kb = new InlineKeyboard()
    .text(isAr(ctx) ? '➕ شحن رصيد المحفظة' : '➕ Recharge Wallet', 'wallet_recharge')
    .row()
    .text(t(ctx, 'btn_browse'), 'menu_browse_products')
    .text(isAr(ctx) ? '🏠 الرئيسية' : '🏠 Home', 'menu_home');

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

async function showTopupMethods(ctx) {
  const text = isAr(ctx)
    ? `💳 **اختر وسيلة شحن المحفظة:**\n━━━━━━━━━━━━━━━━━━\nحدد وسيلة الدفع التي ترغب بالتحويل من خلالها:`
    : `💳 **Select Wallet Recharge Method:**\n━━━━━━━━━━━━━━━━━━\nChoose how you want to transfer funds to your wallet:`;

  const kb = new InlineKeyboard()
    .text('📱 Vodafone Cash (فودافون كاش)', 'topup_vfcash')
    .text('⚡ InstaPay (إنستاباي)', 'topup_instapay')
    .row()
    .text('💎 USDT (Telegram Wallet / TON / TRC20)', 'topup_usdt')
    .row()
    .text(isAr(ctx) ? '⬅️ العودة للمحفظة' : '⬅️ Back to Wallet', 'menu_wallet');

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb });
  } else {
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

async function startTopupWithMethod(ctx, method) {
  const userId = ctx.from.id;
  const userName = `${ctx.from.first_name || ''} ${ctx.from.last_name || ''}`.trim();
  const userHandle = ctx.from.username ? `@${ctx.from.username}` : '';

  const req = db.createTopupRequest({ userId, userName, userHandle, paymentMethod: method });

  userSessions.set(userId, {
    step: 'AWAITING_TOPUP_PROOF',
    topupId: req.id,
    requestCode: req.requestCode,
    method
  });

  const instapayHandle = db.getSetting('instapay') || 'mo7work1974@instapay';
  const instapayPhone = db.getSetting('instapay_phone') || '01069733992';
  const instapayLink = db.getSetting('instapay_link') || 'https://ipn.eg/S/mo7work1974/instapay/5Sgj75';
  const qrPath = db.getSetting('instapay_qr');

  let paymentInfo = '';
  if (method === 'Vodafone Cash') {
    const vf = db.getSetting('vodafone_cash') || '01069733992';
    paymentInfo = `📱 **${isAr(ctx) ? 'رقم فودافون كاش:' : 'Vodafone Cash Number:'}**\n\`${vf}\`\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  } else if (method === 'InstaPay') {
    paymentInfo = `⚡ **${isAr(ctx) ? 'بيانات إنستاباي:' : 'InstaPay Details:'}**\n• **${isAr(ctx) ? 'عنوان الدفع / IPA:' : 'Handle / IPA:'}** \`${instapayHandle}\`\n• **${isAr(ctx) ? 'رقم الهاتف:' : 'Phone:'}** \`${instapayPhone}\`\n• **${isAr(ctx) ? 'رابط الدفع السريع:' : 'Direct Link:'}** [Click to Pay via InstaPay](${instapayLink})\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  } else {
    paymentInfo = `💎 **${isAr(ctx) ? 'عنوان محفظة USDT:' : 'USDT Address (TON / TRC20 / Telegram Wallet):'}**\n\`${db.getSetting('usdt_trc20') || 'Not set'}\`\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  }

  const instructions = isAr(ctx)
    ? `➕ **طلب شحن محفظة جديد: \`${req.requestCode}\`**\n━━━━━━━━━━━━━━━━━━\n💳 **طريقة التحويل:** ${method}\n\n${paymentInfo}\n━━━━━━━━━━━━━━━━━━\n⚠️ **خطوة التأكيد:**\n1. حوّل المبلغ الذي ترغب بإضافته إلى محفظتك.\n2. **أرسل سكرين شوت التحويل أو رقم العملية هنا في المحادثة مباشرة!**\n\n⏳ بانتظار إثبات التحويل...`
    : `➕ **Wallet Top-Up Request: \`${req.requestCode}\`**\n━━━━━━━━━━━━━━━━━━\n💳 **Method:** ${method}\n\n${paymentInfo}\n━━━━━━━━━━━━━━━━━━\n⚠️ **Verification Step:**\n1. Transfer the desired amount to the account above.\n2. **Reply right here with your payment screenshot or transaction reference!**\n\n⏳ Waiting for your payment proof...`;

  const kb = new InlineKeyboard();
  if (method === 'InstaPay' && instapayLink) {
    kb.url(isAr(ctx) ? '⚡ فتح تطبيق إنستاباي' : '⚡ Open InstaPay', instapayLink).row();
  }
  kb.text(isAr(ctx) ? '❌ إلغاء' : '❌ Cancel', 'menu_wallet');

  if (method === 'InstaPay' && qrPath && fs.existsSync(qrPath)) {
    try {
      if (ctx.callbackQuery) await ctx.deleteMessage().catch(() => {});
      return await ctx.replyWithPhoto(new InputFile(qrPath), {
        caption: instructions,
        parse_mode: 'Markdown',
        reply_markup: kb
      });
    } catch {}
  }

  if (ctx.callbackQuery) {
    return ctx.editMessageText(instructions, { parse_mode: 'Markdown', reply_markup: kb });
  } else {
    return ctx.reply(instructions, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

async function handleWalletCheckout(ctx) {
  const userId = ctx.from.id;
  const userName = `${ctx.from.first_name || ''} ${ctx.from.last_name || ''}`.trim();
  const userHandle = ctx.from.username ? `@${ctx.from.username}` : '';

  const res = db.createWalletOrder({ userId, userName, userHandle });
  if (!res.success) {
    if (res.reason === 'empty_cart') {
      return ctx.reply(t(ctx, 'cart_empty'), { reply_markup: getMainMenu(ctx) });
    }
    if (res.reason === 'out_of_stock') {
      return ctx.reply(`⛔ Item **${res.item}** is out of stock!`, { reply_markup: getMainMenu(ctx) });
    }
    if (res.reason === 'insufficient_balance') {
      let reqStr = [];
      if (res.requiredUsd > 0) reqStr.push(`$${res.requiredUsd.toFixed(2)}`);
      if (res.requiredEgp > 0) reqStr.push(`${res.requiredEgp} EGP`);

      let balStr = `$${res.balanceUsd.toFixed(2)} | ${res.balanceEgp} EGP`;

      const msg = isAr(ctx)
        ? `⚠️ **رصيد المحفظة غير كافٍ!**\n━━━━━━━━━━━━━━━━━━\n💰 المطلوب للطلب: **${reqStr.join(' + ')}**\n👛 رصيدك الحالي: **${balStr}**\n\nيمكنك شحن المحفظة الآن، أو إتمام الشراء عبر التحويل المباشر مع إرسال الإشعار:`
        : `⚠️ **Insufficient Wallet Balance!**\n━━━━━━━━━━━━━━━━━━\n💰 Required: **${reqStr.join(' + ')}**\n👛 Your Balance: **${balStr}**\n\nChoose an option below:`;

      const kb = new InlineKeyboard()
        .text(isAr(ctx) ? '➕ شحن رصيد المحفظة الآن' : '➕ Recharge Wallet Now', 'wallet_recharge')
        .row()
        .text(isAr(ctx) ? '💳 شراء بتحويل مباشر (مع إرسال إثبات)' : '💳 Buy via Direct Transfer (Review)', 'cart_direct_payment')
        .row()
        .text(isAr(ctx) ? '🛒 العودة للسلة' : '🛒 Return to Cart', 'menu_cart');

      if (ctx.callbackQuery) {
        return ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb }));
      } else {
        return ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb });
      }
    }
    return ctx.reply('⚠️ Error processing wallet order.');
  }

  // Success! Instant fulfillment
  const { order, deliveryCredentials, wallet } = res;
  const newBal = `$${wallet.balance_usd.toFixed(2)} | ${wallet.balance_egp} EGP`;

  let deliveryMsg = isAr(ctx)
    ? `🎉 **تم الدفع بنجاح من المحفظة وتم تسليم طلبك فوراً!**\n━━━━━━━━━━━━━━━━━━\n🔖 **رقم الطلب:** \`${order.orderCode}\`\n💰 **المبلغ المخصوم:** ${order.totalDisplay}\n👛 **الرصيد المتبقي بالمحفظة:** \`${newBal}\`\n\n🔑 **بيانات الحساب / التفعيل الخاصة بك:**\n\`\`\`\n${deliveryCredentials || 'Sent to order history'}\n\`\`\`\n━━━━━━━━━━━━━━━━━━\nشكراً لتسوقك من **Velomart**! يمكنك مراجعة هذا في أي وقت من /orders.`
    : `🎉 **Instant Wallet Payment Successful! Order Delivered:**\n━━━━━━━━━━━━━━━━━━\n🔖 **Order Code:** \`${order.orderCode}\`\n💰 **Paid:** ${order.totalDisplay}\n👛 **Remaining Balance:** \`${newBal}\`\n\n🔑 **YOUR CREDENTIALS / ACCESS:**\n\`\`\`\n${deliveryCredentials || 'Sent to order history'}\n\`\`\`\n━━━━━━━━━━━━━━━━━━\nThank you for shopping at **Velomart**! You can access this anytime via /orders.`;

  const kb = new InlineKeyboard()
    .text(t(ctx, 'btn_orders'), 'menu_orders')
    .text(t(ctx, 'btn_browse'), 'menu_browse_products');

  if (ctx.callbackQuery) {
    await ctx.editMessageText(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb });
  }

  // Alert admins in parallel
  const adminIds = db.getAllAdminIds();
  await Promise.allSettled(adminIds.map(admId =>
    bot.api.sendMessage(admId, `
⚡ **INSTANT WALLET ORDER COMPLETED!**
━━━━━━━━━━━━━━━━━━
🔖 **Order:** \`${order.orderCode}\`
👤 **Buyer:** \`${userHandle || userName}\` (\`${userId}\`)
💰 **Total:** ${order.totalDisplay}
💳 **Method:** Bot Wallet Balance
━━━━━━━━━━━━━━━━━━
Auto-fulfilled and delivered to buyer immediately!
    `.trim(), { parse_mode: 'Markdown' })
  ));
}

// Direct 1-Click Pay Now flows (bypasses cart)
async function showDirectCheckout(ctx, prodId) {
  const userId = ctx.from.id;
  const p = db.getProductById(prodId);
  if (!p || p.stock < 1) {
    return ctx.reply('⛔ Product is out of stock.', { reply_markup: getMainMenu(ctx) });
  }

  const w = db.getWallet(userId);
  const balDisplay = `$${w.balance_usd.toFixed(2)} | ${w.balance_egp} EGP`;

  const text = isAr(ctx)
    ? `⚡ **شراء فوري مباشر:**\n━━━━━━━━━━━━━━━━━━\n📦 المنتج: **${p.name}**\n💰 السعر: **${p.price_display}**\n\nاختر وسيلة الدفع لإتمام الشراء فوراً:`
    : `⚡ **Quick Checkout:**\n━━━━━━━━━━━━━━━━━━\n📦 Product: **${p.name}**\n💰 Price: **${p.price_display}**\n\nChoose payment method to complete purchase:`;

  const kb = new InlineKeyboard()
    .text(isAr(ctx) ? `⚡ الدفع الفوري من المحفظة (${balDisplay})` : `⚡ Pay Instantly with Wallet (${balDisplay})`, `direct_wallet_${p.id}`)
    .row()
    .text('📱 Vodafone Cash', `direct_pay_vf_${p.id}`)
    .text('⚡ InstaPay', `direct_pay_insta_${p.id}`)
    .row()
    .text('💎 USDT (TRC20 / TON)', `direct_pay_usdt_${p.id}`)
    .row()
    .text(isAr(ctx) ? '⬅️ العودة للمنتج' : '⬅️ Back to Product', `prod_${p.id}`);

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

async function handleDirectWalletCheckout(ctx, prodId) {
  const userId = ctx.from.id;
  const userName = `${ctx.from.first_name || ''} ${ctx.from.last_name || ''}`.trim();
  const userHandle = ctx.from.username ? `@${ctx.from.username}` : '';

  const res = db.createDirectWalletOrder({ userId, userName, userHandle, productId: prodId });
  if (!res.success) {
    if (res.reason === 'out_of_stock') {
      return ctx.reply(`⛔ Item **${res.item}** is out of stock!`, { reply_markup: getMainMenu(ctx) });
    }
    if (res.reason === 'insufficient_balance') {
      let reqStr = [];
      if (res.requiredUsd > 0) reqStr.push(`$${res.requiredUsd.toFixed(2)}`);
      if (res.requiredEgp > 0) reqStr.push(`${res.requiredEgp} EGP`);

      let balStr = `$${res.balanceUsd.toFixed(2)} | ${res.balanceEgp} EGP`;

      const msg = isAr(ctx)
        ? `⚠️ **رصيد المحفظة غير كافٍ!**\n━━━━━━━━━━━━━━━━━━\n💰 المطلوب: **${reqStr.join(' + ')}**\n👛 رصيدك الحالي: **${balStr}**\n\nيمكنك شحن المحفظة الآن، أو إتمام الشراء عبر التحويل المباشر مع إرسال الإشعار:`
        : `⚠️ **Insufficient Wallet Balance!**\n━━━━━━━━━━━━━━━━━━\n💰 Required: **${reqStr.join(' + ')}**\n👛 Your Balance: **${balStr}**\n\nChoose an option below:`;

      const kb = new InlineKeyboard()
        .text(isAr(ctx) ? '➕ شحن رصيد المحفظة الآن' : '➕ Recharge Wallet Now', 'wallet_recharge')
        .row()
        .text(isAr(ctx) ? '💳 شراء بتحويل مباشر (مع إرسال إثبات)' : '💳 Buy via Direct Transfer', `buynow_${prodId}`)
        .row()
        .text(isAr(ctx) ? '⬅️ العودة للمنتج' : '⬅️ Back to Product', `prod_${prodId}`);

      if (ctx.callbackQuery) {
        return ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb }));
      } else {
        return ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: kb });
      }
    }
    return ctx.reply('⚠️ Error processing wallet order.');
  }

  const { order, deliveryCredentials, wallet } = res;
  const newBal = `$${wallet.balance_usd.toFixed(2)} | ${wallet.balance_egp} EGP`;

  let deliveryMsg = isAr(ctx)
    ? `🎉 **تم الدفع الفوري من المحفظة بنجاح وتم تسليم طلبك فوراً!**\n━━━━━━━━━━━━━━━━━━\n🔖 **رقم الطلب:** \`${order.orderCode}\`\n💰 **المبلغ المخصوم:** ${order.totalDisplay}\n👛 **الرصيد المتبقي:** \`${newBal}\`\n\n🔑 **بيانات الحساب / التفعيل الخاصة بك:**\n\`\`\`\n${deliveryCredentials || 'Sent to order history'}\n\`\`\`\n━━━━━━━━━━━━━━━━━━\nشكراً لتسوقك من **Velomart**! متاح في /orders.`
    : `🎉 **Instant Wallet Payment Successful! Order Delivered:**\n━━━━━━━━━━━━━━━━━━\n🔖 **Order Code:** \`${order.orderCode}\`\n💰 **Paid:** ${order.totalDisplay}\n👛 **Remaining Balance:** \`${newBal}\`\n\n🔑 **YOUR CREDENTIALS / ACCESS:**\n\`\`\`\n${deliveryCredentials || 'Sent to order history'}\n\`\`\`\n━━━━━━━━━━━━━━━━━━\nThank you for shopping at **Velomart**! Available anytime via /orders.`;

  const kb = new InlineKeyboard()
    .text(t(ctx, 'btn_orders'), 'menu_orders')
    .text(t(ctx, 'btn_browse'), 'menu_browse_products');

  if (ctx.callbackQuery) {
    await ctx.editMessageText(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(deliveryMsg, { parse_mode: 'Markdown', reply_markup: kb });
  }

  // Alert admins in parallel
  const adminIds = db.getAllAdminIds();
  await Promise.allSettled(adminIds.map(admId =>
    bot.api.sendMessage(admId, `
⚡ **INSTANT 1-CLICK PAY NOW ORDER!**
━━━━━━━━━━━━━━━━━━
🔖 **Order:** \`${order.orderCode}\`
👤 **Buyer:** \`${userHandle || userName}\` (\`${userId}\`)
💰 **Total:** ${order.totalDisplay}
💳 **Method:** Bot Wallet Balance
━━━━━━━━━━━━━━━━━━
Auto-fulfilled and delivered to buyer immediately!
    `.trim(), { parse_mode: 'Markdown' })
  ));
}

async function createDirectOrderWithPayment(ctx, prodId, method) {
  const userId = ctx.from.id;
  const userName = `${ctx.from.first_name || ''} ${ctx.from.last_name || ''}`.trim();
  const userHandle = ctx.from.username ? `@${ctx.from.username}` : '';

  const order = db.createDirectOrder({ userId, userName, userHandle, productId: prodId, paymentMethod: method });
  if (!order) {
    return ctx.reply('⚠️ Product is out of stock.', { reply_markup: getMainMenu(ctx) });
  }

  const instapayHandle = db.getSetting('instapay') || 'mo7work1974@instapay';
  const instapayPhone = db.getSetting('instapay_phone') || '01069733992';
  const instapayLink = db.getSetting('instapay_link') || 'https://ipn.eg/S/mo7work1974/instapay/5Sgj75';
  const qrPath = db.getSetting('instapay_qr');

  let paymentInfo = '';
  if (method === 'Vodafone Cash') {
    const vf = db.getSetting('vodafone_cash') || '01069733992';
    paymentInfo = `📱 **${isAr(ctx) ? 'رقم فودافون كاش:' : 'Vodafone Cash Number:'}**\n\`${vf}\`\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  } else if (method === 'InstaPay') {
    paymentInfo = `⚡ **${isAr(ctx) ? 'بيانات إنستاباي:' : 'InstaPay Details:'}**\n• **${isAr(ctx) ? 'عنوان الدفع / IPA:' : 'Handle / IPA:'}** \`${instapayHandle}\`\n• **${isAr(ctx) ? 'رقم الهاتف:' : 'Phone:'}** \`${instapayPhone}\`\n• **${isAr(ctx) ? 'رابط الدفع السريع:' : 'Direct Link:'}** [Click to Pay via InstaPay](${instapayLink})\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  } else {
    paymentInfo = `💎 **${isAr(ctx) ? 'عنوان محفظة USDT:' : 'USDT Address (Telegram Wallet / DeFi / TON / TRC20):'}**\n\`${db.getSetting('usdt_trc20') || 'Not set'}\`\n*(${isAr(ctx) ? 'اضغط على العنوان للنسخ' : 'Tap address to copy'})*`;
  }

  userSessions.set(userId, {
    step: 'AWAITING_PAYMENT_PROOF',
    orderId: order.id,
    orderCode: order.orderCode
  });

  const invoice = `
🧾 **${isAr(ctx) ? 'فاتورة شراء فوري جديدة:' : 'Direct Order Created:'} \`${order.orderCode}\`**
━━━━━━━━━━━━━━━━━━
💰 **${isAr(ctx) ? 'المبلغ المستحق:' : 'Amount Due:'}** ${order.totalDisplay}
💳 **${isAr(ctx) ? 'طريقة الدفع:' : 'Method:'}** ${method}

${paymentInfo}
━━━━━━━━━━━━━━━━━━
${t(ctx, 'payment_warning')}
  `.trim();

  const kb = new InlineKeyboard();
  if (method === 'InstaPay' && instapayLink) {
    kb.url(isAr(ctx) ? '⚡ فتح تطبيق إنستاباي للدفع' : '⚡ Open InstaPay Link', instapayLink).row();
  }
  kb.text(isAr(ctx) ? '❌ إلغاء الطلب' : '❌ Cancel Order', `order_cancel_${order.id}`);

  if (method === 'InstaPay' && qrPath && fs.existsSync(qrPath)) {
    try {
      if (ctx.callbackQuery) await ctx.deleteMessage().catch(() => {});
      return await ctx.replyWithPhoto(new InputFile(qrPath), {
        caption: invoice,
        parse_mode: 'Markdown',
        reply_markup: kb
      });
    } catch {}
  }

  if (ctx.callbackQuery) {
    await ctx.editMessageText(invoice, { parse_mode: 'Markdown', reply_markup: kb });
  } else {
    await ctx.reply(invoice, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Payment method selection
async function showPaymentMethods(ctx, forceDirect = false) {
  const userId = ctx.from.id;
  const cart = db.getCart(userId);
  if (cart.length === 0) return showCart(ctx);

  const total = getCartSummary(cart);
  const text = t(ctx, 'choose_payment').replace('{total}', total);
  const w = db.getWallet(userId);
  const balDisplay = `$${w.balance_usd.toFixed(2)} | ${w.balance_egp} EGP`;

  const kb = new InlineKeyboard();

  if (!forceDirect) {
    kb.text(isAr(ctx) ? `⚡ الدفع الفوري من المحفظة (${balDisplay})` : `⚡ Pay Instantly with Wallet (${balDisplay})`, 'pay_wallet').row();
  }

  kb.text('📱 Vodafone Cash (فودافون كاش)', 'pay_vfcash')
    .text('⚡ InstaPay (إنستاباي)', 'pay_instapay')
    .row()
    .text('💎 USDT (Telegram Wallet / DeFi)', 'pay_usdt')
    .row()
    .text(isAr(ctx) ? '⬅️ العودة للسلة' : '⬅️ Back to Cart', 'menu_cart');

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Create order and display payment details
async function createOrderWithPayment(ctx, method) {
  const userId = ctx.from.id;
  const userName = `${ctx.from.first_name || ''} ${ctx.from.last_name || ''}`.trim();
  const userHandle = ctx.from.username ? `@${ctx.from.username}` : '';

  const order = db.createOrder({ userId, userName, userHandle, paymentMethod: method });
  if (!order) {
    return ctx.reply('⚠️ Cart is empty.', { reply_markup: getMainMenu(ctx) });
  }

  const instapayHandle = db.getSetting('instapay') || 'mo7work1974@instapay';
  const instapayPhone = db.getSetting('instapay_phone') || '01069733992';
  const instapayLink = db.getSetting('instapay_link') || 'https://ipn.eg/S/mo7work1974/instapay/5Sgj75';
  const qrPath = db.getSetting('instapay_qr');

  let paymentInfo = '';
  if (method === 'Vodafone Cash') {
    const vf = db.getSetting('vodafone_cash') || '01069733992';
    paymentInfo = `📱 **${isAr(ctx) ? 'رقم فودافون كاش:' : 'Vodafone Cash Number:'}**\n\`${vf}\`\n*(${isAr(ctx) ? 'اضغط على الرقم للنسخ' : 'Tap number to copy'})*`;
  } else if (method === 'InstaPay') {
    paymentInfo = `⚡ **${isAr(ctx) ? 'بيانات إنستاباي:' : 'InstaPay Details:'}**\n• **${isAr(ctx) ? 'عنوان الدفع / IPA:' : 'Handle / IPA:'}** \`${instapayHandle}\`\n• **${isAr(ctx) ? 'رقم الهاتف:' : 'Phone:'}** \`${instapayPhone}\`\n• **${isAr(ctx) ? 'رابط الدفع السريع:' : 'Direct Link:'}** [Click to Pay via InstaPay](${instapayLink})\n*(${isAr(ctx) ? 'اضغط للنسخ' : 'Tap to copy'})*`;
  } else {
    paymentInfo = `💎 **${isAr(ctx) ? 'عنوان محفظة USDT:' : 'USDT Address (Telegram Wallet / DeFi / TON / TRC20):'}**\n\`${db.getSetting('usdt_trc20') || 'Not set'}\`\n*(${isAr(ctx) ? 'اضغط على العنوان للنسخ' : 'Tap address to copy'})*`;
  }

  userSessions.set(userId, {
    step: 'AWAITING_PAYMENT_PROOF',
    orderId: order.id,
    orderCode: order.orderCode
  });

  const invoice = `
🧾 **${isAr(ctx) ? 'فاتورة طلب جديدة:' : 'Order Created:'} \`${order.orderCode}\`**
━━━━━━━━━━━━━━━━━━
💰 **${isAr(ctx) ? 'المبلغ المستحق:' : 'Amount Due:'}** ${order.totalDisplay}
💳 **${isAr(ctx) ? 'طريقة الدفع:' : 'Method:'}** ${method}

${paymentInfo}
━━━━━━━━━━━━━━━━━━
${t(ctx, 'payment_warning')}
  `.trim();

  const kb = new InlineKeyboard();
  if (method === 'InstaPay' && instapayLink) {
    kb.url(isAr(ctx) ? '⚡ فتح تطبيق إنستاباي للدفع' : '⚡ Open InstaPay Link', instapayLink).row();
  }
  kb.text(isAr(ctx) ? '❌ إلغاء الطلب' : '❌ Cancel Order', `order_cancel_${order.id}`);

  if (method === 'InstaPay' && qrPath && fs.existsSync(qrPath)) {
    try {
      if (ctx.callbackQuery) {
        await ctx.deleteMessage().catch(() => {});
      }
      return await ctx.replyWithPhoto(new InputFile(qrPath), {
        caption: invoice,
        parse_mode: 'Markdown',
        reply_markup: kb
      });
    } catch (e) {
      console.error('Error sending QR photo:', e);
    }
  }

  if (ctx.callbackQuery) {
    await ctx.editMessageText(invoice, { parse_mode: 'Markdown', reply_markup: kb });
  } else {
    await ctx.reply(invoice, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

// Product Management Views (Full CRUD)
async function showAdminProductsManage(ctx) {
  if (!isAdmin(ctx.from)) return;
  const prods = db.getAdminProducts();
  const kb = new InlineKeyboard();

  let text = `🛍️ **Product Catalog Management (${prods.length} total):**\n━━━━━━━━━━━━━━━━━━\n`;
  for (const p of prods) {
    const statusIcon = p.deleted_at ? '🗑️ Archived' : (p.is_active === 0 ? '⏸️ Paused' : '🟢 Active');
    text += `• **#${p.id} ${p.name}**\n   ${statusIcon} | 📦 Stock: **${p.stock}** | 🔑 Pool: **${p.available_creds}**\n   Price: **${p.price_display}**\n`;
    kb.text(`⚙️ #${p.id} ${p.name.substring(0, 18)}`, `admin_prod_view_${p.id}`).row();
  }

  kb.text('➕ Add New Product', 'admin_add_product').row();
  kb.text('⬅️ Back to Admin', 'admin_dashboard');

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  }
  return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
}

async function showAdminProductDetail(ctx, prodId) {
  if (!isAdmin(ctx.from)) return;
  const p = db.db.prepare('SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?').get(prodId);
  if (!p) return ctx.reply('⚠️ Product not found.');

  const pool = db.db.prepare("SELECT COUNT(*) as c FROM product_credentials WHERE product_id = ? AND status = 'available'").get(prodId).c;
  const delivered = db.db.prepare("SELECT COUNT(*) as c FROM product_credentials WHERE product_id = ? AND status = 'delivered'").get(prodId).c;
  const statusStr = p.deleted_at ? '🗑️ ARCHIVED' : (p.is_active === 0 ? '⏸️ PAUSED (Hidden from users)' : '🟢 ACTIVE (Visible in store)');

  const text = `
⚙️ **Manage Product #${p.id}: ${p.name}**
━━━━━━━━━━━━━━━━━━
🏷️ Category: **${p.category_name || 'General'}**
📊 Status: **${statusStr}**
💰 Price: **$${p.price.toFixed(2)}** (${p.price_display})
📦 Stock Count: **${p.stock}**
🔑 Available Credentials: **${pool}**
📬 Delivered Credentials: **${delivered}**
📝 Description:
_${p.description || 'No description'}_
━━━━━━━━━━━━━━━━━━
Choose an action to modify this product:
  `.trim();

  const kb = new InlineKeyboard()
    .text('✏️ Edit Name', `admin_pedit_name_${p.id}`)
    .text('💵 Edit Price', `admin_pedit_price_${p.id}`)
    .row()
    .text('📦 Set Stock', `admin_pedit_stock_${p.id}`)
    .text('🔑 Add Credentials', `admin_padd_stock_${p.id}`)
    .row()
    .text(p.is_active === 0 ? '▶️ Resume Sales' : '⏸️ Pause Sales', `admin_ptoggle_${p.id}`)
    .text(p.deleted_at ? '♻️ Restore' : '🗑️ Archive', `admin_parchive_${p.id}`)
    .row()
    .text('⬅️ Back to Products', 'admin_products_manage')
    .text('🏠 Dashboard', 'admin_dashboard');

  if (ctx.callbackQuery) {
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  }
  return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
}

async function showUserReceiptDossier(ctx, userId) {
  if (!isAdmin(ctx.from)) return;
  const dossier = db.getUserReceiptDossier(userId);
  const bal = dossier.wallet ? `$${dossier.wallet.balance_usd.toFixed(2)} | ${dossier.wallet.balance_egp} EGP` : 'None';

  let text = `
🧾 **Customer Payment & Receipt Dossier**
━━━━━━━━━━━━━━━━━━
👤 User ID: \`${userId}\`
👛 Current Balance: \`${bal}\`
📊 Total Orders: **${dossier.totalOrders}** | Top-Ups: **${dossier.totalTopups}**
━━━━━━━━━━━━━━━━━━
`;

  if (dossier.orders.length === 0 && dossier.topups.length === 0) {
    text += `⚠️ No order or top-up history found for this user.\n`;
  } else {
    text += `📦 **Recent Orders & Proofs:**\n`;
    for (const o of dossier.orders.slice(0, 5)) {
      text += `• Order \`${o.order_code}\` (${o.total_display}) - \`${o.status}\`\n  💳 Method: ${o.payment_method}\n  📄 Proof: \`${safeCode(o.payment_proof || 'No proof')}\`\n`;
    }

    if (dossier.topups.length > 0) {
      text += `\n👛 **Recent Top-Up Requests:**\n`;
      for (const t of dossier.topups.slice(0, 5)) {
        text += `• Top-up \`${t.request_code}\` (${t.amount || '?'} ${t.currency}) - \`${t.status}\`\n  💳 Method: ${t.payment_method}\n  📄 Proof: \`${safeCode(t.proof || 'No proof')}\`\n`;
      }
    }
  }

  const kb = new InlineKeyboard()
    .text('🔍 Check Another User', 'admin_receipts_prompt')
    .text('⬅️ Admin Dashboard', 'admin_dashboard');

  return ctx.reply(text.trim(), { parse_mode: 'Markdown', reply_markup: kb });
}

async function showCredentialSearchResults(ctx, query) {
  if (!isAdmin(ctx.from)) return;
  const matches = db.searchCredentials(query);

  if (matches.length === 0) {
    const kb = new InlineKeyboard().text('🔍 Search Again', 'admin_search_cred').text('⬅️ Back', 'admin_dashboard');
    return ctx.reply(`🔍 No credentials found matching \`${safeCode(query)}\`.`, { parse_mode: 'Markdown', reply_markup: kb });
  }

  let text = `🔍 **Credential Search Results for "${safeCode(query)}" (${matches.length} found):**\n━━━━━━━━━━━━━━━━━━\n`;
  for (const m of matches) {
    const buyer = m.user_id ? `\`${m.user_handle || m.user_name || m.user_id}\`` : 'In Stock (Not delivered)';
    text += `• **[#${m.id}] ${m.product_name}** (${m.status.toUpperCase()})\n`;
    text += `  🔑 \`${safeCode(m.credentials)}\`\n`;
    text += `  👤 Assigned to: ${buyer} ${m.order_code ? `(Order \`${m.order_code}\`)` : ''}\n\n`;
  }

  const kb = new InlineKeyboard()
    .text('🔍 Search Again', 'admin_search_cred')
    .text('⬅️ Admin Dashboard', 'admin_dashboard');

  return ctx.reply(text.trim(), { parse_mode: 'Markdown', reply_markup: kb });
}

// Admin Dashboard view
async function showAdminDashboard(ctx) {
  const stats = db.getStoreStats();
  const vodafone = db.getSetting('vodafone_cash') || 'Not set';
  const instapay = db.getSetting('instapay') || 'Not set';
  const instapayPhone = db.getSetting('instapay_phone') || 'Not set';
  const instapayLink = db.getSetting('instapay_link') || 'Not set';
  const usdt = db.getSetting('usdt_trc20') || 'Not set';

  const admins = db.getAdmins();
  const adminList = admins.map(a => `• ${a.title}: ${a.username ? '`@' + a.username + '`' : ''} (${a.user_id ? `ID: \`${a.user_id}\`` : 'Binds on first message'})`).join('\n');

  const pendingTopups = db.getPendingTopups();

  const rateInfo = cur.getRate();

  const text = `
🛠️ **Velomart Admin Dashboard**
━━━━━━━━━━━━━━━━━━
👑 **Store Admins:**
${adminList}
━━━━━━━━━━━━━━━━━━
📊 **Stats:**
• Total Orders: **${stats.totalOrders}**
• ⏳ Pending Orders: **${stats.pendingOrders}**
• 👛 Pending Top-ups: **${pendingTopups.length}**
• ✅ Completed Orders: **${stats.completedOrders}**
• 📦 Products In Stock: **${stats.productsInStock}**
• 💱 CBE Rate (+1.8%): **1 USD = ${rateInfo.effectiveRate} EGP** (Base: ${rateInfo.baseRate})
━━━━━━━━━━━━━━━━━━
💳 **Active Payment Details:**
• 📱 Vodafone Cash: \`${vodafone}\`
• ⚡ InstaPay Handle: \`${instapay}\`
• ⚡ InstaPay Phone: \`${instapayPhone}\`
• ⚡ InstaPay Link: ${instapayLink}
• 💎 USDT: \`${usdt}\`
━━━━━━━━━━━━━━━━━━
Select an action below:
  `.trim();

  const kb = new InlineKeyboard()
    .text(`⏳ Orders (${stats.pendingOrders})`, 'admin_pending')
    .text(`👛 Top-ups (${pendingTopups.length})`, 'admin_pending_topups')
    .row()
    .text('🛍️ Manage Products', 'admin_products_manage')
    .text('➕ Add Product', 'admin_add_product')
    .row()
    .text(`💱 CBE Rate (${rateInfo.effectiveRate})`, 'admin_rate_view')
    .text('🔑 Credential Pool', 'admin_creds_pool')
    .row()
    .text('🔍 Search Creds', 'admin_search_cred')
    .text('🧾 User Receipts Dossier', 'admin_receipts_prompt')
    .row()
    .text('📜 Audit Log', 'admin_audit_logs')
    .text('📱 Edit Vodafone', 'admin_set_vf')
    .row()
    .text('⚡ Edit InstaPay', 'admin_set_insta')
    .text('💎 Edit USDT', 'admin_set_usdt')
    .row()
    .text('🧹 Expire Old Unpaid', 'admin_cleanup')
    .text('💾 Download Backup', 'admin_backup')
    .row()
    .text('🗑️ Purge Orders History', 'admin_reset_orders')
    .text('🏠 User Store View', 'menu_home');

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
  } else {
    await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
}

async function syncAdminAlerts(entityType, entityId, resolutionText) {
  const alerts = db.getAdminNotifications(entityType, entityId);
  for (const a of alerts) {
    try {
      if (a.msg_type === 'photo') {
        await bot.api.editMessageCaption(a.admin_id, a.message_id, {
          caption: resolutionText,
          parse_mode: 'Markdown',
          reply_markup: null
        });
      } else {
        await bot.api.editMessageText(a.admin_id, a.message_id, resolutionText, {
          parse_mode: 'Markdown',
          reply_markup: null
        });
      }
    } catch {}
  }
}

// Callback queries
bot.on('callback_query:data', async (ctx) => {
  const data = ctx.callbackQuery.data;
  await ctx.answerCallbackQuery().catch(() => {});

  if (data === 'noop') return;

  if (data === 'menu_home') {
    return ctx.editMessageText(t(ctx, 'welcome'), {
      parse_mode: 'Markdown',
      reply_markup: getMainMenu(ctx)
    }).catch(() => ctx.reply(t(ctx, 'welcome'), { parse_mode: 'Markdown', reply_markup: getMainMenu(ctx) }));
  }

  // DIRECT PRODUCTS
  if (data === 'menu_browse_products') return showAllProducts(ctx, 1);
  if (data.startsWith('catalog_page_')) {
    const page = Number(data.replace('catalog_page_', '')) || 1;
    return showAllProducts(ctx, page);
  }
  if (data === 'catalog_search_prompt') {
    userSessions.set(ctx.from.id, { step: 'SEARCH_QUERY' });
    const promptTxt = isAr(ctx)
      ? '🔍 *بحث في المنتجات:*\nأرسل اسم أو وصف المنتج الذي تبحث عنه الآن:'
      : '🔍 *Product Search:*\nType the name or description of the product you are searching for:';
    return ctx.reply(promptTxt, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text(isAr(ctx) ? '❌ إلغاء' : '❌ Cancel', 'menu_browse_products')
    });
  }
  if (data === 'menu_cart') return showCart(ctx);
  if (data === 'menu_wallet') return showWallet(ctx);
  if (data === 'wallet_recharge') return showTopupMethods(ctx);
  if (data === 'topup_vfcash') return startTopupWithMethod(ctx, 'Vodafone Cash');
  if (data === 'topup_instapay') return startTopupWithMethod(ctx, 'InstaPay');
  if (data === 'topup_usdt') return startTopupWithMethod(ctx, 'USDT');
  if (data === 'pay_wallet') return handleWalletCheckout(ctx);
  if (data === 'cart_direct_payment') return showPaymentMethods(ctx, true);
  if (data === 'menu_orders') return showOrders(ctx);
  if (data === 'menu_about') return showAbout(ctx);
  if (data === 'cart_select_payment') return showPaymentMethods(ctx);

  if (data === 'pay_vfcash') return createOrderWithPayment(ctx, 'Vodafone Cash');
  if (data === 'pay_instapay') return createOrderWithPayment(ctx, 'InstaPay');
  if (data === 'pay_usdt') return createOrderWithPayment(ctx, 'USDT (TRC20)');

  // Direct Pay Now (bypasses cart)
  if (data.startsWith('buynow_')) {
    const prodId = Number(data.replace('buynow_', ''));
    return showDirectCheckout(ctx, prodId);
  }

  if (data.startsWith('direct_wallet_')) {
    const prodId = Number(data.replace('direct_wallet_', ''));
    return handleDirectWalletCheckout(ctx, prodId);
  }

  if (data.startsWith('direct_pay_vf_')) {
    const prodId = Number(data.replace('direct_pay_vf_', ''));
    return createDirectOrderWithPayment(ctx, prodId, 'Vodafone Cash');
  }

  if (data.startsWith('direct_pay_insta_')) {
    const prodId = Number(data.replace('direct_pay_insta_', ''));
    return createDirectOrderWithPayment(ctx, prodId, 'InstaPay');
  }

  if (data.startsWith('direct_pay_usdt_')) {
    const prodId = Number(data.replace('direct_pay_usdt_', ''));
    return createDirectOrderWithPayment(ctx, prodId, 'USDT (TRC20)');
  }

  if (data.startsWith('order_cancel_')) {
    const orderId = Number(data.replace('order_cancel_', ''));
    db.rejectOrder(orderId, 'Cancelled by user before payment');
    userSessions.delete(ctx.from.id);
    const cancelMsg = isAr(ctx)
      ? '❌ تم إلغاء الطلب واسترجاع المنتجات للمخزن.\n💬 للمساعدة أو طلب استرداد رصيد تواصل مع الدعم: @asmodeus_oos'
      : '❌ Order cancelled. Items restored to stock.\n💬 For refund or assistance, contact support: @asmodeus_oos';
    return ctx.editMessageText(cancelMsg, { reply_markup: getMainMenu(ctx) });
  }

  // View specific product
  if (data.startsWith('prod_')) {
    const prodId = Number(data.replace('prod_', ''));
    return showProduct(ctx, prodId);
  }

  // Add to cart
  if (data.startsWith('add_')) {
    const prodId = Number(data.replace('add_', ''));
    db.addToCart(ctx.from.id, prodId, 1);
    const p = db.getProductByIdWithStats(prodId, ctx.from.id);
    const msg = t(ctx, 'added_to_cart').replace('{name}', p.name);
    await ctx.reply(msg, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard()
        .text(t(ctx, 'btn_cart'), 'menu_cart')
        .text(t(ctx, 'keep_shopping'), 'menu_browse_products')
    });
    return;
  }

  // Delete product from cart
  if (data.startsWith('del_')) {
    const prodId = Number(data.replace('del_', ''));
    db.removeFromCart(ctx.from.id, prodId);
    return showCart(ctx);
  }

  if (data === 'cart_clear') {
    db.clearCart(ctx.from.id);
    return showCart(ctx);
  }

  // Admin Dashboard actions
  if (data === 'admin_dashboard' || data === 'admin_cancel_session') {
    if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
    const sess = userSessions.get(ctx.from.id);
    if (sess) {
      if (sess.orderId) db.releaseOrderClaim(sess.orderId, ctx.from.id);
      if (sess.reqId) db.releaseTopupClaim(sess.reqId, ctx.from.id);
      userSessions.delete(ctx.from.id);
    }
    return showAdminDashboard(ctx);
  }

  if (data === 'admin_backup') {
    if (!isAdmin(ctx.from)) return ctx.reply('⛔ Admin only.');
    try {
      const backupPath = db.backupDatabase();
      await ctx.reply('💾 **Generating SQLite snapshot...**');
      await ctx.replyWithDocument(new InputFile(backupPath), {
        caption: `📦 **Velomart Database Backup**\n📅 Created: \`${new Date().toISOString()}\``,
        parse_mode: 'Markdown'
      });
    } catch (err) {
      await ctx.reply(`⚠️ Backup failed: ${err.message}`);
    }
    return;
  }

  if (data === 'admin_pending') {
    if (!isAdmin(ctx.from)) return;
    const pending = db.getPendingOrders();
    if (pending.length === 0) {
      const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
      return ctx.editMessageText('✅ No pending orders waiting for approval.', { reply_markup: kb });
    }

    let text = `⏳ **Pending Orders Waiting for Approval:**\n━━━━━━━━━━━━━━━━━━\n`;
    const kb = new InlineKeyboard();

    for (const o of pending) {
      const buyer = o.user_handle ? `\`${o.user_handle}\`` : `\`${o.user_name || 'Buyer'}\``;
      text += `🔖 **Order \`${o.order_code}\`**\n`;
      text += `• Buyer: ${buyer} (ID: \`${o.user_id}\`)\n`;
      text += `• Amount: ${o.total_display} via ${o.payment_method}\n`;
      text += `• Status: \`${o.status}\`\n`;
      text += `• Proof: \`${o.payment_proof || 'No proof uploaded yet'}\`\n\n`;

      kb.text(`✅ Approve #${o.order_code}`, `admin_approve_${o.id}`)
        .text(`❌ Reject`, `admin_reject_${o.id}`)
        .row();
    }
    kb.text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb });
  }

  // Admin approves order -> auto-fulfill from mock/loaded credentials
  if (data.startsWith('admin_approve_')) {
    if (!isAdmin(ctx.from)) return;
    const orderId = Number(data.replace('admin_approve_', ''));

    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
    const claim = db.claimOrder(orderId, ctx.from.id, adminName);
    if (claim.error === 'already_finished') {
      return ctx.answerCallbackQuery({ text: '⚠️ Order already finished by another admin!', show_alert: true });
    }
    if (claim.error === 'locked') {
      return ctx.answerCallbackQuery({ text: `🔒 Handled by ${claim.lockedBy} right now!`, show_alert: true });
    }

    const order = db.getOrderDetails(orderId);
    if (!order) return ctx.reply('⚠️ Order not found.');

    const fulfilled = db.autoFulfillOrder(orderId);

    if (fulfilled && fulfilled.delivery_credentials) {
      const deliveryMsg = `
🎉 **Payment Verified! Here are your credentials:**
━━━━━━━━━━━━━━━━━━
🔖 **Order Code:** \`${fulfilled.order_code}\`
💰 **Total Paid:** ${fulfilled.total_display}

🔑 **YOUR CREDENTIALS / ACCESS:**
\`\`\`
${fulfilled.delivery_credentials}
\`\`\`
━━━━━━━━━━━━━━━━━━
⚠️ *Warranty & support period starts now.*
Thank you for shopping at **Velomart**! You can access this anytime via /orders.
      `.trim();

      try {
        await bot.api.sendMessage(fulfilled.user_id, deliveryMsg, { parse_mode: 'Markdown' });
        await ctx.reply(`
✅ **Order \`${fulfilled.order_code}\` Approved & Auto-Delivered!**
━━━━━━━━━━━━━━━━━━
👤 Buyer: \`${fulfilled.user_handle || fulfilled.user_name}\`
💰 Paid: **${fulfilled.total_display}**

📋 **Delivered to Buyer:**
\`\`\`
${fulfilled.delivery_credentials}
\`\`\`
━━━━━━━━━━━━━━━━━━
Buyer notified automatically!
        `.trim(), {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
        });

        // Real-time live update for other admins' chats
        await syncAdminAlerts('order', orderId, `✅ **Order \`${fulfilled.order_code}\` APPROVED & DELIVERED by ${adminName}!**\n👤 Buyer: \`${fulfilled.user_handle || fulfilled.user_name}\`\n💰 Paid: **${fulfilled.total_display}**`);
      } catch (err) {
        await ctx.reply(`⚠️ Order marked completed in DB, but could not DM buyer (${err.message}).`);
      }
      return;
    }

    userSessions.set(ctx.from.id, {
      step: 'ADMIN_ENTERING_CREDENTIALS',
      orderId: order.id,
      buyerId: order.user_id,
      orderCode: order.order_code
    });

    const itemsList = order.items.map(i => `• ${i.product_name} (${i.price_display})`).join('\n');

    await ctx.reply(`
✍️ **Fulfill Order \`${order.order_code}\`**
━━━━━━━━━━━━━━━━━━
👤 Buyer: \`${order.user_handle || order.user_name}\` (ID: \`${order.user_id}\`)
💰 Paid: **${order.total_display}**
📦 Items:
${itemsList}
━━━━━━━━━━━━━━━━━━
➡️ **Please reply with the login/credentials or license key:**
*(Format: email:password, key, or download link)*
    `.trim(), {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
    return;
  }

  // Admin rejects order
  if (data.startsWith('admin_reject_')) {
    if (!isAdmin(ctx.from)) return;
    const orderId = Number(data.replace('admin_reject_', ''));

    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
    const claim = db.claimOrder(orderId, ctx.from.id, adminName);
    if (claim.error === 'already_finished') {
      return ctx.answerCallbackQuery({ text: '⚠️ Order already finished by another admin!', show_alert: true });
    }
    if (claim.error === 'locked') {
      return ctx.answerCallbackQuery({ text: `🔒 Handled by ${claim.lockedBy} right now!`, show_alert: true });
    }

    const order = db.getOrderDetails(orderId);
    if (!order) return ctx.reply('⚠️ Order not found.');

    const rejected = db.rejectOrder(orderId, 'Payment could not be verified');

    try {
      await bot.api.sendMessage(order.user_id, `
❌ **Order \`${order.order_code}\` was Rejected.**
━━━━━━━━━━━━━━━━━━
Reason: Payment not verified or invalid receipt.
Items have been returned to store stock.

💬 **Need a refund or help?**
Contact support to request approval: @asmodeus_oos
      `.trim(), { parse_mode: 'Markdown' });
    } catch (e) {
      console.error('Failed to notify buyer:', e);
    }

    await ctx.reply(`🔴 Order \`${order.order_code}\` rejected and buyer notified. Stock restored.`, {
      reply_markup: new InlineKeyboard().text('⬅️ Admin Dashboard', 'admin_dashboard')
    });

    // Real-time live update for other admins' chats
    await syncAdminAlerts('order', orderId, `🔴 **Order \`${order.order_code}\` REJECTED by ${adminName}!**\nItems returned to stock.`);
    return;
  }

  // Admin Settings
  if (data === 'admin_set_vf') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_SET_VF' });
    return ctx.reply('📱 Send the new **Vodafone Cash Number**:\n*(Click below to abort)*', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  if (data === 'admin_set_insta') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_SET_INSTA' });
    return ctx.reply('⚡ Send the new **InstaPay Username/IPA**:\n*(Click below to abort)*', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  if (data === 'admin_set_usdt') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_SET_USDT' });
    return ctx.reply('💎 Send the new **USDT TRC20 Address**:\n*(Click below to abort)*', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  if (data === 'admin_inventory') {
    if (!isAdmin(ctx.from)) return;
    const prods = db.getAllProducts();
    let text = `📦 **Inventory Status:**\n━━━━━━━━━━━━━━━━━━\n`;
    for (const p of prods) {
      text += `• **[#${p.id}] ${p.name}**: ${p.stock > 0 ? `🟢 ${p.stock} available` : '🔴 Out of Stock'} (${p.price_display})\n`;
    }
    const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb });
  }

  if (data === 'admin_creds_pool') {
    if (!isAdmin(ctx.from)) return;
    const pool = db.getCredentialsStock();
    let text = `🔑 **Product Credential Pool:**\n━━━━━━━━━━━━━━━━━━\n`;
    for (const p of pool) {
      text += `• **[#${p.id}] ${p.name}**\n   Available: **${p.available_creds}** | Delivered: **${p.delivered_creds}** | Stock: **${p.stock}**\n`;
    }
    text += `━━━━━━━━━━━━━━━━━━\n💡 *To add credentials to any product, type:*\n\`/addstock <product_id> <login details>\``;
    const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb });
  }

  if (data === 'admin_cleanup') {
    if (!isAdmin(ctx.from)) return;
    const count = db.cleanupExpiredOrders(60);
    const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText(`🧹 Cleaned **${count}** unpaid expired orders (> 60 mins). Products restored to stock.`, { reply_markup: kb });
  }

  if (data === 'admin_reset_orders') {
    if (!isAdmin(ctx.from)) return;
    const kb = new InlineKeyboard()
      .text('⚠️ YES, Purge All Orders', 'admin_reset_orders_confirm')
      .row()
      .text('❌ Cancel', 'admin_dashboard');
    return ctx.editMessageText(
      '⚠️ **CONFIRMATION REQUIRED**\n\nAre you sure you want to purge all orders & history?\n*This will wipe all orders and reset credentials back to available.*',
      { parse_mode: 'Markdown', reply_markup: kb }
    );
  }

  if (data === 'admin_reset_orders_confirm') {
    if (!isAdmin(ctx.from)) return;
    db.purgeAllOrders();
    const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText('🗑️ **All orders & purchase history purged!**\nStock and preloaded credentials restored to available.', { parse_mode: 'Markdown', reply_markup: kb });
  }

  if (data === 'admin_pending_topups') {
    if (!isAdmin(ctx.from)) return;
    const pending = db.getPendingTopups();
    if (pending.length === 0) {
      const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
      return ctx.editMessageText('✅ No pending wallet top-up requests.', { reply_markup: kb });
    }

    let text = `⏳ **Pending Wallet Top-ups:**\n━━━━━━━━━━━━━━━━━━\n`;
    const kb = new InlineKeyboard();

    for (const t of pending) {
      const u = t.user_handle ? `\`${t.user_handle}\`` : `\`${t.user_name || 'User'}\``;
      text += `🔖 **Request \`${t.request_code}\`**\n`;
      text += `• User: ${u} (ID: \`${t.user_id}\`)\n`;
      text += `• Method: ${t.payment_method}\n`;
      text += `• Currency: ${t.currency}\n`;
      text += `• Proof: \`${t.proof || 'No proof yet'}\`\n\n`;

      kb.text(`💳 Credit #${t.request_code}`, `admin_topup_credit_${t.id}`)
        .text(`❌ Reject`, `admin_topup_reject_${t.id}`)
        .row();
    }
    kb.text('⬅️ Back to Admin', 'admin_dashboard');
    return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb });
  }

  if (data.startsWith('admin_topup_credit_')) {
    if (!isAdmin(ctx.from)) return;
    const reqId = Number(data.replace('admin_topup_credit_', ''));

    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
    const claim = db.claimTopup(reqId, ctx.from.id, adminName);
    if (claim.error === 'already_finished') {
      return ctx.answerCallbackQuery({ text: '⚠️ Top-up already processed by another admin!', show_alert: true });
    }
    if (claim.error === 'locked') {
      return ctx.answerCallbackQuery({ text: `🔒 Handled by ${claim.lockedBy} right now!`, show_alert: true });
    }

    const req = db.getTopupRequest(reqId);
    if (!req) return ctx.reply('⚠️ Top-up request not found.');

    userSessions.set(ctx.from.id, {
      step: 'ADMIN_ENTERING_TOPUP_AMOUNT',
      reqId: req.id,
      targetUserId: req.user_id,
      requestCode: req.request_code,
      defaultCurrency: req.currency || (req.payment_method.includes('USDT') ? 'USD' : 'EGP')
    });

    return ctx.reply(`
💰 **Credit Wallet for User:** \`${req.user_handle || req.user_name}\` (ID: \`${req.user_id}\`)
━━━━━━━━━━━━━━━━━━
Request: \`${req.request_code}\` via **${req.payment_method}**
Default Currency: **${req.currency}**
Proof: \`${req.proof || 'Attached'}\`
━━━━━━━━━━━━━━━━━━
➡️ **Reply with the amount to credit:**
*Examples:* \`10 USD\` or \`500 EGP\` or simply \`500\` (uses default currency)
    `.trim(), {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
    });
  }

  if (data.startsWith('admin_topup_reject_')) {
    if (!isAdmin(ctx.from)) return;
    const reqId = Number(data.replace('admin_topup_reject_', ''));

    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
    const claim = db.claimTopup(reqId, ctx.from.id, adminName);
    if (claim.error === 'already_finished') {
      return ctx.answerCallbackQuery({ text: '⚠️ Top-up already processed by another admin!', show_alert: true });
    }
    if (claim.error === 'locked') {
      return ctx.answerCallbackQuery({ text: `🔒 Handled by ${claim.lockedBy} right now!`, show_alert: true });
    }

    const req = db.rejectTopup(reqId, ctx.from.id);
    if (!req) return ctx.reply('⚠️ Top-up request not found or already processed.');

    try {
      await bot.api.sendMessage(req.user_id, `❌ **Wallet Top-Up Request \`${req.request_code}\` Rejected.**\nReason: Payment proof could not be verified. Please contact support.`, { parse_mode: 'Markdown' });
    } catch {}

    await ctx.reply(`🔴 Top-up request \`${req.request_code}\` rejected. User notified.`, {
      reply_markup: new InlineKeyboard().text('⬅️ Admin Dashboard', 'admin_dashboard')
    });

    // Real-time live update for other admins' chats
    await syncAdminAlerts('topup', reqId, `🔴 **Top-Up \`${req.request_code}\` REJECTED by ${adminName}!**`);
    return;
  }

  // Admin Product Catalog Management
  if (data === 'admin_products_manage') {
    if (!isAdmin(ctx.from)) return;
    return showAdminProductsManage(ctx);
  }

  if (data.startsWith('admin_prod_view_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_prod_view_', ''));
    return showAdminProductDetail(ctx, prodId);
  }

  if (data.startsWith('admin_ptoggle_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_ptoggle_', ''));
    const p = db.db.prepare('SELECT is_active FROM products WHERE id = ?').get(prodId);
    if (p) {
      const newActive = p.is_active === 0 ? 1 : 0;
      db.updateProduct(prodId, { is_active: newActive }, ctx.from.id, ctx.from.username);
    }
    return showAdminProductDetail(ctx, prodId);
  }

  if (data.startsWith('admin_parchive_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_parchive_', ''));
    const p = db.db.prepare('SELECT deleted_at FROM products WHERE id = ?').get(prodId);
    if (p) {
      if (p.deleted_at) {
        db.restoreProduct(prodId, ctx.from.id, ctx.from.username);
      } else {
        db.archiveProduct(prodId, ctx.from.id, ctx.from.username);
      }
    }
    return showAdminProductDetail(ctx, prodId);
  }

  if (data.startsWith('admin_pedit_name_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_pedit_name_', ''));
    userSessions.set(ctx.from.id, { step: 'ADMIN_PEDIT_NAME', prodId });
    return ctx.reply('✏️ **Send new product name:**', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', `admin_prod_view_${prodId}`)
    });
  }

  if (data.startsWith('admin_pedit_price_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_pedit_price_', ''));
    userSessions.set(ctx.from.id, { step: 'ADMIN_PEDIT_PRICE', prodId });
    return ctx.reply('💵 **Send new price:**\nFormat: `USD_Price | Price_Display`\nExample: `5.00 | 250 EGP`', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', `admin_prod_view_${prodId}`)
    });
  }

  if (data.startsWith('admin_pedit_stock_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_pedit_stock_', ''));
    userSessions.set(ctx.from.id, { step: 'ADMIN_PEDIT_STOCK', prodId });
    return ctx.reply('📦 **Send new numerical stock amount:** (e.g. `25`)', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', `admin_prod_view_${prodId}`)
    });
  }

  if (data.startsWith('admin_padd_stock_')) {
    if (!isAdmin(ctx.from)) return;
    const prodId = Number(data.replace('admin_padd_stock_', ''));
    userSessions.set(ctx.from.id, { step: 'ADMIN_PADD_STOCK', prodId });
    return ctx.reply('🔑 **Send credentials to add (one per line):**\nExample:\nuser1@mail.com:pass1\nuser2@mail.com:pass2', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', `admin_prod_view_${prodId}`)
    });
  }

  if (data === 'admin_add_product') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_ADD_PRODUCT' });
    return ctx.reply('➕ **Add New Product**\n━━━━━━━━━━━━━━━━━━\nSend details in format:\n`Name | Category | USD_Price | Display_Price | Initial_Stock`\n\nExample:\n`NordVPN 1 Year | VPN | 6.00 | 300 EGP | 10`', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_products_manage')
    });
  }

  if (data === 'admin_search_cred') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_SEARCHING_CRED' });
    return ctx.reply('🔍 **Search Credentials Vault:**\nSend substring (e.g. email, user, or key fragment):', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_dashboard')
    });
  }

  if (data === 'admin_receipts_prompt') {
    if (!isAdmin(ctx.from)) return;
    userSessions.set(ctx.from.id, { step: 'ADMIN_ENTERING_RECEIPT_USER' });
    return ctx.reply('🧾 **User Receipt Dossier:**\nSend the Telegram User ID (numeric, e.g. `1197283910`):', {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_dashboard')
    });
  }

  if (data === 'admin_audit_logs') {
    if (!isAdmin(ctx.from)) return;
    const logs = db.getAuditLogs(15);
    let text = `📜 **Admin Audit Logs (Recent 15):**\n━━━━━━━━━━━━━━━━━━\n`;
    if (logs.length === 0) {
      text += `No audit log entries recorded yet.\n`;
    } else {
      for (const l of logs) {
        text += `• \`${l.created_at.slice(11, 19)}\` [${l.action}] by \`${l.admin_name || l.admin_id}\`\n  Target: ${l.target_entity} #${l.target_id || ''} - ${l.details || ''}\n`;
      }
    }
    const kb = new InlineKeyboard().text('⬅️ Back to Admin', 'admin_dashboard');
    if (ctx.callbackQuery) {
      return ctx.editMessageText(text.trim(), { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text.trim(), { parse_mode: 'Markdown', reply_markup: kb }));
    }
    return ctx.reply(text.trim(), { parse_mode: 'Markdown', reply_markup: kb });
  }

  if (data === 'admin_rate_refresh' || data === 'admin_rate_view') {
    if (!isAdmin(ctx.from)) return;
    await ctx.answerCallbackQuery({ text: '⏳ Fetching latest CBE rates...' }).catch(() => {});
    await cur.syncRate();
    const r = cur.getRate();
    const text = `
💱 **Central Bank of Egypt (CBE) Live Rate**
━━━━━━━━━━━━━━━━━━
🏦 **CBE Official Rate:** 1 USD = \`${r.baseRate} EGP\`
📈 **Store Bank Margin (+0.018):** \`+${r.markupPercent}%\`
⚡ **Effective Store Rate:** 1 USD = \`${r.effectiveRate} EGP\`
🕒 **Updated:** \`${r.updatedAt ? r.updatedAt.slice(0, 19).replace('T', ' ') : 'Live'}\`
━━━━━━━━━━━━━━━━━━
Rate synced successfully! All EGP conversions active.
    `.trim();
    const kb = new InlineKeyboard()
      .text('🔄 Refresh Again', 'admin_rate_refresh')
      .text('⬅️ Admin Dashboard', 'admin_dashboard');
    if (ctx.callbackQuery) {
      return ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb }));
    }
    return ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb });
  }
});

// Photo uploads (Payment receipts & Wallet Top-ups)
bot.on('message:photo', async (ctx) => {
  const userId = ctx.from.id;
  let session = userSessions.get(userId);

  // 1. Check wallet topup request
  let topupId = session && session.topupId;
  let topupCode = session && session.requestCode;

  if (!topupId && (!session || session.step === 'AWAITING_TOPUP_PROOF')) {
    const activeTopup = db.db.prepare("SELECT * FROM topup_requests WHERE user_id = ? AND status IN ('awaiting_proof', 'awaiting_approval') ORDER BY id DESC LIMIT 1").get(userId);
    if (activeTopup) {
      topupId = activeTopup.id;
      topupCode = activeTopup.request_code;
    }
  }

  if (topupId && (session?.step === 'AWAITING_TOPUP_PROOF' || !session?.orderId)) {
    const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    db.attachTopupProof(topupId, `[Photo Screenshot: ${fileId}]`);
    userSessions.delete(userId);

    const replyMsg = isAr(ctx)
      ? `⏳ **تم استلام إثبات شحن المحفظة بنجاح!**\n━━━━━━━━━━━━━━━━━━\nطلب الشحن: \`${topupCode}\`\nيتم التحقق من التحويل بواسطة الإدارة وسيتم إضافة الرصيد إلى محفظتك فوراً!`
      : `⏳ **Wallet Top-Up Screenshot Received!**\n━━━━━━━━━━━━━━━━━━\nRequest: \`${topupCode}\`\nAdmin is verifying your payment and will credit your wallet balance shortly!`;

    await ctx.reply(replyMsg, { parse_mode: 'Markdown', reply_markup: getMainMenu(ctx) });

    const req = db.getTopupRequest(topupId);
    const adminIds = db.getAllAdminIds();
    const kb = new InlineKeyboard()
      .text('💳 Credit Balance', `admin_topup_credit_${req.id}`)
      .text('❌ Reject', `admin_topup_reject_${req.id}`);

    await Promise.allSettled(adminIds.map(async (admId) => {
      try {
        const sent = await bot.api.sendPhoto(admId, fileId, {
          caption: `
🔔 **NEW WALLET TOP-UP PROOF!**
━━━━━━━━━━━━━━━━━━
🔖 **Request:** \`${req.request_code}\`
👤 **User:** \`${req.user_handle || req.user_name}\` (\`${req.user_id}\`)
💳 **Method:** ${req.payment_method}
━━━━━━━━━━━━━━━━━━
Click below to approve and enter amount to credit:
          `.trim(),
          parse_mode: 'Markdown',
          reply_markup: kb
        });
        if (sent) db.recordAdminNotification('topup', req.id, admId, sent.message_id, 'photo');
      } catch (err) {
        console.error(`Error alerting admin ${admId}:`, err);
      }
    }));
    return;
  }

  // 2. Check regular order payment proof
  let orderId = session && session.orderId;
  let orderCode = session && session.orderCode;

  if (!orderId) {
    const activeOrder = db.db.prepare("SELECT * FROM orders WHERE user_id = ? AND status IN ('pending_payment', 'awaiting_approval') ORDER BY id DESC LIMIT 1").get(userId);
    if (activeOrder) {
      orderId = activeOrder.id;
      orderCode = activeOrder.order_code;
    }
  }

  if (orderId) {
    const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    db.attachPaymentProof(orderId, `[Photo Screenshot: ${fileId}]`);
    userSessions.delete(userId);

    const replyMsg = t(ctx, 'proof_received').replace('{orderCode}', orderCode);
    await ctx.reply(replyMsg, {
      parse_mode: 'Markdown',
      reply_markup: getMainMenu(ctx)
    });

    const adminIds = db.getAllAdminIds();
    const order = db.getOrderDetails(orderId);
    const kb = new InlineKeyboard()
      .text(`✅ Approve & Deliver`, `admin_approve_${order.id}`)
      .text(`❌ Reject`, `admin_reject_${order.id}`);

    await Promise.allSettled(adminIds.map(async (admId) => {
      try {
        const sent = await bot.api.sendPhoto(admId, fileId, {
          caption: `
🔔 **PAYMENT PROOF SUBMITTED!**
━━━━━━━━━━━━━━━━━━
🔖 **Order:** \`${order.order_code}\`
👤 **Buyer:** \`${order.user_handle || order.user_name}\` (\`${order.user_id}\`)
💰 **Total:** ${order.total_display}
💳 **Method:** ${order.payment_method}
━━━━━━━━━━━━━━━━━━
Click below to approve and auto-deliver credentials:
          `.trim(),
          parse_mode: 'Markdown',
          reply_markup: kb
        });
        if (sent) db.recordAdminNotification('order', order.id, admId, sent.message_id, 'photo');
      } catch (err) {
        console.error(`Error alerting admin ${admId}:`, err);
      }
    }));
    return;
  }
});

// Text messages
bot.on('message:text', async (ctx) => {
  const userId = ctx.from.id;
  const session = userSessions.get(userId);
  const text = ctx.message.text.trim();

  // Search query input
  if (session && session.step === 'SEARCH_QUERY') {
    userSessions.delete(userId);
    return showSearchResults(ctx, text);
  }

  // 0. Admin entering top-up credit amount
  if (session && session.step === 'ADMIN_ENTERING_TOPUP_AMOUNT') {
    const { reqId, targetUserId, requestCode, defaultCurrency } = session;
    const match = text.match(/^([0-9]+(?:\.[0-9]{1,2})?)\s*(USD|EGP)?$/i);
    if (!match || isNaN(Number(match[1])) || Number(match[1]) <= 0) {
      return ctx.reply('⚠️ Please reply with exact amount only (e.g. `10 USD`, `500 EGP`, or simply `500`).\nClick below to abort:', {
        parse_mode: 'Markdown',
        reply_markup: new InlineKeyboard().text('❌ Cancel', 'admin_cancel_session')
      });
    }

    const amount = Number(match[1]);
    const currency = (match[2] || defaultCurrency || 'USD').toUpperCase();

    const res = db.approveTopup({ requestId: reqId, amount, currency, adminId: ctx.from.id });
    userSessions.delete(userId);

    if (!res) {
      return ctx.reply('⚠️ Top-up request was already approved or rejected.');
    }

    const newBal = `$${res.wallet.balance_usd.toFixed(2)} | ${res.wallet.balance_egp} EGP`;

    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);

    await ctx.reply(`✅ **Successfully credited +${amount} ${currency} to User \`${targetUserId}\`!**\nNew Balance: \`${newBal}\``, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
    });

    // Sync live across all admin chats
    await syncAdminAlerts('topup', reqId, `✅ **Top-Up \`${requestCode}\` APPROVED (+${amount} ${currency}) by ${adminName}!**\n👤 User: \`${targetUserId}\``);

    bot.api.sendMessage(targetUserId, `
🎉 **Wallet Recharge Approved!**
━━━━━━━━━━━━━━━━━━
🔖 Request: \`${requestCode}\`
💰 Credited: **+${amount} ${currency}**
👛 New Balance: \`${newBal}\`
━━━━━━━━━━━━━━━━━━
You can now make instant purchases via /catalog or /wallet!
    `.trim(), {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('🛍️ Browse Products', 'menu_browse_products').text('👛 My Wallet', 'menu_wallet')
    }).catch(() => {});
    return;
  }

  // 1. Check wallet top-up text proof
  let topupId = session && session.topupId;
  let topupCode = session && session.requestCode;

  if (!topupId && (!session || session.step === 'AWAITING_TOPUP_PROOF')) {
    const activeTopup = db.db.prepare("SELECT * FROM topup_requests WHERE user_id = ? AND status IN ('awaiting_proof', 'awaiting_approval') ORDER BY id DESC LIMIT 1").get(userId);
    if (activeTopup) {
      topupId = activeTopup.id;
      topupCode = activeTopup.request_code;
    }
  }

  if (topupId && (session?.step === 'AWAITING_TOPUP_PROOF' || (!session?.orderId && !session?.step))) {
    db.attachTopupProof(topupId, text);
    userSessions.delete(userId);

    const replyMsg = isAr(ctx)
      ? `⏳ **تم استلام بيانات إثبات شحن المحفظة!**\n━━━━━━━━━━━━━━━━━━\nطلب الشحن: \`${topupCode}\`\nالمرجع: \`${safeCode(text)}\`\nسيتم مراجعة التحويل وإضافة الرصيد إلى محفظتك فور التأكيد!`
      : `⏳ **Wallet Top-Up Reference Received!**\n━━━━━━━━━━━━━━━━━━\nRequest: \`${topupCode}\`\nReference: \`${safeCode(text)}\`\nAdmin is verifying your payment and will credit your wallet shortly!`;

    await ctx.reply(replyMsg, { parse_mode: 'Markdown', reply_markup: getMainMenu(ctx) });

    const req = db.getTopupRequest(topupId);
    const adminIds = db.getAllAdminIds();
    const kb = new InlineKeyboard()
      .text('💳 Credit Balance', `admin_topup_credit_${req.id}`)
      .text('❌ Reject', `admin_topup_reject_${req.id}`);

    await Promise.allSettled(adminIds.map(async (admId) => {
      try {
        const sent = await bot.api.sendMessage(admId, `
🔔 **NEW WALLET TOP-UP PROOF (TEXT)!**
━━━━━━━━━━━━━━━━━━
🔖 **Request:** \`${req.request_code}\`
👤 **User:** \`${safeCode(req.user_handle || req.user_name)}\` (\`${req.user_id}\`)
💳 **Method:** ${req.payment_method}
📄 **Reference:** \`${safeCode(text)}\`
━━━━━━━━━━━━━━━━━━
Click below to approve and enter amount to credit:
        `.trim(), {
          parse_mode: 'Markdown',
          reply_markup: kb
        });
        if (sent) db.recordAdminNotification('topup', req.id, admId, sent.message_id, 'text');
      } catch (err) {
        console.error(`Error alerting admin ${admId}:`, err);
      }
    }));
    return;
  }

  // 2. Check regular order payment text proof
  let orderId = session && session.orderId;
  let orderCode = session && session.orderCode;

  if (!orderId && !isAdmin(ctx.from)) {
    const activeOrder = db.db.prepare("SELECT * FROM orders WHERE user_id = ? AND status IN ('pending_payment', 'awaiting_approval') ORDER BY id DESC LIMIT 1").get(userId);
    if (activeOrder) {
      orderId = activeOrder.id;
      orderCode = activeOrder.order_code;
    }
  }

  // Buyer text payment proof
  if (orderId && (!session || session.step === 'AWAITING_PAYMENT_PROOF')) {
    db.attachPaymentProof(orderId, text);
    userSessions.delete(userId);

    const replyMsg = t(ctx, 'proof_text_received').replace('{orderCode}', orderCode).replace('{ref}', safeCode(text));
    await ctx.reply(replyMsg, {
      parse_mode: 'Markdown',
      reply_markup: getMainMenu(ctx)
    });

    const adminIds = db.getAllAdminIds();
    const order = db.getOrderDetails(orderId);
    const kb = new InlineKeyboard()
      .text(`✅ Approve & Deliver`, `admin_approve_${order.id}`)
      .text(`❌ Reject`, `admin_reject_${order.id}`);

    await Promise.allSettled(adminIds.map(async (admId) => {
      try {
        const sent = await bot.api.sendMessage(admId, `
🔔 **PAYMENT PROOF / REFERENCE (TEXT)!**
━━━━━━━━━━━━━━━━━━
🔖 **Order:** \`${order.order_code}\`
👤 **Buyer:** \`${safeCode(order.user_handle || order.user_name)}\` (\`${order.user_id}\`)
💰 **Total:** ${order.total_display}
💳 **Method:** ${order.payment_method}
📄 **Proof Reference:** \`${safeCode(text)}\`
━━━━━━━━━━━━━━━━━━
Click below to approve and auto-deliver credentials:
        `.trim(), {
          parse_mode: 'Markdown',
          reply_markup: kb
        });
        if (sent) db.recordAdminNotification('order', order.id, admId, sent.message_id, 'text');
      } catch (err) {
        console.error(`Error alerting admin ${admId}:`, err);
      }
    }));
    return;
  }

  // Admin manual entry fallback
  if (session && session.step === 'ADMIN_ENTERING_CREDENTIALS') {
    const { orderId, buyerId, orderCode } = session;
    const adminName = ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || `Admin_${ctx.from.id}`);
    const order = db.approveAndDeliverOrder(orderId, text, `Manual delivery by ${adminName}`);
    userSessions.delete(userId);

    const deliveryMsg = `
🎉 **Payment Verified! Here are your credentials:**
━━━━━━━━━━━━━━━━━━
🔖 **Order Code:** \`${orderCode}\`
💰 **Total Paid:** ${order.total_display}

🔑 **YOUR CREDENTIALS / ACCESS:**
\`\`\`
${text}
\`\`\`
━━━━━━━━━━━━━━━━━━
⚠️ *Warranty & support period starts now.*
Thank you for shopping at **Velomart**! You can access this anytime via /orders.
    `.trim();

    try {
      await bot.api.sendMessage(buyerId, deliveryMsg, { parse_mode: 'Markdown' });
      await ctx.reply(`✅ **Successfully delivered credentials to buyer for order \`${orderCode}\`!**`, {
        reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
      });
      // Sync across all admins
      await syncAdminAlerts('order', orderId, `✅ **Order \`${orderCode}\` MANUALLY DELIVERED by ${adminName}!**\n👤 Buyer: \`${buyerId}\``);
    } catch (err) {
      await ctx.reply(`⚠️ Delivered in DB, but could not DM buyer (${err.message}).`);
    }
    return;
  }

  // Admin settings updates
  if (session && session.step === 'ADMIN_SET_VF') {
    db.setSetting('vodafone_cash', text);
    userSessions.delete(userId);
    return ctx.reply(`✅ Vodafone Cash updated to: \`${text}\``, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
    });
  }

  if (session && session.step === 'ADMIN_SET_INSTA') {
    db.setSetting('instapay', text);
    userSessions.delete(userId);
    return ctx.reply(`✅ InstaPay updated to: \`${text}\``, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
    });
  }

  if (session && session.step === 'ADMIN_SET_USDT') {
    db.setSetting('usdt_trc20', text);
    userSessions.delete(userId);
    return ctx.reply(`✅ USDT Address updated to: \`${text}\``, {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard().text('🛠️ Admin Dashboard', 'admin_dashboard')
    });
  }

  // Admin Product Catalog Management Steps
  if (session && session.step === 'ADMIN_PEDIT_NAME') {
    const { prodId } = session;
    userSessions.delete(userId);
    db.updateProduct(prodId, { name: text }, ctx.from.id, ctx.from.username);
    await ctx.reply(`✅ Product name updated to: *${text}*`, { parse_mode: 'Markdown' });
    return showAdminProductDetail(ctx, prodId);
  }

  if (session && session.step === 'ADMIN_PEDIT_PRICE') {
    const { prodId } = session;
    userSessions.delete(userId);
    const parts = text.split('|').map(s => s.trim());
    const price = parseFloat(parts[0]);
    if (isNaN(price) || price < 0) {
      return ctx.reply('⚠️ Invalid price number.');
    }
    const priceDisplay = parts[1] || `$${price.toFixed(2)}`;
    db.updateProduct(prodId, { price, price_display: priceDisplay }, ctx.from.id, ctx.from.username);
    await ctx.reply(`✅ Price updated to: *$${price.toFixed(2)} (${priceDisplay})*`, { parse_mode: 'Markdown' });
    return showAdminProductDetail(ctx, prodId);
  }

  if (session && session.step === 'ADMIN_PEDIT_STOCK') {
    const { prodId } = session;
    userSessions.delete(userId);
    const stock = parseInt(text, 10);
    if (isNaN(stock) || stock < 0) {
      return ctx.reply('⚠️ Invalid stock number.');
    }
    db.updateProduct(prodId, { stock }, ctx.from.id, ctx.from.username);
    await ctx.reply(`✅ Stock updated to: *${stock}*`, { parse_mode: 'Markdown' });
    return showAdminProductDetail(ctx, prodId);
  }

  if (session && session.step === 'ADMIN_PADD_STOCK') {
    const { prodId } = session;
    userSessions.delete(userId);
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const count = db.addCredentials(prodId, lines);
    await ctx.reply(`✅ Added *${count}* credentials to product #${prodId}!`, { parse_mode: 'Markdown' });
    return showAdminProductDetail(ctx, prodId);
  }

  if (session && session.step === 'ADMIN_ADD_PRODUCT') {
    userSessions.delete(userId);
    const parts = text.split('|').map(s => s.trim());
    if (parts.length < 3) {
      return ctx.reply('⚠️ Format: `Name | Category | USD_Price | Display_Price | Initial_Stock`', {
        parse_mode: 'Markdown',
        reply_markup: new InlineKeyboard().text('⬅️ Back to Products', 'admin_products_manage')
      });
    }
    const name = parts[0];
    const catName = parts[1] || 'General';
    const price = parseFloat(parts[2]) || 1.0;
    const priceDisplay = parts[3] || `$${price.toFixed(2)}`;
    const stock = parseInt(parts[4] || '0', 10);

    const newProd = db.addProduct({
      name,
      categoryName: catName,
      price,
      priceDisplay,
      stock,
      description: `Added by admin ${ctx.from.username || ctx.from.id}`
    }, ctx.from.id, ctx.from.username);

    await ctx.reply(`✅ Product *${name}* added successfully with ID #${newProd.id}!`, { parse_mode: 'Markdown' });
    return showAdminProductDetail(ctx, newProd.id);
  }

  if (session && session.step === 'ADMIN_SEARCHING_CRED') {
    userSessions.delete(userId);
    return showCredentialSearchResults(ctx, text);
  }

  if (session && session.step === 'ADMIN_ENTERING_RECEIPT_USER') {
    userSessions.delete(userId);
    const targetId = parseInt(text, 10);
    if (isNaN(targetId)) {
      return ctx.reply('⚠️ Please provide a valid numeric Telegram User ID.');
    }
    return showUserReceiptDossier(ctx, targetId);
  }
});

module.exports = bot;
