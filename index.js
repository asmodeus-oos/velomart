require('dotenv').config();
const bot = require('./bot');
const app = require('./server');
const cur = require('./currency');

// Start automated CBE currency exchange rate refresh worker (every 15 mins)
cur.setBotInstance(bot);
cur.startAutoRefresh(15);

const PORT = process.env.PORT || 3000;

// Start Express REST API
const server = app.listen(PORT, () => {
  console.log(`🌐 Velomart Web REST API running on http://localhost:${PORT}`);
  console.log(`📦 Endpoints:`);
  console.log(`   - GET  http://localhost:${PORT}/api/categories`);
  console.log(`   - GET  http://localhost:${PORT}/api/products`);
  console.log(`   - GET  http://localhost:${PORT}/api/cart/:userId`);
  console.log(`   - POST http://localhost:${PORT}/api/checkout`);
});

// Start Telegram Bot Polling
bot.start({
  onStart: async (botInfo) => {
    console.log(`🤖 Telegram Bot @${botInfo.username} started successfully!`);
    
    // Sync Telegram bot profile settings
    try {
      await bot.api.setMyName('Velomart');
      await bot.api.setMyShortDescription('🛍️ Velomart - Instant Digital Subscriptions & Tools Store');
      await bot.api.setMyDescription('👋 Welcome to Velomart!\n\nInstant delivery for AI accounts, creative tools & VPNs.\nPay with Vodafone Cash, InstaPay, USDT or Bot Wallet with live Central Bank of Egypt exchange rates.');
      console.log('👑 Telegram Bot Profile Name and Descriptions synced to Velomart!');
    } catch (e) {
      console.error('Failed to sync bot profile info:', e.message);
    }

    // Register global Telegram [Menu ☰] button
    try {
      await bot.api.setMyCommands([
        { command: 'start', description: '🏠 Open Store Main Menu' },
        { command: 'catalog', description: '🛍️ Browse Products & Inventory' },
        { command: 'search', description: '🔍 Search products' },
        { command: 'cart', description: '🛒 View Cart & Checkout' },
        { command: 'wallet', description: '💰 My Wallet & Balance' },
        { command: 'topup', description: '➕ Recharge Wallet Balance' },
        { command: 'orders', description: '📦 Track My Orders' },
        { command: 'rate', description: '💱 Central Bank Live Exchange Rate' },
        { command: 'replace', description: '🛡️ Warranty Replacement (Admin)' },
        { command: 'receipts', description: '🧾 User Receipt Dossier (Admin)' },
        { command: 'searchcred', description: '🔍 Search Credential Vault (Admin)' },
        { command: 'refund', description: '💸 Process Order Refund (Admin)' },
        { command: 'backup', description: '💾 Download DB Snapshot (Admin)' },
        { command: 'admin', description: '🛠️ Admin Dashboard' },
        { command: 'help', description: '💡 Help & Support' }
      ]);
      console.log('📋 Telegram Command Menu [Menu ☰] registered globally!');
    } catch (err) {
      console.error('Failed to register commands:', err.message);
    }
  }
});

// Graceful shutdown
process.once('SIGINT', () => {
  console.log('\nShutting down Velomart services...');
  bot.stop();
  server.close();
  process.exit(0);
});

process.once('SIGTERM', () => {
  bot.stop();
  server.close();
  process.exit(0);
});

