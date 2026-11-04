const db = require('./db');

// Central Bank of Egypt (CBE) Live Currency Auto-Update Service
// Formula: CBE base exchange rate + 1.8% markup (ratio 0.018)

const FALLBACK_CBE_USD_RATE = 55.51; // Official CBE baseline
const DEFAULT_MARKUP_PERCENT = 1.8;  // + 1.8% bank margin (+0.018)
const DEFAULT_UPDATE_INTERVAL_MINS = 15; // Auto-update every 15 minutes

let cachedRate = null;
let lastFetchTime = 0;
let refreshTimer = null;
let botInstance = null;

function setBotInstance(bot) {
  botInstance = bot;
}

/**
 * Multi-source fallback fetcher for Central Bank of Egypt / USD->EGP rates
 */
async function fetchLiveCbeRate() {
  const sources = [
    {
      name: 'Open ER-API (CBE Live Feed)',
      url: 'https://open.er-api.com/v6/latest/USD',
      extract: (data) => data && data.rates && data.rates.EGP
    },
    {
      name: 'ExchangeRate-API',
      url: 'https://api.exchangerate-api.com/v4/latest/USD',
      extract: (data) => data && data.rates && data.rates.EGP
    },
    {
      name: 'Currency-API (jsDelivr CDN)',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      extract: (data) => data && data.usd && data.usd.egp
    },
    {
      name: 'Currency-API (Cloudflare Pages)',
      url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
      extract: (data) => data && data.usd && data.usd.egp
    }
  ];

  for (const src of sources) {
    try {
      const res = await fetch(src.url, {
        headers: { 'User-Agent': 'Velomart-Bot/2.0' },
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        const json = await res.json();
        const rate = src.extract(json);
        if (typeof rate === 'number' && rate >= 30 && rate <= 150) {
          return { rate: Number(rate.toFixed(4)), source: src.name };
        }
      }
    } catch (e) {
      // Try next source
    }
  }

  // Fallback to database cached rate or baseline
  const dbSaved = db.getSetting('cbe_usd_rate_base');
  const baseRate = dbSaved ? parseFloat(dbSaved) : FALLBACK_CBE_USD_RATE;
  return { rate: baseRate, source: 'DB_CACHE_FALLBACK' };
}

/**
 * Syncs the latest rate, saves history, alerts admins on rate shift
 */
async function syncRate(isManual = false) {
  try {
    const { rate: baseRate, source } = await fetchLiveCbeRate();
    const markupSetting = db.getSetting('cbe_markup_percent');
    const markupPercent = markupSetting ? parseFloat(markupSetting) : DEFAULT_MARKUP_PERCENT;
    const effectiveRate = Number((baseRate * (1 + markupPercent / 100)).toFixed(4));

    const oldEffective = parseFloat(db.getSetting('cbe_usd_rate_effective') || '0');
    const rateChanged = Math.abs(effectiveRate - oldEffective) >= 0.005;

    // Save active settings
    db.setSetting('cbe_usd_rate_base', String(baseRate));
    db.setSetting('cbe_markup_percent', String(markupPercent));
    db.setSetting('cbe_usd_rate_effective', String(effectiveRate));
    db.setSetting('cbe_rate_updated_at', new Date().toISOString());
    db.setSetting('cbe_rate_source', source);

    // Save history record
    db.recordRateHistory(baseRate, markupPercent, effectiveRate, source);

    cachedRate = {
      baseRate,
      markupPercent,
      effectiveRate,
      updatedAt: new Date().toISOString(),
      source
    };
    lastFetchTime = Date.now();

    console.log(`💱 [Currency Auto-Update] 1 USD = ${effectiveRate} EGP (Base: ${baseRate} + ${markupPercent}%) via ${source}`);

    // If rate changed significantly or manual check requested, alert admins
    if (rateChanged && oldEffective > 0) {
      db.recordAuditLog({
        adminId: 0,
        adminName: 'AUTO_SYNC_WORKER',
        action: 'CBE_RATE_CHANGED',
        targetEntity: 'currency',
        targetId: 'USD_EGP',
        details: { oldEffective, newEffective: effectiveRate, baseRate, markupPercent, source }
      });

      if (botInstance) {
        const adminIds = db.getAllAdminIds();
        const diff = Number((effectiveRate - oldEffective).toFixed(4));
        const diffStr = diff > 0 ? `+${diff}` : `${diff}`;
        const alertMsg = `
🔔 **Central Bank of Egypt (CBE) Rate Auto-Updated!**
━━━━━━━━━━━━━━━━━━
🏦 **New Base Rate:** \`1 USD = ${baseRate} EGP\`
📈 **Margin (+0.018):** \`+${markupPercent}%\`
⚡ **New Effective Rate:** \`1 USD = ${effectiveRate} EGP\` (${diffStr} EGP)
📡 **Source:** ${source}
🕒 **Timestamp:** \`${new Date().toISOString().slice(11, 19)} UTC\`
━━━━━━━━━━━━━━━━━━
All store prices and payment conversions updated automatically!
        `.trim();

        Promise.allSettled(adminIds.map(admId =>
          botInstance.api.sendMessage(admId, alertMsg, { parse_mode: 'Markdown' })
        )).catch(() => {});
      }
    }

    return cachedRate;
  } catch (err) {
    console.error('[Currency Auto-Update Error]', err.message);
    return getRate();
  }
}

/**
 * Get current active exchange rate with auto-stale trigger
 */
function getRate() {
  const intervalMins = parseInt(db.getSetting('cbe_update_interval_mins') || String(DEFAULT_UPDATE_INTERVAL_MINS), 10);
  const maxAgeMs = intervalMins * 60 * 1000;

  // If stale, trigger async background refresh
  if (!cachedRate || (Date.now() - lastFetchTime > maxAgeMs)) {
    syncRate().catch(() => {});
  }

  if (cachedRate) return cachedRate;

  const baseSaved = db.getSetting('cbe_usd_rate_base');
  const markupSaved = db.getSetting('cbe_markup_percent');
  const effSaved = db.getSetting('cbe_usd_rate_effective');
  const updatedSaved = db.getSetting('cbe_rate_updated_at');
  const srcSaved = db.getSetting('cbe_rate_source');

  const baseRate = baseSaved ? parseFloat(baseSaved) : FALLBACK_CBE_USD_RATE;
  const markupPercent = markupSaved ? parseFloat(markupSaved) : DEFAULT_MARKUP_PERCENT;
  const effectiveRate = effSaved ? parseFloat(effSaved) : Number((baseRate * (1 + markupPercent / 100)).toFixed(4));

  cachedRate = {
    baseRate,
    markupPercent,
    effectiveRate,
    updatedAt: updatedSaved || new Date().toISOString(),
    source: srcSaved || 'Settings DB'
  };
  return cachedRate;
}

/**
 * Convert USD to EGP with CBE + markup rate
 */
function usdToEgp(amountUsd) {
  const { effectiveRate } = getRate();
  return Number((amountUsd * effectiveRate).toFixed(2));
}

/**
 * Convert EGP to USD with CBE + markup rate
 */
function egpToUsd(amountEgp) {
  const { effectiveRate } = getRate();
  return Number((amountEgp / effectiveRate).toFixed(2));
}

/**
 * Formats a product price with dual USD + EGP display
 */
function formatProductPrice(priceUsd, explicitDisplay = null) {
  const { effectiveRate } = getRate();
  const egp = Math.round(priceUsd * effectiveRate);

  if (explicitDisplay && explicitDisplay.includes('EGP')) {
    const egpMatch = explicitDisplay.match(/(\d+(?:\.\d+)?)\s*EGP/i);
    if (egpMatch) {
      const explicitEgp = Number(egpMatch[1]);
      const approxUsd = (explicitEgp / effectiveRate).toFixed(2);
      return `${explicitEgp} EGP (~$${approxUsd})`;
    }
  }

  return `$${priceUsd.toFixed(2)} (~${egp} EGP)`;
}

/**
 * Starts the automatic update worker
 */
function startAutoRefresh(intervalMins = DEFAULT_UPDATE_INTERVAL_MINS) {
  if (refreshTimer) clearInterval(refreshTimer);
  
  const configuredMins = parseInt(db.getSetting('cbe_update_interval_mins') || String(intervalMins), 10);
  const intervalMs = configuredMins * 60 * 1000;

  syncRate(); // Initial sync
  refreshTimer = setInterval(() => {
    syncRate();
  }, intervalMs);

  console.log(`⏰ [Currency] Auto-update scheduled every ${configuredMins} minutes.`);
}

module.exports = {
  setBotInstance,
  fetchLiveCbeRate,
  syncRate,
  getRate,
  usdToEgp,
  egpToUsd,
  formatProductPrice,
  startAutoRefresh
};
