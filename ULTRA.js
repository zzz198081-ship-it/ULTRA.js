const { Telegraf, Markup, session } = require('telegraf');
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const axios = require('axios');
const { createCanvas, loadImage } = require('canvas');
const path = require('path');

// Login config
const logging = {
  info: (msg) => console.log(`[INFO] ${new Date().toISOString()} - ${msg}`),
  warning: (msg) => console.log(`[WARN] ${new Date().toISOString()} - ${msg}`),
  error: (msg) => console.log(`[ERROR] ${new Date().toISOString()} - ${msg}`),
  debug: (msg) => console.log(`[DEBUG] ${new Date().toISOString()} - ${msg}`)
};
// Escape Markdown for Telegram
function escapeMarkdown(text) {
  if (typeof text !== 'string') return text;
  // Telegram MarkdownV2 special characters - အားလုံး escape လုပ်ရမယ်
  return text.replace(/([_*[\]()~`>#+\-=|{}.!\\])/g, '\\$1');
}

const userState = {};
const userTemp = {};
const userSessions = {};
const userPendingBets = {};
const userWaitingForResult = {};
const userSkippedBets = {};
const userShouldSkipNext = {};
const userBalanceWarnings = {};
const userSkipResultWait = {};
const userAllResults = {};
const userStopInitiated = {};
const userSLSkipWaitingForWin = {};
const userPlatforms = {};
let userSettings = {};
let userGameInfo = {};
let userStats = {};
let userLastResults = {};
let allowedsixlotteryIds = new Set();
let freeModeEnabled = false;

const activeUsers = new Set();

// ============================================
// 🔑 KEY SYSTEM VARIABLES (ULTRA BETBOT မှယူ)
// ============================================
const KEY_SYSTEM_FILE = 'key_system.json';
const KEY_MAP_FILE = 'key_map.json';
const USER_KEY_FILE = 'user_keys.json';
let keyMode = 'CLOSE'; // Default: CLOSE
let generatedKeys = [];
let userKeys = {};

// Key သက်တမ်း သတ်မှတ်ချက်များ
const SECONDS_IN_HOUR = 60 * 60;
const SECONDS_IN_DAY = 24 * 60 * 60;

const PLATFORMS = {
  "6LOTTERY": {
    name: "6LOTTERY",
    baseUrl: "https://6lotteryapi.com/api/webapi/",
    color: "🔴",
    imageUrl: "https://repgyetdcodkynrbxocg.supabase.co/storage/v1/object/public/images/telegram-1774331696517-c6a665ce.jpg"  // သင့်ပုံ URL
  },
  "777BIGWIN": {
    name: "777BIGWIN",
    baseUrl: "https://api.bigwinqaz.com/api/webapi/",
    color: "🟢",
    imageUrl: "https://repgyetdcodkynrbxocg.supabase.co/storage/v1/object/public/images/telegram-1774331270201-4c0ce7c8.jpg"  // သင့်ပုံ URL
  },
  "CKLOTTERY": {
    name: "CKLOTTERY",
    baseUrl: "https://ckygjf6r.com/api/webapi/",
    color: "🔵",
    imageUrl: "https://repgyetdcodkynrbxocg.supabase.co/storage/v1/object/public/images/telegram-1774331667172-eaa3a45a.jpg"  // သင့်ပုံ URL
  }
};

// 🌈 Color 
const COLORS = {
  GREEN: { name: 'Green', id: 11, numbers: [1, 3, 7, 9] },
  VIOLET: { name: 'Violet', id: 12, numbers: [0, 5] },
  RED: { name: 'Red', id: 10, numbers: [2, 4, 6, 8] }
};

// 📊 Emoji Sets
const EMOJI = {
  WIN: '🏆',
  LOSS: '💔',
  RESULT: '📶',
  SKIP: '⏭️',
  BET: '🎯',
  BALANCE: '💰',
  PROFIT: '🏆',
  LOSS_ICON: '💔',
  START: '🍏',
  STOP: '🍎',
  SETTINGS: '⚙️',
  STATS: '🍏',
  LOGIN: '🔐',
  LOGOUT: '🚪',
  BACK: '🔙',
  MENU: '📋',
  GAME: '🎮',
  STRATEGY: '🧠',
  RISK: '🖇',
  TARGET: '🎉',
  LAYER: '🧭',
  MODE: '🔄',
  INFO: '💻',
  ADMIN: '👑',
  USER: '👤',
  ADD: '➕',
  REMOVE: '➖',
  BROADCAST: '📢',
  CHECK: '🔍',
  ENABLE: '✅',
  DISABLE: '❌',
  WARNING: '⚠️',
  ERROR: '❌',
  LOADING: '⏳',
  SUCCESS: '🎉',
  WAIT: '⏰',
  VIRTUAL: '🖥️',
  REAL: '💵',
  TREND: '📈',
  ALTERNATE: '🔄',
  PATTERN: '🔢',
  COLOR: '🎨',
  GREEN: '🟢',
  VIOLET: '🟣',
  RED: '🔴',
  MARTINGALE: '📈',
  ANTI_MARTINGALE: '📉',
  DALEMBERT: '⚖️',
  CUSTOM: '🎛️'
};
// ============================================
// ✅ signMd5Original - For 777BIGWIN & CKLOTTERY
// ============================================
const signMd5Original = (data) => {
  const dataCopy = { ...data };
  delete dataCopy.signature;
  delete dataCopy.timestamp;
  
  const sortedKeys = Object.keys(dataCopy).sort();
  const sortedObj = {};
  sortedKeys.forEach(key => {
    sortedObj[key] = dataCopy[key];
  });
  
  const jsonStr = JSON.stringify(sortedObj);
  return crypto.createHash('md5').update(jsonStr).digest('hex').toUpperCase();
};
// ============================================
// ✅ getPlatformConfig - Platform config ယူရန်
// ============================================
const getPlatformConfig = (platform) => {
  return PLATFORMS[platform] || PLATFORMS["CKLOTTERY"];
};
// 🎨 Style
const STYLE = {
  SEPARATOR: '─'.repeat(15),
  BOLD: (text) => `*${String(text).replace(/[*_\\`]/g, '\\$&')}*`,
  CODE: (text) => `\`${String(text).replace(/[`\\]/g, '\\$&')}\``, 
  HEADER: (text) => `🔥 *${String(text).replace(/[*_\\`]/g, '\\$&')}* 🔥`,
  SUBHEADER: (text) => `📌 *${String(text).replace(/[*_\\`]/g, '\\$&')}*`,
  SECTION: (text) => `📁 *${String(text).replace(/[*_\\`]/g, '\\$&')}*`,
  ITEM: (text) => `├─ ${text}`,
  LAST_ITEM: (text) => `└─ ${text}`
};

// ============================================
// 🔑 KEY SYSTEM FUNCTIONS (ULTRA BETBOT မှယူ)
// ============================================

// Load key mode
const loadKeyMode = async () => {
  try {
    const data = await fs.promises.readFile(KEY_SYSTEM_FILE, 'utf8');
    const parsed = JSON.parse(data);
    keyMode = parsed.mode || 'CLOSE';
    logging.info(`🔑 Key Mode Loaded: ${keyMode}`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      logging.warning(`${KEY_SYSTEM_FILE} not found. Starting with CLOSE mode`);
      keyMode = 'CLOSE';
      await saveKeyMode('CLOSE');
    } else {
      logging.error(`🧨 ERROR loading key mode: ${error.message}`);
      keyMode = 'CLOSE';
    }
  }
};

// Save key mode
const saveKeyMode = async (mode) => {
  try {
    keyMode = mode;
    await fs.promises.writeFile(
      KEY_SYSTEM_FILE,
      JSON.stringify({ mode: keyMode }, null, 2)
    );
    logging.info(`💾 Key Mode Saved: ${keyMode}`);
  } catch (error) {
    logging.error(`🧨 ERROR saving key mode: ${error.message}`);
  }
};

// Load key map
const loadKeyMap = async () => {
  try {
    const data = await fs.promises.readFile(KEY_MAP_FILE, 'utf8');
    const parsed = JSON.parse(data);
    generatedKeys = parsed.keys || [];
    logging.info(`🗺️ Loaded ${generatedKeys.length} keys from key map`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      logging.warning(`${KEY_MAP_FILE} not found. Starting fresh`);
      generatedKeys = [];
    } else {
      logging.error(`🧨 ERROR loading key map: ${error.message}`);
      generatedKeys = [];
    }
  }
};

// Save key map
const saveKeyMap = async () => {
  try {
    await fs.promises.writeFile(
      KEY_MAP_FILE,
      JSON.stringify({ keys: generatedKeys }, null, 2)
    );
    logging.info(`💾 Saved ${generatedKeys.length} keys to key map`);
  } catch (error) {
    logging.error(`🧨 ERROR saving key map: ${error.message}`);
  }
};

// Load user keys
const loadUserKeys = async () => {
  try {
    const data = await fs.promises.readFile(USER_KEY_FILE, 'utf8');
    const parsed = JSON.parse(data);
    userKeys = parsed.users || {};
    logging.info(`👥 Loaded ${Object.keys(userKeys).length} active key users`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      logging.warning(`${USER_KEY_FILE} not found. Starting fresh`);
      userKeys = {};
    } else {
      logging.error(`🧨 ERROR loading user keys: ${error.message}`);
      userKeys = {};
    }
  }
};

// Save user keys
const saveUserKeys = async () => {
  try {
    await fs.promises.writeFile(
      USER_KEY_FILE,
      JSON.stringify({ users: userKeys }, null, 2)
    );
    logging.info(`💾 Saved ${Object.keys(userKeys).length} active key users`);
  } catch (error) {
    logging.error(`🧨 ERROR saving user keys: ${error.message}`);
  }
};

// Key ထုတ်လုပ်ရန်
const generateKey = () => {
  const chars = 'DYDJFJDFURUFU6DUD5DUF5FUD5DUFTIT7W626EUSSTSUDH+FJETW5W636374ITIFUTITUFUT8GIFJCJCMCHDIGTT97E5EITU4FJDI=IFJ_E<DU$T+WI2WSYKSYDSKYDKKTSTSYDKYSTDLUDTATSUFUSKYDULDJKSHKD+__&7_6&6_#@#_7__6_8$7&8&9&7&8_6_7&:(8:(_7_7&8-(:8)+';
  let key = '';
  for (let i = 0; i < 10; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
};

// Key သက်တမ်းကို စက္ကန့်ပြောင်းရန်
const convertToSeconds = (value, unit) => {
  switch(unit) {
    case 'hour':
    case 'hours':
      return value * SECONDS_IN_HOUR;
    case 'day':
    case 'days':
    default:
      return value * SECONDS_IN_DAY;
  }
};

// Admin က Key အသစ်ထုတ်ရန်
const createNewKey = async (durationText) => {
  const match = durationText.match(/^(\d+)\s*(hour|hours|day|days)$/i);
  
  if (!match) {
    throw new Error('Invalid duration format. Use: 1hour, 3days, 15days, 999days');
  }
  
  const value = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  
  let maxValue, unitName;
  if (unit.startsWith('hour')) {
    maxValue = 24;
    unitName = 'hour';
    if (value < 1 || value > 24) {
      throw new Error('Hours must be between 1 and 24');
    }
  } else {
    maxValue = 999;
    unitName = 'day';
    if (value < 1 || value > 999) {
      throw new Error('Days must be between 1 and 999');
    }
  }

  const newKey = generateKey();
  const now = Math.floor(Date.now() / 1000);
  const durationSeconds = convertToSeconds(value, unit);
  
  const keyObject = {
    key: newKey,
    duration: durationText,
    durationSeconds: durationSeconds,
    value: value,
    unit: unitName,
    createdAt: now,
    expiresAt: now + durationSeconds,
    used: false,
    usedBy: null,
    usedAt: null,
    username: null
  };
  
  generatedKeys.push(keyObject);
  await saveKeyMap();
  
  return keyObject;
};

// User က Key ကိုစစ်ဆေးရန်
const validateUserKey = async (userId, key) => {
  const now = Math.floor(Date.now() / 1000);
  
  const keyIndex = generatedKeys.findIndex(k => k.key === key);
  
  if (keyIndex === -1) {
    return { valid: false, message: 'Key အားမှားယွင်းနေသည်' };
  }
  
  const keyData = generatedKeys[keyIndex];
  
  if (keyData.used) {
    return { valid: false, message: 'Key အားအသုံးပြုပီး' };
  }
  
  if (keyData.expiresAt < now) {
    return { valid: false, message: 'Key အားသက်တမ်းကုန်သွားပီ' };
  }
  
  if (userKeys[userId]) {
    const userKeyData = userKeys[userId];
    if (userKeyData.expiresAt > now) {
      return { valid: false, message: 'သင့်တွင် Key ရှိပီးပီ' };
    }
  }
  
  return { valid: true, keyData, keyIndex };
};

// User အတွက် Key ကိုအသုံးပြုရန်
const activateUserKey = async (userId, username, keyData, keyIndex) => {
  const now = Math.floor(Date.now() / 1000);
  
  generatedKeys[keyIndex].used = true;
  generatedKeys[keyIndex].usedBy = userId;
  generatedKeys[keyIndex].usedAt = now;
  generatedKeys[keyIndex].username = username;
  
  userKeys[userId] = {
    key: keyData.key,
    activatedAt: now,
    expiresAt: keyData.expiresAt,
    duration: keyData.duration,
    durationSeconds: keyData.durationSeconds,
    value: keyData.value,
    unit: keyData.unit,
    username: username
  };
  
  await saveKeyMap();
  await saveUserKeys();
  
  return userKeys[userId];
};

// User က Key ရှိလားစစ်ဆေးရန်
const checkUserHasValidKey = (userId) => {
  const now = Math.floor(Date.now() / 1000);
  
  if (!userKeys[userId]) {
    return false;
  }
  
  const userKey = userKeys[userId];
  return userKey.expiresAt > now;
};

// User ရဲ့ Key သက်တမ်းရယူရန်
const getUserKeyExpiryText = (userId) => {
  if (!userKeys[userId]) {
    return null;
  }
  
  const now = Math.floor(Date.now() / 1000);
  const userKey = userKeys[userId];
  
  if (userKey.expiresAt < now) {
    return null;
  }
  
  const remainingSeconds = userKey.expiresAt - now;
  
  if (userKey.unit === 'hour') {
    const remainingHours = Math.ceil(remainingSeconds / SECONDS_IN_HOUR);
    return `${remainingHours} hour(s)`;
  } else {
    const remainingDays = Math.ceil(remainingSeconds / SECONDS_IN_DAY);
    return `${remainingDays} day(s)`;
  }
};

// ============================================
// 🚫 BANNED USER FUNCTION
// ============================================
const bannedUsers = new Set();

function isUserBanned(userId) {
  return bannedUsers.has(userId);
}

function saveUserSettings() {
  try {
    const settingsData = {
      userSettings: userSettings,
      userGameInfo: userGameInfo,
      userStats: userStats,
      userLastResults: userLastResults,
      userTemp: userTemp  // phone နဲ့ password သိမ်းဖို့ ထည့်လိုက်တယ်
    };
    fs.writeFileSync('user_settings.json', JSON.stringify(settingsData, null, 4));
    logging.info("User settings saved to file");
  } catch (error) {
    logging.error(`Error saving user settings: ${error}`);
  }
}

function loadUserSettings() {
  try {
    if (fs.existsSync('user_settings.json')) {
      const data = JSON.parse(fs.readFileSync('user_settings.json', 'utf8'));
      
      Object.assign(userSettings, data.userSettings || {});
      Object.assign(userGameInfo, data.userGameInfo || {});
      Object.assign(userStats, data.stats || {});
      Object.assign(userTemp, data.userTemp || {});  // phone နဲ့ password ပြန်ယူဖို့ ထည့်လိုက်တယ်
      
      if (data.userLastResults && Array.isArray(data.userLastResults)) {
        userLastResults.length = 0;
        data.userLastResults.forEach(item => userLastResults.push(item));
      }
      
      logging.info("User settings loaded from file");
    } else {
      logging.info("user_settings.json not found. Starting with empty settings");
    }
  } catch (error) {
    logging.error(`Error loading user settings: ${error}`);
  }
}

const FREE_MODE_CONFIG_FILE = 'free_mode.json';

function loadFreeModeSetting() {
  try {
    if (fs.existsSync(FREE_MODE_CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(FREE_MODE_CONFIG_FILE, 'utf8'));
      freeModeEnabled = data.enabled || false;
      logging.info(`Free Mode loaded: ${freeModeEnabled ? 'ENABLED' : 'DISABLED'}`);
    } else {
      freeModeEnabled = false;
      saveFreeModeSetting();
      logging.info("Free Mode config not found. Starting with Free Mode DISABLED");
    }
  } catch (error) {
    logging.error(`Error loading free mode setting: ${error}`);
    freeModeEnabled = false;
  }
}

function saveFreeModeSetting() {
  try {
    const data = { enabled: freeModeEnabled };
    fs.writeFileSync(FREE_MODE_CONFIG_FILE, JSON.stringify(data, null, 4));
    logging.info(`Free Mode saved: ${freeModeEnabled ? 'ENABLED' : 'DISABLED'}`);
  } catch (error) {
    logging.error(`Error saving free mode setting: ${error}`);
  }
}

async function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const agent = new https.Agent({ 
      rejectUnauthorized: false,
      keepAlive: true,
      keepAliveMsecs: 1000
    });
    
    const defaultOptions = {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:142.0) Gecko/20100101 Firefox/142.0',
        'Connection': 'Keep-Alive',
        'Ar-Origin': 'https://6win598.com',
        'Origin': 'https://6win598.com',
        'Referer': 'https://6win598.com/',
      },
      timeout: 12000
    };
    
    const requestOptions = {
      ...defaultOptions,
      ...options,
      agent
    };
    
    const req = https.request(url, requestOptions, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const jsonData = JSON.parse(data);
          resolve({ data: jsonData });
        } catch (error) {
          reject(new Error(`Failed to parse response: ${error.message}`));
        }
      });
    });
    
    req.on('error', (error) => {
      reject(error);
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });
    
    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    
    req.end();
  });
}

function loadAllowedUsers() {
  try {
    if (fs.existsSync('users_6lottery.json')) {
      const data = JSON.parse(fs.readFileSync('users_6lottery.json', 'utf8'));
      allowedsixlotteryIds = new Set(data.allowed_ids || []);
      logging.info(`Loaded ${allowedsixlotteryIds.size} users`);
    } else {
      logging.warning("users_6lottery.json not found. Starting new");
      allowedsixlotteryIds = new Set();
    }
  } catch (error) {
    logging.error(`Error loading users_6lottery.json: ${error}`);
    allowedsixlotteryIds = new Set();
  }
}

function saveAllowedUsers() {
  try {
    fs.writeFileSync('users_6lottery.json', JSON.stringify({ 
      allowed_ids: Array.from(allowedsixlotteryIds) 
    }, null, 4));
    logging.info(`Saved ${allowedsixlotteryIds.size} users`);
  } catch (error) {
    logging.error(`Error saving user list: ${error}`);
  }
}

function normalizeText(text) {
  return text.normalize('NFKC').trim();
}

function signMd5(data) {
  const filtered = {};
  for (const [key, value] of Object.entries(data)) {
    if (key !== "signature" && key !== "timestamp") {
      filtered[key] = value;
    }
  }
  const sorted = Object.keys(filtered).sort().reduce((acc, key) => {
    acc[key] = filtered[key];
    return acc;
  }, {});
  const jsonStr = JSON.stringify(sorted).replace(/\s+/g, '');
  return crypto.createHash('md5').update(jsonStr).digest('hex').toUpperCase();
}

function computeUnitAmount(amt) {
  if (amt <= 0) return 1;
  const amtStr = String(amt);
  const trailingZeros = amtStr.length - amtStr.replace(/0+$/, '').length;
  
  if (trailingZeros >= 4) return 10000;
  if (trailingZeros === 3) return 1000;
  if (trailingZeros === 2) return 100;
  if (trailingZeros === 1) return 10;
  return Math.pow(10, amtStr.length - 1);
}

function getSelectMap(gameType, betType) {
  if (betType === 'COLOR') {
    return { 
      "G": 11,  // Green
      "V": 12,  // Violet
      "R": 10   // Red
    };
  } else {
    return { 
      "B": 13,  // Big
      "S": 14   // Small
    };
  }
}

function numberToBS(num) {
  return num >= 5 ? 'B' : 'S';
}

function numberToColor(num) {
  if (COLORS.GREEN.numbers.includes(num)) return 'G';
  if (COLORS.VIOLET.numbers.includes(num)) return 'V';
  if (COLORS.RED.numbers.includes(num)) return 'R';
  return 'G'; // Default to Green
}

function getColorName(colorCode) {
  switch(colorCode) {
    case 'G': return COLORS.GREEN.name;
    case 'V': return COLORS.VIOLET.name;
    case 'R': return COLORS.RED.name;
    default: return 'Unknown';
  }
}

function getValidDalembertBetAmount(unitSize, currentUnits, balance, minBet) {
  let amount = unitSize * currentUnits;
  
  while (amount > balance && currentUnits >1) {
    currentUnits--;
    amount = unitSize * currentUnits;
  }
  
  if (amount > balance) {
    amount = balance;
  }
  
  if (amount < minBet) {
    amount = minBet;
  }
  
  return { amount, adjustedUnits: currentUnits };
}

function computeBetDetails(desiredAmount) {
  if (desiredAmount <= 0) {
    return { unitAmount: 0, betCount: 0, actualAmount: 0 };
  }
  
  const unitAmount = computeUnitAmount(desiredAmount);
  const betCount = Math.max(1, Math.floor(desiredAmount / unitAmount));
  const actualAmount = unitAmount * betCount;
  
  return { unitAmount, betCount, actualAmount };
}

function calculateBetAmount(settings, currentBalance) {
  const bettingStrategy = settings.betting_strategy || "Martingale";
  const betSizes = settings.bet_sizes || [100];
  const minBetSize = Math.min(...betSizes);
  
  logging.debug(`Calculating bet amount - Strategy: ${bettingStrategy}, Bet Sizes: [${betSizes.join(', ')}]`);
  
  if (bettingStrategy === "D'Alembert") {
    if (betSizes.length > 1) {
      throw new Error("D'Alembert strategy requires only ONE bet size");
    }
    
    const unitSize = betSizes[0];
    let units = settings.dalembert_units || 1;
    
    const { amount: validAmount, adjustedUnits } = getValidDalembertBetAmount(unitSize, units, currentBalance, minBetSize);
    
    if (adjustedUnits !== units) {
      settings.dalembert_units = adjustedUnits;
      units = adjustedUnits;
      logging.info(`D'Alembert: Adjusted units to ${units} due to balance constraints`);
    }
    
    logging.info(`D'Alembert: Betting ${validAmount} (${units} units of ${unitSize})`);
    return validAmount;
    
  } else if (bettingStrategy === "Custom") {
    const customIndex = settings.custom_index || 0;
    const adjustedIndex = Math.min(customIndex, betSizes.length - 1);
    const amount = betSizes[adjustedIndex];
    logging.info(`Custom: Betting ${amount} at index ${adjustedIndex}`);
    return amount;
    
  } else {
    // Martingale / Anti
    const martinIndex = settings.martin_index || 0;
    const adjustedIndex = Math.min(martinIndex, betSizes.length - 1);
    const amount = betSizes[adjustedIndex];
    logging.info(`${bettingStrategy}: Betting ${amount} at index ${adjustedIndex}`);
    return amount;
  }
}

function updateBettingStrategy(settings, isWin, betAmount) {
  const bettingStrategy = settings.betting_strategy || "Martingale";
  const betSizes = settings.bet_sizes || [100];
  
  logging.debug(`Updating betting strategy - Strategy: ${bettingStrategy}, Result: ${isWin ? 'WIN' : 'LOSS'}, Bet Amount: ${betAmount}`);
  
  if (bettingStrategy === "Martingale") {
    if (isWin) {
      settings.martin_index = 0;
      logging.info("Martingale: Win - Reset to index 0");
    } else {
      settings.martin_index = Math.min((settings.martin_index || 0) + 1, betSizes.length - 1);
      logging.info(`Martingale: Loss - Move to index ${settings.martin_index}`);
    }
    
  } else if (bettingStrategy === "Anti-Martingale") {
    if (isWin) {
      settings.martin_index = Math.min((settings.martin_index || 0) + 1, betSizes.length - 1);
      logging.info(`Anti-Martingale: Win - Move to index ${settings.martin_index}`);
    } else {
      settings.martin_index = 0;
      logging.info("Anti-Martingale: Loss - Reset to index 0");
    }
    
  } else if (bettingStrategy === "D'Alembert") {
    if (isWin) {
      settings.dalembert_units = Math.max(1, (settings.dalembert_units || 1) - 1);
      logging.info(`D'Alembert: Win - Decrease units to ${settings.dalembert_units}`);
    } else {
      settings.dalembert_units = (settings.dalembert_units || 1) + 1;
      logging.info(`D'Alembert: Loss - Increase units to ${settings.dalembert_units}`);
    }
    
  } else if (bettingStrategy === "Custom") {
    const currentIndex = settings.custom_index || 0;
    
    let actualIndex = 0;
    for (let i = 0; i < betSizes.length; i++) {
      if (betSizes[i] === betAmount) {
        actualIndex = i;
        break;
      }
    }
    
    if (isWin) {
      if (actualIndex > 0) {
        settings.custom_index = actualIndex - 1;
      } else {
        settings.custom_index = 0;
      }
      logging.info(`Custom: Win - Move to index ${settings.custom_index}`);
    } else {
      if (actualIndex < betSizes.length - 1) {
        settings.custom_index = actualIndex + 1;
      } else {
        settings.custom_index = betSizes.length - 1;
      }
      logging.info(`Custom: Loss - Move to index ${settings.custom_index}`);
    }
  }
}

function generateSignature(data) {
  const f = {};
  const exclude = ["signature", "track", "xosoBettingData"];
  
  Object.keys(data).sort().forEach(function(k) {
    const v = data[k];
    if (v !== null && v !== '' && !exclude.includes(k)) {
      f[k] = v === 0 ? 0 : v;
    }
  });
  
  const jstr = JSON.stringify(f);
  return crypto.createHash('md5').update(jstr).digest('hex').toUpperCase();
}
// ============================================
// ✅ generateSignature6Lottery (JACK.JS style)
// ============================================
const generateSignature6Lottery = (data) => {
  const f = {};
  const exclude = ["signature", "timestamp"];
  
  Object.keys(data).sort().forEach(function(k) {
    const v = data[k];
    if (v !== null && v !== '' && !exclude.includes(k)) {
      f[k] = v;
    }
  });
  
  const jstr = JSON.stringify(f);
  return crypto.createHash('md5').update(jstr).digest('hex').toUpperCase();
};

// ============================================
// ✅ FIXED: loginRequest for ALL PLATFORMS (777BIGWIN, CKLOTTERY, 6LOTTERY)
// ============================================
async function loginRequest(phone, password, platform = "CKLOTTERY") {
  const platformConfig = PLATFORMS[platform] || PLATFORMS["CKLOTTERY"];
  let baseUrl = platformConfig.baseUrl;
  if (!baseUrl.endsWith('/')) baseUrl += '/';

  const httpsAgent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

  console.log(`[LOGIN] Starting login for ${platform} with phone: ${phone}`);

  // ===== 777BIGWIN LOGIN =====
  if (platform === '777BIGWIN') {
    const session = axios.create({
      httpsAgent,
      timeout: 30000,
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "Accept": "application/json, text/plain, */*",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Origin": "https://777bigwingame.club",
        "Referer": "https://777bigwingame.club/"
      }
    });
    
    const loginData = {
      username: "95" + phone,
      pwd: password,
      phonetype: 1,
      logintype: "mobile",
      random: crypto.randomBytes(16).toString('hex')
    };
    
    const signature = signMd5(loginData);
    loginData.signature = signature;
    loginData.timestamp = Math.floor(Date.now() / 1000);
    
    console.log(`[777BIGWIN] Login Data:`, JSON.stringify(loginData));
    
    try {
      const response = await session.post(baseUrl + "Login", loginData, { timeout: 30000 });
      
      console.log(`[777BIGWIN] Response Status: ${response.status}`);
      
      if (response.data && response.data.code === 0 && response.data.data) {
        const token = response.data.data.token || "";
        session.defaults.headers.common.Authorization = `Bearer ${token}`;
        console.log(`[777BIGWIN] Login SUCCESS!`);
        return { response: response.data, session };
      } else {
        console.log(`[777BIGWIN] Login FAILED:`, response.data);
        return { response: response.data, session: null };
      }
    } catch (error) {
      console.log(`[777BIGWIN] Login ERROR:`, error.message);
      return { response: { code: -1, msg: error.message }, session: null };
    }
  }
  
  // ===== CK LOTTERY LOGIN =====
  if (platform === 'CKLOTTERY') {
    console.log(`[CKLOTTERY] Starting login for phone: ${phone}`);
    
    let formattedPhone = phone.replace(/\s+/g, '');
    if (formattedPhone.startsWith('0')) {
      formattedPhone = formattedPhone.substring(1);
    }
    if (!formattedPhone.startsWith('95')) {
      formattedPhone = '95' + formattedPhone;
    }
    
    const ckSession = axios.create({
      httpsAgent: new https.Agent({ rejectUnauthorized: false, keepAlive: true, timeout: 60000 }),
      timeout: 60000,
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "max-age=0",
        "Connection": "keep-alive",
        "Content-Type": "application/json;charset=UTF-8",
        "Host": "ckygjf6r.com",
        "Sec-Ch-Ua": '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
        "Sec-Ch-Ua-Mobile": "?0",
        "Sec-Ch-Ua-Platform": '"Windows"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
      }
    });

    const timestamp10Digit = Math.floor(Date.now() / 1000);
    
    const loginData = {
      username: formattedPhone,
      pwd: password,
      phonetype: 1,
      logintype: "mobile",
      packId: "",
      deviceId: crypto.randomBytes(8).toString('hex'),
      language: 0,
      random: crypto.randomBytes(8).toString('hex'),
      timestamp: timestamp10Digit
    };

    const exclude = ["signature", "timestamp"];
    const filteredObj = {};
    Object.keys(loginData).sort().forEach(key => {
      const value = loginData[key];
      if (value !== null && value !== '' && !exclude.includes(key)) {
        filteredObj[key] = value;
      }
    });
    
    const jsonString = JSON.stringify(filteredObj);
    const signature = crypto.createHash('md5')
      .update(jsonString)
      .digest('hex')
      .toUpperCase();
    
    loginData.signature = signature;

    console.log(`[CKLOTTERY] Login for user: ${formattedPhone}`);

    try {
      const response = await ckSession.post(baseUrl + "Login", loginData, { timeout: 60000 });
      
      console.log(`[CKLOTTERY] Response Status:`, response.status);
      console.log(`[CKLOTTERY] Response Data:`, response.data);
      
      if (response.data && response.data.code === 0 && response.data.data) {
        const token = response.data.data.token || "";
        ckSession.defaults.headers.common.Authorization = `Bearer ${token}`;
        console.log(`[CKLOTTERY] Login SUCCESS!`);
        return { response: response.data, session: ckSession };
      } else {
        console.log(`[CKLOTTERY] Login FAILED:`, response.data);
        return { response: response.data, session: null };
      }
    } catch (error) {
      console.log(`[CKLOTTERY] Login ERROR:`, error.message);
      return { response: { code: -1, msg: error.message }, session: null };
    }
  }
  
  // ===== 6LOTTERY LOGIN =====
if (platform === '6LOTTERY') {
  const sixSession = axios.create({
    httpsAgent: new https.Agent({ rejectUnauthorized: false }),
    timeout: 30000,
    headers: {
      "Content-Type": "application/json;charset=UTF-8",
      "Accept": "application/json, text/plain, */*",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Ar-Origin": "https://www.6win577.com",
      "Origin": "https://www.6win577.com",
      "Referer": "https://www.6win577.com/"
    }
  });
  
  const loginData = {
    username: "95" + phone,
    pwd: password,
    phonetype: 1,
    logintype: "mobile",
    packId: "",
    deviceId: crypto.randomBytes(16).toString('hex'),
    language: 7,
    random: crypto.randomBytes(16).toString('hex'),
    timestamp: Math.floor(Date.now() / 1000)
  };
  
  const signature = generateSignature6Lottery(loginData);
  loginData.signature = signature;
  
  console.log(`[6LOTTERY] Login Data:`, JSON.stringify(loginData));
  
  try {
    const response = await sixSession.post(platform.baseUrl + "Login", loginData);
    
    console.log(`[6LOTTERY] Login Response:`, JSON.stringify(response.data, null, 2));
    
    if (response.data && response.data.code === 0 && response.data.data) {
      // 🔥 FIXED: JACK.JS STYLE
      const tokenHeader = response.data.data.tokenHeader || "Bearer ";
      const token = response.data.data.token || "";
      
      const authHeader = `${tokenHeader}${token}`;
      sixSession.defaults.headers.common['Authorization'] = authHeader;
      
      sixSession.defaults.headers.common['Ar-Origin'] = 'https://www.6win577.com';
      sixSession.defaults.headers.common['Origin'] = 'https://www.6win577.com';
      sixSession.defaults.headers.common['Referer'] = 'https://www.6win577.com/';
      
      console.log(`[6LOTTERY] Login SUCCESS!`);
      console.log(`[6LOTTERY] Authorization Header: ${authHeader.substring(0, 40)}...`);
      
      return { response: response.data, session: sixSession };
    } else {
      console.log(`[6LOTTERY] Login FAILED:`, response.data);
      return { response: response.data, session: null };
    }
  } catch (error) {
    console.log(`[6LOTTERY] Login ERROR:`, error.message);
    return { response: { code: -1, msg: error.message }, session: null };
  }
}
  
  // ===== No platform matched =====
  return { response: { code: -1, msg: "Platform not supported" }, session: null };
}

// ============================================
// ✅ FIXED: getUserInfo (JACK.JS STYLE)
// ============================================
async function getUserInfo(session, userId) {
  const platformKey = userSettings[userId]?.platform || "CKLOTTERY";
  const platform = getPlatformConfig(platformKey);
  
  const body = {
    language: platformKey === '6LOTTERY' ? 7 : 0,
    random: crypto.randomBytes(16).toString('hex'),
    timestamp: Math.floor(Date.now() / 1000)
  };
  
  if (platformKey === '6LOTTERY') {
    body.signature = generateSignature6Lottery(body);
  } else {
    body.signature = signMd5Original(body);
  }
  
  try {
    const response = await session.post(platform.baseUrl + "GetUserInfo", body, { timeout: 15000 });
    const res = response.data;
    
    console.log(`[GETUSERINFO] Response for ${platformKey}:`, JSON.stringify(res, null, 2));
    
    if (res.code === 0 && res.data) {
      const userData = res.data;
      const info = {
        user_id: userData.userId || userData.user_id || "N/A",
        username: userData.userName || userData.username || "Unknown",
        nickname: userData.nickName || userData.nickname || userData.username || "Unknown",
        balance: userData.amount || userData.balance || 0,
        photo: userData.userPhoto || null,
        login_date: userData.userLoginDate || new Date().toLocaleString(),
        withdraw_count: userData.withdrawCount || 0,
        is_allow_withdraw: userData.isAllowWithdraw === 1
      };
      
      if (!userGameInfo[userId]) {
        userGameInfo[userId] = {};
      }
      userGameInfo[userId] = info;
      
      logging.info(`✅ GetUserInfo success: ID=${info.user_id}, Balance=${info.balance}`);
      return info;
    } else {
      logging.error(`❌ GetUserInfo failed: ${res.msg || 'Unknown error'}, code: ${res.code}`);
      return null;
    }
  } catch (error) {
    logging.error(`❌ GetUserInfo exception: ${error.message}`);
    if (error.response) {
      logging.error(`Response status: ${error.response.status}`);
      logging.error(`Response data: ${JSON.stringify(error.response.data)}`);
    }
    return null;
  }
}

async function getBalance(session, userId) {
  const platformKey = userSettings[userId]?.platform || "CKLOTTERY";
  const platform = PLATFORMS[platformKey];
  
  const body = {
    language: platformKey === '6LOTTERY' ? 7 : 0,
    random: crypto.randomBytes(16).toString('hex'),
    timestamp: Math.floor(Date.now() / 1000)
  };
  
  // ===== FIX: Use correct signature function for each platform =====
  if (platformKey === '6LOTTERY') {
    body.signature = generateSignature6Lottery(body);
  } else {
    body.signature = signMd5(body).toUpperCase();
  }
  
  try {
    // ===== session ကို တိုက်ရိုက်သုံးပါ =====
    const response = await session.post(platform.baseUrl + "GetBalance", body);
    const res = response.data;
    
    console.log(`[GETBALANCE] Response for ${platformKey}:`, JSON.stringify(res));
    
    if (res.code === 0 && res.data) {
      let amount;
      if (platformKey === '6LOTTERY') {
        amount = res.data.balance || res.data.amount || 0;
      } else {
        amount = res.data.Amount || res.data.amount || res.data.balance;
      }
      
      if (amount !== undefined) {
        const balanceAmount = parseFloat(amount);
        
        if (userGameInfo[userId]) {
          userGameInfo[userId].balance = balanceAmount;
        }
        
        if (!userStats[userId]) {
          userStats[userId] = { start_balance: balanceAmount, profit: 0.0 };
        }
        
        return balanceAmount;
      }
    }
    return null;
  } catch (error) {
    logging.error(`Balance check error for user ${userId}: ${error.message}`);
    if (error.response) {
      logging.error(`Response status: ${error.response.status}`);
      logging.error(`Response data: ${JSON.stringify(error.response.data)}`);
    }
    return null;
  }
}

// ============================================
// IMPROVED: BALANCE CHECK WITH RETRY
// ============================================
const MAX_BALANCE_RETRIES = 10;
const BALANCE_RETRY_DELAY = 5;

async function getBalanceWithRetry(session, userId, retryCount = 0) {
  if (retryCount >= MAX_BALANCE_RETRIES) {
    console.log(`Max balance retries reached for user ${userId}`);
    return null;
  }
  
  const balance = await getBalance(session, userId);
  
  if (balance !== null) {
    return balance;
  }
  
  if (retryCount < MAX_BALANCE_RETRIES - 1) {
    const delay = Math.min(BALANCE_RETRY_DELAY * (retryCount + 1) * 1000, 5000);
    console.log(`Balance retry ${retryCount + 1}/${MAX_BALANCE_RETRIES} for ${userId} in ${delay}ms`);
    await new Promise(resolve => setTimeout(resolve, delay));
    return await getBalanceWithRetry(session, userId, retryCount + 1);
  }
  
  return null;
}

async function getGameIssueRequest(session, gameType) {
  let typeId, endpoint;
  
  if (gameType === "TRX") {
    typeId = 13;
    endpoint = "GetTrxGameIssue";
  } else if (gameType === "WINGO_30S") {
    typeId = 30;
    endpoint = "GetGameIssue"; 
  } else if (gameType === "WINGO_3MIN") {
    typeId = 2;
    endpoint = "GetGameIssue"; 
  } else if (gameType === "WINGO_5MIN") {
    typeId = 3;
    endpoint = "GetGameIssue"; 
  } else {
    typeId = 1;
    endpoint = "GetGameIssue";
  }
  
  const body = {
    "typeId": typeId,
    "language": 7,
    "random": crypto.randomBytes(16).toString('hex')
  };
  body.signature = signMd5(body).toUpperCase();
  body.timestamp = Math.floor(Date.now() / 1000);
  
  const maxRetries = 3;
  const retryDelay = 2000; 
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await session.post(endpoint, body);
      logging.info(`Game issue request for ${gameType}, attempt ${attempt + 1}`);
      
      if (response.data && response.data.code === 0) {
        return response.data;
      } else if (response.data && response.data.code !== 0) {
        logging.error(`Game issue error for ${gameType}: ${response.data.msg || 'Unknown error'}`);
        if (attempt < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
          continue;
        }
        return response.data;
      }
      
      return response.data;
    } catch (error) {
      logging.error(`Game issue error for ${gameType}, attempt ${attempt + 1}: ${error.message}`);
      
      if (attempt < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, retryDelay));
        continue;
      }
      return { error: error.message };
    }
  }
  
  return { error: "Failed after retries" };
}

async function placeBetRequest(session, issueNumber, selectType, unitAmount, betCount, gameType, userId) {
  let typeId, endpoint;
  
  if (gameType === "TRX") {
    typeId = 13;
    endpoint = "GameTrxBetting";
  } else if (gameType === "WINGO_30S") {
    typeId = 30;
    endpoint = "GameBetting";
  } else if (gameType === "WINGO_3MIN") {
    typeId = 2;
    endpoint = "GameBetting";
  } else if (gameType === "WINGO_5MIN") {
    typeId = 3;
    endpoint = "GameBetting";
  } else {
    typeId = 1;
    endpoint = "GameBetting";
  }
  
  const settings = userSettings[userId] || {};
  const betType = settings.bet_type || "BS";
  const actualGameType = betType === "COLOR" ? 0 : 2; 
  
  if (!selectType || isNaN(selectType)) {
    logging.error(`Invalid selectType: ${selectType} for user ${userId}`);
    return { error: "Invalid bet selection type" };
  }
  
  const betBody = {
    "typeId": typeId,
    "issuenumber": issueNumber,
    "language": 7,
    "gameType": actualGameType, 
    "amount": unitAmount,
    "betCount": betCount,
    "selectType": parseInt(selectType),
    "random": crypto.randomBytes(16).toString('hex')
  };
  betBody.signature = generateSignature(betBody).toUpperCase();
  betBody.timestamp = Math.floor(Date.now() / 1000);
  
  logging.info(`Bet request details for user ${userId}:`);
  logging.info(`  Game Type: ${gameType}, Bet Type: ${betType}, API gameType: ${actualGameType}`);
  logging.info(`  Issue: ${issueNumber}, SelectType: ${selectType}, Amount: ${unitAmount * betCount}`);
  
  const MAX_BET_RETRIES = 5;
  const BET_RETRY_DELAY = 5;
  
  for (let attempt = 0; attempt < MAX_BET_RETRIES; attempt++) {
    try {
      const response = await session.post(endpoint, betBody);
      const res = response.data;
      logging.info(`Bet request for user ${userId}, ${gameType}, issue ${issueNumber}, select_type ${selectType}, amount ${unitAmount * betCount}`);
      return res;
    } catch (error) {
      logging.error(`Bet error for user ${userId}, attempt ${attempt + 1}: ${error.message}`);
      
      if (attempt < MAX_BET_RETRIES - 1) {
        await new Promise(resolve => setTimeout(resolve, BET_RETRY_DELAY * 1000));
        continue;
      }
      return { error: error.message };
    }
  }
  return { error: "Failed after retries" };
}

async function getWingoGameResults(session, gameType = "WINGO") {
  let typeId;
  
  if (gameType === "WINGO_30S") {
    typeId = 30; // Wingo 30s
  } else if (gameType === "WINGO_3MIN") {
    typeId = 2; // Wingo 3min
  } else if (gameType === "WINGO_5MIN") {
    typeId =3; // Wingo 5min
    endpoint = "GetGameIssue";
  } else {
    typeId = 1; //  WINGO 1min
  }
  
  const body = {
    "pageSize": 10,
    "pageNo":1,
    "typeId": typeId,
    "language": 7,
    "random": "4ad5325e389745a882f4189ed6550e70"
  };
  
  body.signature = generateSignature(body).toUpperCase();
  body.timestamp = Math.floor(Date.now() / 1000);
  
  try {
    const response = await session.post("GetNoaverageEmerdList", body);
    const data = response.data;
    
    if (data && data.code === 0 && data.data && data.data.list) {
      logging.info(`Successfully fetched ${data.data.list.length} results for ${gameType}`);
      return data;
    } else {
      logging.error(`Failed to get ${gameType} results: ${data?.msg || 'Unknown error'}`);
      return data;
    }
  } catch (error) {
    logging.error(`Error getting ${gameType} results: ${error.message}`);
    return { error: error.message };
  }
}

// Telegram message 
async function sendMessageWithRetry(ctx, text, replyMarkup = null) {
  const MAX_TELEGRAM_RETRIES = 3;
  const TELEGRAM_RETRY_DELAY = 2000;
  
  for (let attempt = 0; attempt < MAX_TELEGRAM_RETRIES; attempt++) {
    try {
      const options = { parse_mode: 'MarkdownV2' };
      if (replyMarkup) {
        options.reply_markup = replyMarkup.reply_markup || replyMarkup;
      }
      
      const escapedText = escapeMarkdown(text);
      await ctx.reply(escapedText, options);
      return true;
    } catch (error) {
      logging.error(`Telegram message error, attempt ${attempt + 1}: ${error.message}`);
      
      if (error.response && error.response.error_code === 400) {
        try {
          const plainOptions = {};
          if (replyMarkup) {
            plainOptions.reply_markup = replyMarkup.reply_markup || replyMarkup;
          }
          await ctx.reply(text, plainOptions);
          return true;
        } catch (plainError) {
          logging.error(`Plain text fallback also failed: ${plainError.message}`);
        }
      }
      
      if (attempt < MAX_TELEGRAM_RETRIES - 1) {
        await new Promise(resolve => setTimeout(resolve, TELEGRAM_RETRY_DELAY));
        continue;
      }
      return false;
    }
  }
  return false;
}

async function safeDeleteMessage(ctx, messageId = null) {
  try {
    const msgId = messageId || ctx.callbackQuery?.message?.message_id;
    if (msgId) {
      await ctx.deleteMessage(msgId);
    }
  } catch (error) {
    if (error.response?.error_code !== 400) {
      logging.error(`Failed to delete message: ${error.message}`);
    }
  }
}
// ============================================
// 🤖 AI BASE CLASS (ULTRAALLBET မှယူ)
// ============================================

class AIBase {
  constructor(userId, requiredHistory = 20) {
    this.userId = userId;
    this.requiredHistory = requiredHistory;
    this.numberHistory = [];
    this.resultHistory = [];
    this.predictions = [];
    this.accuracy = 0.5;
    this.patterns = {};
    this.lastNumber = null;
    this.lastResult = null;
  }

  addToHistory(number, result) {
    this.numberHistory.push(number);
    this.resultHistory.push(result);
    
    const maxHistory = this.requiredHistory * 2;
    if (this.numberHistory.length > maxHistory) {
      this.numberHistory.shift();
      this.resultHistory.shift();
    }
    
    this.lastNumber = number;
    this.lastResult = result;
    this.updatePatterns();
  }

  updatePatterns() {
    if (this.numberHistory.length < 3) return;
    
    for (let i = 0; i <= this.numberHistory.length - 3; i++) {
      const pattern = this.numberHistory.slice(i, i + 3).join('');
      const nextNumber = this.numberHistory[i + 3];
      if (nextNumber !== undefined) {
        if (!this.patterns[pattern]) this.patterns[pattern] = [];
        this.patterns[pattern].push(nextNumber);
      }
    }
    
    for (let i = 0; i <= this.numberHistory.length - 2; i++) {
      const pattern = this.numberHistory.slice(i, i + 2).join('');
      const nextNumber = this.numberHistory[i + 2];
      if (nextNumber !== undefined) {
        const key = `2d_${pattern}`;
        if (!this.patterns[key]) this.patterns[key] = [];
        this.patterns[key].push(nextNumber);
      }
    }
  }

  predictFromPattern(lastDigits) {
    if (!lastDigits || lastDigits.length === 0) return null;
    
    if (lastDigits.length >= 3) {
      const pattern3 = lastDigits.slice(-3).join('');
      if (this.patterns[pattern3] && this.patterns[pattern3].length > 0) {
        const nextNumbers = this.patterns[pattern3];
        const freq = {};
        nextNumbers.forEach(n => freq[n] = (freq[n] || 0) + 1);
        let maxNum = null, maxCount = 0;
        for (const [num, count] of Object.entries(freq)) {
          if (count > maxCount) {
            maxCount = count;
            maxNum = parseInt(num);
          }
        }
        return { number: maxNum, confidence: Math.min(95, 60 + maxCount * 5), pattern: pattern3 };
      }
    }
    
    if (lastDigits.length >= 2) {
      const pattern2 = lastDigits.slice(-2).join('');
      const key = `2d_${pattern2}`;
      if (this.patterns[key] && this.patterns[key].length > 0) {
        const nextNumbers = this.patterns[key];
        const freq = {};
        nextNumbers.forEach(n => freq[n] = (freq[n] || 0) + 1);
        let maxNum = null, maxCount = 0;
        for (const [num, count] of Object.entries(freq)) {
          if (count > maxCount) {
            maxCount = count;
            maxNum = parseInt(num);
          }
        }
        return { number: maxNum, confidence: Math.min(90, 50 + maxCount * 5), pattern: pattern2 };
      }
    }
    
    return null;
  }

  frequencyAnalysis() {
    if (this.numberHistory.length === 0) return null;
    
    const freq = Array(10).fill(0);
    this.numberHistory.forEach(n => freq[n]++);
    
    let maxNum = 0, maxFreq = 0;
    for (let i = 0; i < 10; i++) {
      if (freq[i] > maxFreq) {
        maxFreq = freq[i];
        maxNum = i;
      }
    }
    
    const confidence = Math.min(85, 40 + (maxFreq / this.numberHistory.length) * 50);
    return { number: maxNum, confidence: Math.round(confidence) };
  }

  trendAnalysis() {
    if (this.resultHistory.length < 3) return null;
    
    const last3 = this.resultHistory.slice(-3);
    const allSame = last3.every(r => r === last3[0]);
    
    if (allSame) {
      const opposite = last3[0] === 'B' ? 'S' : 'B';
      return { result: opposite, confidence: 70 };
    }
    return null;
  }

  getHistoryCount() { return this.numberHistory.length; }
  hasEnoughHistory() { return this.numberHistory.length >= this.requiredHistory; }
  getProgress() { return Math.min(100, Math.floor((this.numberHistory.length / this.requiredHistory) * 100)); }
}
// ============================================
// 🔥 TRX အတွက် လက်ရှိထွက်နေတဲ့ ဂဏန်းနဲ့ Rule Code ကိုယူရန်
// ============================================
const getCurrentTRXData = async (session, platform, userId) => {
  try {
    const platformConfig = PLATFORMS[platform] || PLATFORMS["CKLOTTERY"];
    let baseUrl = platformConfig.baseUrl;
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    
    const body = {
      typeID: 13,
      language: platform === '6LOTTERY' ? 7 : 0,
      random: crypto.randomBytes(16).toString('hex'),
      timestamp: Math.floor(Date.now() / 1000)
    };
    
    if (platform === '6LOTTERY') {
      body.signature = generateSignature6Lottery(body);
    } else {
      body.signature = signMd5(body).toUpperCase();
    }
    
    const response = await session.post(baseUrl + "GetTrxGameIssue", body, { timeout: 15000 });
    
    if (response.data && response.data.code === 0 && response.data.data) {
      const data = response.data.data;
      
      if (data.settled && data.settled.number) {
        const number = parseInt(data.settled.number.toString().slice(-1), 10);
        const issueNumber = data.settled.issueNumber || "N/A";
        const bigSmall = number >= 5 ? 'B' : 'S';
        const ruleCode = generateRuleCodeFromIssue(issueNumber, number);
        
        return {
          success: true,
          number: number,
          bigSmall: bigSmall,
          issueNumber: issueNumber,
          ruleCode: ruleCode
        };
      }
      
      if (data.predraw && data.predraw.issueNumber) {
        return {
          success: false,
          issueNumber: data.predraw.issueNumber,
          message: "ပွဲအသစ်စောင့်ဆိုင်းနေဆဲ"
        };
      }
    }
    
    return { success: false, message: "ဂဏန်းမရှိသေးပါ" };
    
  } catch (error) {
    logging.error(`❌ getCurrentTRXData error: ${error.message}`);
    return { success: false, error: error.message };
  }
};

const generateRuleCodeFromIssue = (issueNumber, lastNumber) => {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 
                   'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];
  
  let hash = 0;
  if (issueNumber && issueNumber !== 'N/A') {
    for (let i = 0; i < issueNumber.length; i++) {
      hash = ((hash << 5) - hash) + issueNumber.charCodeAt(i);
      hash |= 0;
    }
  } else {
    hash = Math.floor(Math.random() * 10000);
  }
  
  const absHash = Math.abs(hash);
  
  const letter1 = letters[absHash % 26];
  const num1 = (absHash % 9) + 1;
  const letter2 = letters[(absHash + 7) % 26];
  const num2 = lastNumber !== undefined ? lastNumber : (absHash % 10);
  const num3 = (absHash + 3) % 10;
  
  return `${letter1}${num1}${letter2}${num2}${num3}`;
};

const getGameHistory = async (session, platform, gameType, userId) => {
  try {
    const platformConfig = PLATFORMS[platform] || PLATFORMS["CKLOTTERY"];
    let baseUrl = platformConfig.baseUrl;
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    
    let typeId;
    if (gameType === "WINGO_30S") typeId = 30;
    else if (gameType === "WINGO_3MIN") typeId = 2;
    else if (gameType === "WINGO_5MIN") typeId = 3;
    else typeId = 1;
    
    const body = {
      pageSize: 10,
      pageNo: 1,
      typeId: typeId,
      language: platform === '6LOTTERY' ? 7 : 0,
      random: crypto.randomBytes(16).toString('hex'),
      timestamp: Math.floor(Date.now() / 1000)
    };
    
    if (platform === '6LOTTERY') {
      body.signature = generateSignature6Lottery(body);
    } else {
      body.signature = signMd5(body).toUpperCase();
    }
    
    const response = await session.post(baseUrl + "GetNoaverageEmerdList", body, { timeout: 15000 });
    
    if (response.data && response.data.code === 0 && response.data.data && response.data.data.list) {
      return response.data.data.list;
    }
    
    return [];
  } catch (error) {
    logging.error(`❌ getGameHistory error: ${error.message}`);
    return [];
  }
};
async function checkProfitAndStopLoss(userId, bot) {
  const settings = userSettings[userId] || {};
  const stats = safeGetUserStats(userId);
  
  const targetProfit = settings.target_profit;
  const stopLossLimit = settings.stop_loss;

  const isSniperStrategy = ["CYBER_SNIPER", "COLOR_SNIPER"].includes(settings.strategy);
  
  if (isSniperStrategy) {
    logging.info(`Skipping profit/stop-loss check for ${settings.strategy} strategy`);
    return false;
  }
  
  if (!targetProfit && !stopLossLimit) {
    return false;
  }
  
  let currentProfit;
  let balance;
  
  if (settings.virtual_mode) {
    currentProfit = (userStats[userId].virtual_balance || 0) - (userStats[userId].initial_balance || 0);
    balance = userStats[userId].virtual_balance;
  } else {
    currentProfit = userStats[userId].profit || 0;
    const session = userSessions[userId];
    balance = await getBalance(session, parseInt(userId));
  }
  
  if (targetProfit && currentProfit >= targetProfit) {
    settings.running = false;
    delete userWaitingForResult[userId];
    delete userShouldSkipNext[userId];
    
    settings.martin_index = 0;
    settings.dalembert_units = 1;
    settings.custom_index = 0;
    
    settings.profit_target_reached = true;
    settings.profit_target_message = `${EMOJI.TARGET} ${STYLE.HEADER('TARGET ACHIEVED')}\n` +
                                    `${STYLE.SEPARATOR}\n` +
                                    `${STYLE.ITEM(`Target: ${targetProfit} Ks`)}\n` +
                                    `${STYLE.ITEM(`Profit: ${currentProfit >= 0 ? '+' : ''}${currentProfit.toFixed(2)} Ks`)}\n` +
                                    `${STYLE.LAST_ITEM(`${settings.virtual_mode ? 'Virtual Balance' : 'Balance'}: ${balance?.toFixed(2) || '0.00'} Ks`)}`;
    
    try {
      const imagePath = await createResultImage('PROFIT', targetProfit, balance, settings.virtual_mode, currentProfit, userId);
      
      const restartKeyboard = Markup.inlineKeyboard([
        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
      ]);
      
      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
        caption: settings.profit_target_message,
        parse_mode: 'Markdown',
        reply_markup: restartKeyboard.reply_markup
      });
      
      fs.unlinkSync(imagePath);
    } catch (error) {
      logging.error(`Error creating/sending profit target image: ${error.message}`);
    }
    
    return true;
  }
  
  if (stopLossLimit && currentProfit <= -stopLossLimit) {
    settings.running = false;
    delete userWaitingForResult[userId];
    delete userShouldSkipNext[userId];
    
    settings.martin_index = 0;
    settings.dalembert_units = 1;
    settings.custom_index = 0;
    
    settings.stop_loss_reached = true;
    settings.stop_loss_message = `${EMOJI.STOP} ${STYLE.HEADER('STOP LOSS HIT')}\n` +
                               `${STYLE.SEPARATOR}\n` +
                               `${STYLE.ITEM(`Limit: ${stopLossLimit} Ks`)}\n` +
                               `${STYLE.ITEM(`Loss: ${Math.abs(currentProfit).toFixed(2)} Ks`)}\n` +
                               `${STYLE.LAST_ITEM(`${settings.virtual_mode ? 'Virtual Balance' : 'Balance'}: ${balance?.toFixed(2) || '0.00'} Ks`)}`;
    
    try {
      const imagePath = await createResultImage('STOP LOSS', stopLossLimit, balance, settings.virtual_mode, currentProfit, userId);
      
      const restartKeyboard = Markup.inlineKeyboard([
        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
      ]);
      
      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
        caption: settings.stop_loss_message,
        parse_mode: 'Markdown',
        reply_markup: restartKeyboard.reply_markup
      });
      
      fs.unlinkSync(imagePath);
    } catch (error) {
      logging.error(`Error creating/sending stop loss image: ${error.message}`);
    }
    
    return true;
  }
  
  return false;
}

function ensureUserStatsInitialized(userId) {
  if (!userStats[userId]) {
    const settings = userSettings[userId] || {};
    userStats[userId] = {
      start_balance: 0,
      profit: 0,
      virtual_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0,
      initial_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0
    };
    logging.info(`Initialized userStats for user ${userId}`);
  }
}

function safeGetUserStats(userId) {
  if (!userStats[userId]) {
    const settings = userSettings[userId] || {};
    userStats[userId] = {
      start_balance: 0,
      profit: 0,
      virtual_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0,
      initial_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0
    };
    logging.info(`Created userStats for ${userId}`);
  }
  return userStats[userId];
}

// 1. CYBER_SNIPER
const SNIPER_MAX_HITS = 2;
const SNIPER_MAX_LOSSES = 4;
const SNIPER_NOTIFICATIONS = true;

function getCyberSniperPrediction(userId) {
  const state = userSettings[userId].cyber_sniper_state || {
    active: false,
    direction: null,
    sequence: [],
    step: 0,
    hit_count: 0,
    got_same_result: false
  };

  const lastNumbers = userLastResults[userId] || [];
  const lastNumStr = lastNumbers.length > 0 ? lastNumbers[lastNumbers.length - 1] : null;

  if (!state.active && lastNumStr) {
    if (lastNumStr === "0") {
      state.active = true;
      state.direction = "B";
      state.sequence = ["B"];
      state.step = 0;
      state.hit_count = 0;
      state.got_same_result = false;
      logging.info(`CYBER_SNIPER: Triggered by 0. Betting BIG.`);
    } else if (lastNumStr === "9") {
      state.active = true;
      state.direction = "S";
      state.sequence = ["S"];
      state.step = 0;
      state.hit_count = 0;
      state.got_same_result = false;
      logging.info(`CYBER_SNIPER: Triggered by 9. Betting SMALL.`);
    }
  }

  userSettings[userId].cyber_sniper_state = state;

  if (state.active) {
    if (state.step < state.sequence.length) {
      return { choice: state.sequence[state.step], shouldSkip: false };
    } else {
      return { choice: state.direction, shouldSkip: false };
    }
  } else {
    return { choice: 'B', shouldSkip: true }; 
  }
}

// 2. QUANTUM_CALC 
function getQuantumCalcPrediction(userId) {
  if (!userAllResults[userId] || userAllResults[userId].length < 5) {
    return 'B';
  }

  const latest5 = userAllResults[userId].slice(-5);
  const numericLatest5 = latest5.map(r => r === 'B' ? 7 : 2);
  const sumLatest = numericLatest5.reduce((a, b) => a + b, 0);

  const remainingHistory = userAllResults[userId].slice(0, -5);
  let sumHistory = 0;
  if (remainingHistory.length > 0) {
    const numericHistory = remainingHistory.map(r => r === 'B' ? 7 : 2);
    sumHistory = numericHistory.reduce((a, b) => a + b, 0);
  }

  const diff = Math.abs(sumLatest - sumHistory);
  const lastDigit = diff % 10;
  const isTwoDigitCalc = Math.abs(sumLatest - sumHistory) >= 10;

  logging.info(`QUANTUM_CALC: SumLatest=${sumLatest}, SumHistory=${sumHistory}, Diff=${diff}, LastDigit=${lastDigit}, Is2Digit=${isTwoDigitCalc}`);

  if (isTwoDigitCalc) {
    if (lastDigit >= 5) return 'S';
    else return 'B';
  } else {
    if (lastDigit >= 5) return 'B';
    else return 'S';
  }
}

// 3. TIME_WARP
function getTimeWarpPrediction(userId) {
  if (!userSettings[userId].time_warp_pos) {
    userSettings[userId].time_warp_pos = 8; 
  }
  const pos = userSettings[userId].time_warp_pos;

  if (!userAllResults[userId] || userAllResults[userId].length < pos) {
    const last = userAllResults[userId]?.slice(-1)[0];
    return last || 'B';
  }

  const index = userAllResults[userId].length - pos;
  const prediction = userAllResults[userId][index];
  logging.info(`TIME_WARP: Looking back ${pos} positions (index ${index}), found ${prediction}`);
  return prediction;
}


// 4. COLOR SNIPER
function getColorSniperPrediction(userId) {
  const state = userSettings[userId].color_sniper_state || {
    active: false,
    step: 0,
    hit_count: 0,
    waiting_for_trigger: true
  };

  const lastNumbers = userLastResults[userId] || [];
  const lastNumStr = lastNumbers.length > 0 ? lastNumbers[lastNumbers.length - 1] : null;

  if (!state.active && state.waiting_for_trigger && lastNumStr) {
    if (lastNumStr === "1" || lastNumStr === "7") {
      state.active = true;
      state.waiting_for_trigger = false;
      state.step = 0;
      state.hit_count = 0;
      logging.info(`COLOR_SNIPER: Triggered by ${lastNumStr}. Betting RED.`);
    }
  }

  userSettings[userId].color_sniper_state = state;

  if (state.active) {
    return { choice: 'R', shouldSkip: false };
  } else {
    return { choice: 'R', shouldSkip: true };
  }
}
// ============================================
// 🇺🇸 US AI - History 20 ပွဲ
// ============================================
let userUSAIPredictor = {};

class USAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 20);
    this.name = '🇺🇸 US AI';
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    const lastDigits = this.numberHistory.slice(-5);
    const patternMatch = this.predictFromPattern(lastDigits);
    
    if (patternMatch && patternMatch.confidence > 60) {
      const predictedNumber = patternMatch.number;
      prediction = predictedNumber >= 5 ? 'B' : 'S';
      confidence = patternMatch.confidence;
      method = `Pattern: ${patternMatch.pattern} → ${predictedNumber}`;
    }
    
    if (!prediction && this.hasEnoughHistory()) {
      const freqAnalysis = this.frequencyAnalysis();
      if (freqAnalysis) {
        const predictedNumber = freqAnalysis.number;
        prediction = predictedNumber >= 5 ? 'B' : 'S';
        confidence = freqAnalysis.confidence;
        method = `Frequency: ${predictedNumber} appears most often`;
      }
    }
    
    if (!prediction) {
      const trend = this.trendAnalysis();
      if (trend) {
        prediction = trend.result;
        confidence = trend.confidence;
        method = `Trend: ${this.resultHistory.slice(-3).join('')} → opposite`;
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const usMap = { 0: 'B', 1: 'S', 2: 'B', 3: 'S', 4: 'B', 5: 'S', 6: 'B', 7: 'S', 8: 'B', 9: 'S' };
      prediction = usMap[this.lastNumber];
      confidence = 45;
      method = `US Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 10));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getUSAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userUSAIPredictor[userId]) userUSAIPredictor[userId] = new USAIPredictor(userId);
    
    const predictor = userUSAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇺🇸 US AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇺🇸 US AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇬🇧 UK AI - History 30 ပွဲ
// ============================================
let userUKAIPredictor = {};

class UKAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 30);
    this.name = '🇬🇧 UK AI';
    this.statistics = { mean: 0, std: 0, median: 0 };
  }

  calculateStatistics() {
    if (this.numberHistory.length === 0) return;
    const sum = this.numberHistory.reduce((a, b) => a + b, 0);
    this.statistics.mean = sum / this.numberHistory.length;
    const variance = this.numberHistory.reduce((a, b) => a + Math.pow(b - this.statistics.mean, 2), 0) / this.numberHistory.length;
    this.statistics.std = Math.sqrt(variance);
    const sorted = [...this.numberHistory].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    this.statistics.median = sorted.length % 2 === 0 ? (sorted[mid-1] + sorted[mid]) / 2 : sorted[mid];
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    this.calculateStatistics();
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    if (this.hasEnoughHistory()) {
      const predictedNumber = Math.round(this.statistics.mean + (Math.random() - 0.5) * this.statistics.std);
      const boundedNumber = Math.min(9, Math.max(0, predictedNumber));
      prediction = boundedNumber >= 5 ? 'B' : 'S';
      confidence = Math.min(85, 55 + Math.floor(this.statistics.std * 5));
      method = `Statistical: μ=${this.statistics.mean.toFixed(1)}, σ=${this.statistics.std.toFixed(1)} → ${boundedNumber}`;
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 55) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.numberHistory.length >= 5) {
      const lastNum = this.numberHistory[this.numberHistory.length - 1];
      const transitions = {};
      for (let i = 0; i < this.numberHistory.length - 1; i++) {
        if (this.numberHistory[i] === lastNum) {
          const next = this.numberHistory[i + 1];
          transitions[next] = (transitions[next] || 0) + 1;
        }
      }
      if (Object.keys(transitions).length > 0) {
        let maxNext = null, maxCount = 0;
        for (const [num, count] of Object.entries(transitions)) {
          if (count > maxCount) {
            maxCount = count;
            maxNext = parseInt(num);
          }
        }
        if (maxNext !== null) {
          prediction = maxNext >= 5 ? 'B' : 'S';
          confidence = Math.min(80, 50 + maxCount * 10);
          method = `Markov: ${lastNum} → ${maxNext}`;
        }
      }
    }
    
    if (!prediction && this.hasEnoughHistory()) {
      const freqAnalysis = this.frequencyAnalysis();
      if (freqAnalysis) {
        prediction = freqAnalysis.number >= 5 ? 'B' : 'S';
        confidence = freqAnalysis.confidence;
        method = `Frequency: ${freqAnalysis.number} appears most often`;
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const ukMap = { 0: 'S', 1: 'B', 2: 'S', 3: 'B', 4: 'S', 5: 'B', 6: 'S', 7: 'B', 8: 'S', 9: 'B' };
      prediction = ukMap[this.lastNumber];
      confidence = 45;
      method = `UK Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 8));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getUKAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userUKAIPredictor[userId]) userUKAIPredictor[userId] = new UKAIPredictor(userId);
    
    const predictor = userUKAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇬🇧 UK AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇬🇧 UK AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇯🇵 JAPAN AI - History 25 ပွဲ
// ============================================
let userJapanAIPredictor = {};

class JapanAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 25);
    this.name = '🇯🇵 Japan AI';
    this.fibonacci = [0, 1, 1, 2, 3, 5, 8, 13, 21, 34];
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    if (this.numberHistory.length >= 5) {
      const last5 = this.numberHistory.slice(-5);
      const fibPattern = last5.map((n, i) => {
        const fibIdx = i % this.fibonacci.length;
        return n === this.fibonacci[fibIdx] ? 1 : 0;
      }).reduce((a, b) => a + b, 0);
      
      if (fibPattern >= 3) {
        const nextFib = this.fibonacci[last5.length % this.fibonacci.length];
        if (nextFib <= 9) {
          prediction = nextFib >= 5 ? 'B' : 'S';
          confidence = 70 + fibPattern * 5;
          method = `Fibonacci pattern → ${nextFib}`;
        }
      }
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 55) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.numberHistory.length >= 9) {
      const tenkan = this.numberHistory.slice(-9);
      const tenkanHigh = Math.max(...tenkan);
      const tenkanLow = Math.min(...tenkan);
      const tenkanLine = (tenkanHigh + tenkanLow) / 2;
      const lastPrice = this.lastNumber;
      
      if (lastPrice > tenkanLine) {
        prediction = 'B';
        confidence = 65;
        method = 'Ichimoku: Price above Tenkan → BIG';
      } else if (lastPrice < tenkanLine) {
        prediction = 'S';
        confidence = 65;
        method = 'Ichimoku: Price below Tenkan → SMALL';
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const japanMap = { 0: 'B', 1: 'B', 2: 'S', 3: 'S', 4: 'B', 5: 'B', 6: 'S', 7: 'S', 8: 'B', 9: 'S' };
      prediction = japanMap[this.lastNumber];
      confidence = 45;
      method = `Japan Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 9));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getJapanAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userJapanAIPredictor[userId]) userJapanAIPredictor[userId] = new JapanAIPredictor(userId);
    
    const predictor = userJapanAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇯🇵 Japan AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇯🇵 Japan AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇩🇪 GERMANY AI - History 25 ပွဲ
// ============================================
let userGermanyAIPredictor = {};

class GermanyAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 25);
    this.name = '🇩🇪 Germany AI';
  }

  gaussianProcess() {
    if (this.numberHistory.length < 5) return null;
    const mean = this.numberHistory.reduce((a, b) => a + b, 0) / this.numberHistory.length;
    const variance = this.numberHistory.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / this.numberHistory.length;
    const std = Math.sqrt(variance);
    return { mean, std };
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    const gaussian = this.gaussianProcess();
    if (gaussian && this.hasEnoughHistory()) {
      const predictedNumber = Math.round(gaussian.mean + (Math.random() - 0.5) * gaussian.std);
      const boundedNumber = Math.min(9, Math.max(0, predictedNumber));
      prediction = boundedNumber >= 5 ? 'B' : 'S';
      confidence = Math.min(85, 60 + Math.floor(gaussian.std * 3));
      method = `Gaussian: μ=${gaussian.mean.toFixed(1)}, σ=${gaussian.std.toFixed(1)} → ${boundedNumber}`;
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 60) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.numberHistory.length >= 5) {
      const last5 = this.numberHistory.slice(-5);
      const avg = last5.reduce((a, b) => a + b, 0) / 5;
      const predictedNumber = Math.round(avg);
      prediction = predictedNumber >= 5 ? 'B' : 'S';
      confidence = 60;
      method = `Precision: last5 avg=${avg.toFixed(1)} → ${predictedNumber}`;
    }
    
    if (!prediction && this.lastNumber !== null) {
      const germanyMap = { 0: 'S', 1: 'S', 2: 'B', 3: 'B', 4: 'S', 5: 'S', 6: 'B', 7: 'B', 8: 'S', 9: 'B' };
      prediction = germanyMap[this.lastNumber];
      confidence = 45;
      method = `Germany Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 9));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getGermanyAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userGermanyAIPredictor[userId]) userGermanyAIPredictor[userId] = new GermanyAIPredictor(userId);
    
    const predictor = userGermanyAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇩🇪 Germany AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇩🇪 Germany AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇷🇺 RUSSIA AI - History 20 ပွဲ
// ============================================
let userRussiaAIPredictor = {};

class RussiaAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 20);
    this.name = '🇷🇺 Russia AI';
  }

  kalmanFilter() {
    if (this.numberHistory.length < 5) return null;
    let x = this.numberHistory[this.numberHistory.length - 1];
    let p = 1;
    const q = 0.1, r = 0.1;
    for (let i = 1; i < Math.min(10, this.numberHistory.length); i++) {
      const z = this.numberHistory[this.numberHistory.length - 1 - i];
      p = p + q;
      const k = p / (p + r);
      x = x + k * (z - x);
      p = (1 - k) * p;
    }
    return Math.round(x);
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    const kalman = this.kalmanFilter();
    if (kalman !== null && this.hasEnoughHistory()) {
      prediction = kalman >= 5 ? 'B' : 'S';
      confidence = 70;
      method = `Kalman filter → ${kalman}`;
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 60) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.numberHistory.length >= 5) {
      const returns = [];
      for (let i = 1; i < this.numberHistory.length; i++) {
        returns.push(this.numberHistory[i] - this.numberHistory[i-1]);
      }
      const meanReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
      const predictedNumber = Math.round(this.lastNumber + meanReturn);
      const boundedNumber = Math.min(9, Math.max(0, predictedNumber));
      prediction = boundedNumber >= 5 ? 'B' : 'S';
      confidence = 60;
      method = `Stochastic: last=${this.lastNumber}, mean return=${meanReturn.toFixed(2)} → ${boundedNumber}`;
    }
    
    if (!prediction && this.lastNumber !== null) {
      const russiaMap = { 0: 'B', 1: 'B', 2: 'S', 3: 'S', 4: 'B', 5: 'S', 6: 'B', 7: 'S', 8: 'B', 9: 'S' };
      prediction = russiaMap[this.lastNumber];
      confidence = 45;
      method = `Russia Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 10));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getRussiaAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userRussiaAIPredictor[userId]) userRussiaAIPredictor[userId] = new RussiaAIPredictor(userId);
    
    const predictor = userRussiaAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇷🇺 Russia AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇷🇺 Russia AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇮🇱 ISRAEL AI - History 30 ပွဲ
// ============================================
let userIsraelAIPredictor = {};

class IsraelAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 30);
    this.name = '🇮🇱 Israel AI';
  }

  anomalyDetection() {
    if (this.numberHistory.length < 10) return null;
    const mean = this.numberHistory.reduce((a, b) => a + b, 0) / this.numberHistory.length;
    const std = Math.sqrt(this.numberHistory.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / this.numberHistory.length);
    const zScore = Math.abs(this.lastNumber - mean) / std;
    return { zScore, mean, std, isAnomaly: zScore > 2 };
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    const anomaly = this.anomalyDetection();
    if (anomaly && anomaly.isAnomaly && this.hasEnoughHistory()) {
      const opposite = this.lastResult === 'B' ? 'S' : 'B';
      prediction = opposite;
      confidence = 75;
      method = `Anomaly detected (z=${anomaly.zScore.toFixed(1)}) → opposite`;
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 60) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.numberHistory.length >= 10) {
      const volatility = [];
      for (let i = 1; i < this.numberHistory.length; i++) {
        volatility.push(Math.abs(this.numberHistory[i] - this.numberHistory[i-1]));
      }
      const avgVolatility = volatility.reduce((a, b) => a + b, 0) / volatility.length;
      
      if (avgVolatility > 3) {
        prediction = Math.random() < 0.5 ? 'B' : 'S';
        confidence = 55;
        method = `High volatility (${avgVolatility.toFixed(1)}) → random`;
      } else {
        const freqAnalysis = this.frequencyAnalysis();
        if (freqAnalysis) {
          prediction = freqAnalysis.number >= 5 ? 'B' : 'S';
          confidence = freqAnalysis.confidence;
          method = `Low volatility → frequency: ${freqAnalysis.number}`;
        }
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const israelMap = { 0: 'S', 1: 'B', 2: 'S', 3: 'B', 4: 'S', 5: 'B', 6: 'S', 7: 'B', 8: 'S', 9: 'B' };
      prediction = israelMap[this.lastNumber];
      confidence = 45;
      method = `Israel Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 8));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getIsraelAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userIsraelAIPredictor[userId]) userIsraelAIPredictor[userId] = new IsraelAIPredictor(userId);
    
    const predictor = userIsraelAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇮🇱 Israel AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇮🇱 Israel AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🇨🇳 CHINA AI - History 30 ပွဲ
// ============================================
let userChinaAIPredictor = {};

class ChinaAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 30);
    this.name = '🇨🇳 China AI';
    this.yinYangBalance = 0.5;
  }

  updateYinYang() {
    if (this.resultHistory.length === 0) return;
    const yin = this.resultHistory.filter(r => r === 'S').length;
    const yang = this.resultHistory.filter(r => r === 'B').length;
    this.yinYangBalance = yin / (yin + yang);
  }

  quantumSuperposition() {
    if (this.numberHistory.length < 10) return null;
    const freq = Array(10).fill(0);
    this.numberHistory.slice(-20).forEach(n => freq[n]++);
    const total = freq.reduce((a, b) => a + b, 0);
    const probabilities = freq.map(s => s / total);
    const quantumStates = probabilities.map(p => Math.sqrt(p));
    const sumSquares = quantumStates.reduce((a, b) => a + b * b, 0);
    const normalized = quantumStates.map(q => (q * q) / sumSquares);
    let maxIdx = 0;
    for (let i = 1; i < 10; i++) {
      if (normalized[i] > normalized[maxIdx]) maxIdx = i;
    }
    return { number: maxIdx, confidence: Math.round(normalized[maxIdx] * 100) };
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    this.updateYinYang();
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    
    const quantum = this.quantumSuperposition();
    if (quantum && this.hasEnoughHistory()) {
      prediction = quantum.number >= 5 ? 'B' : 'S';
      confidence = quantum.confidence;
      method = `Quantum superposition → ${quantum.number}`;
    }
    
    if (!prediction && this.resultHistory.length >= 5) {
      if (this.yinYangBalance > 0.7) {
        prediction = 'B';
        confidence = 70;
        method = `Yin Yang: Balance ${this.yinYangBalance.toFixed(2)} (Yang dominant) → BIG`;
      } else if (this.yinYangBalance < 0.3) {
        prediction = 'S';
        confidence = 70;
        method = `Yin Yang: Balance ${this.yinYangBalance.toFixed(2)} (Yin dominant) → SMALL`;
      }
    }
    
    if (!prediction) {
      const lastDigits = this.numberHistory.slice(-5);
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 55) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const chinaMap = { 0: 'B', 1: 'S', 2: 'B', 3: 'S', 4: 'B', 5: 'S', 6: 'B', 7: 'S', 8: 'B', 9: 'S' };
      prediction = chinaMap[this.lastNumber];
      confidence = 45;
      method = `China Map: ${this.lastNumber} → ${prediction}`;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 8));
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress,
      yinYangBalance: this.yinYangBalance
    };
  }
}

const getChinaAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userChinaAIPredictor[userId]) userChinaAIPredictor[userId] = new ChinaAIPredictor(userId);
    
    const predictor = userChinaAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🇨🇳 China AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🇨🇳 China AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🤖 ADAPTIVE AI - Self Learning (History 15)
// ============================================
let userAdaptiveAIPredictor = {};

class AdaptiveAIPredictor extends AIBase {
  constructor(userId) {
    super(userId, 15);
    this.name = '🤖 Adaptive AI';
    this.successfulPatterns = {};
    this.failedPatterns = {};
    this.lastPatternUsed = null;
  }

  getBestPattern(lastDigits) {
    if (!lastDigits || lastDigits.length < 2) return null;
    const pattern2 = lastDigits.slice(-2).join('');
    const pattern3 = lastDigits.length >= 3 ? lastDigits.slice(-3).join('') : null;
    let bestPattern = null;
    let bestScore = -1;
    
    if (pattern3 && (this.successfulPatterns[pattern3] || this.failedPatterns[pattern3])) {
      const success = this.successfulPatterns[pattern3] || 0;
      const fail = this.failedPatterns[pattern3] || 0;
      const score = success - fail;
      if (score > bestScore) { bestScore = score; bestPattern = pattern3; }
    }
    
    if (pattern2 && (this.successfulPatterns[pattern2] || this.failedPatterns[pattern2])) {
      const success = this.successfulPatterns[pattern2] || 0;
      const fail = this.failedPatterns[pattern2] || 0;
      const score = success - fail;
      if (score > bestScore) { bestScore = score; bestPattern = pattern2; }
    }
    
    return bestPattern;
  }

  predict(lastNumber = null) {
    if (this.numberHistory.length === 0) {
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 30, method: 'Random - No data', historyCount: 0, progress: 0 };
    }
    
    let prediction = null;
    let confidence = 50;
    let method = 'Random';
    let patternUsed = null;
    
    const lastDigits = this.numberHistory.slice(-5);
    const bestPattern = this.getBestPattern(lastDigits);
    
    if (bestPattern) {
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.number !== undefined) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = Math.min(85, 60 + (this.successfulPatterns[bestPattern] || 0) * 5);
        method = `Learned pattern: ${bestPattern} → ${patternMatch.number}`;
        patternUsed = bestPattern;
      }
    }
    
    if (!prediction) {
      const patternMatch = this.predictFromPattern(lastDigits);
      if (patternMatch && patternMatch.confidence > 55) {
        prediction = patternMatch.number >= 5 ? 'B' : 'S';
        confidence = patternMatch.confidence;
        method = `Pattern: ${patternMatch.pattern} → ${patternMatch.number}`;
        patternUsed = patternMatch.pattern;
      }
    }
    
    if (!prediction) {
      const trend = this.trendAnalysis();
      if (trend) {
        prediction = trend.result;
        confidence = trend.confidence;
        method = `Trend: ${this.resultHistory.slice(-3).join('')} → opposite`;
      }
    }
    
    if (!prediction && this.hasEnoughHistory()) {
      const freqAnalysis = this.frequencyAnalysis();
      if (freqAnalysis) {
        prediction = freqAnalysis.number >= 5 ? 'B' : 'S';
        confidence = freqAnalysis.confidence;
        method = `Frequency: ${freqAnalysis.number} appears most often`;
      }
    }
    
    if (!prediction && this.lastNumber !== null) {
      const lastNum = this.lastNumber;
      if (lastNum >= 5) {
        prediction = 'S';
        method = `Last number ${lastNum} (BIG) → opposite SMALL`;
      } else {
        prediction = 'B';
        method = `Last number ${lastNum} (SMALL) → opposite BIG`;
      }
      confidence = 45;
    }
    
    if (!prediction) {
      prediction = Math.random() < 0.5 ? 'B' : 'S';
      confidence = 35;
      method = 'Random';
    }
    
    const progress = this.getProgress();
    confidence = Math.min(95, confidence + Math.floor(progress / 10));
    
    this.lastPatternUsed = patternUsed;
    
    return {
      result: prediction,
      confidence: confidence,
      method: method,
      patternUsed: patternUsed,
      historyCount: this.numberHistory.length,
      requiredHistory: this.requiredHistory,
      progress: progress
    };
  }
}

const getAdaptiveAIPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };

    if (!userAdaptiveAIPredictor[userId]) userAdaptiveAIPredictor[userId] = new AdaptiveAIPredictor(userId);
    
    const predictor = userAdaptiveAIPredictor[userId];
    let lastNumber, currentResult;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = currentData.number;
      currentResult = currentData.bigSmall;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      currentResult = lastNumber >= 5 ? 'B' : 'S';
    }
    
    predictor.addToHistory(lastNumber, currentResult);
    const prediction = predictor.predict(lastNumber);
    
    logging.info(`🤖 Adaptive AI: ${gameType} - History ${predictor.getHistoryCount()}/${predictor.requiredHistory} → ${prediction.result} [${prediction.confidence}%]`);
    
    return { result: prediction.result, confidence: prediction.confidence, method: prediction.method };
  } catch (error) {
    logging.error(`🤖 Adaptive AI ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 🧠 AI PRO+ - Ensemble of All AI Models
// ============================================
const getAIProPlusPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) {
      logging.error(`🧠 AI PRO+: ❌ Session မရှိပါ user ${userId}`);
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
    }

    // နိုင်ငံ AI (၇) နိုင်ငံကို ခေါ်မယ်
    const [
      usAI, ukAI, japanAI, germanyAI, russiaAI, israelAI, chinaAI
    ] = await Promise.allSettled([
      getUSAIPrediction(userId, platform, gameType),
      getUKAIPrediction(userId, platform, gameType),
      getJapanAIPrediction(userId, platform, gameType),
      getGermanyAIPrediction(userId, platform, gameType),
      getRussiaAIPrediction(userId, platform, gameType),
      getIsraelAIPrediction(userId, platform, gameType),
      getChinaAIPrediction(userId, platform, gameType)
    ]);

    const votes = [];
    
    const aiResults = [
      { name: 'USA', result: usAI, weight: 1.0 },
      { name: 'UK', result: ukAI, weight: 1.0 },
      { name: 'Japan', result: japanAI, weight: 1.0 },
      { name: 'Germany', result: germanyAI, weight: 1.0 },
      { name: 'Russia', result: russiaAI, weight: 1.0 },
      { name: 'Israel', result: israelAI, weight: 1.0 },
      { name: 'China', result: chinaAI, weight: 1.0 }
    ];

    for (const ai of aiResults) {
      if (ai.result.status === 'fulfilled' && ai.result.value) {
        const value = ai.result.value;
        if (value.result) {
          const confidence = value.confidence || 50;
          const voteWeight = ai.weight * (confidence / 50);
          votes.push({
            result: value.result,
            weight: voteWeight
          });
        }
      }
    }

    if (votes.length === 0) {
      logging.warning(`🧠 AI PRO+: ${gameType} - နိုင်ငံ AI တစ်ခုမှ မရပါ၊ random သုံးမယ်`);
      return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
    }

    let bigWeight = 0, smallWeight = 0;
    for (const vote of votes) {
      if (vote.result === 'B') bigWeight += vote.weight;
      else smallWeight += vote.weight;
    }

    const result = bigWeight >= smallWeight ? 'B' : 'S';
    
    logging.info(`🧠 AI PRO+: ${gameType} - နိုင်ငံ ${votes.length}/၇ ခု၊ B=${bigWeight.toFixed(2)} S=${smallWeight.toFixed(2)} → ${result}`);

    return { result: result, confidence: Math.round((bigWeight + smallWeight) / votes.length * 10) };

  } catch (error) {
    logging.error(`🧠 AI PRO+ ERROR: ${error.message}`);
    return { result: Math.random() < 0.5 ? 'B' : 'S', confidence: 50 };
  }
};
// ============================================
// 📟 RULEJACK Strategy - User Defined Rules
// ============================================
const getRuleJackPrediction = async (userId, platform, gameType = "TRX") => {
  try {
    const session = userSessions[userId];
    if (!session) {
      return { result: null, skip: true, reason: "Session မရှိပါ" };
    }

    const ruleMap = userSettings[userId]?.rulejack_map || {};

    if (Object.keys(ruleMap).length === 0) {
      return { result: null, skip: true, reason: "Rule မရှိပါ" };
    }

    let lastNumber, issueNumber;
    
    if (gameType === "TRX") {
      const currentData = await getCurrentTRXData(session, platform, userId);
      if (!currentData.success) {
        return { result: null, skip: true, reason: "ဂဏန်းမရှိသေး" };
      }
      lastNumber = currentData.number;
      issueNumber = currentData.issueNumber;
    } else {
      const history = await getGameHistory(session, platform, gameType, userId);
      if (!history || history.length === 0) {
        return { result: null, skip: true, reason: "History မရှိပါ" };
      }
      lastNumber = parseInt(history[0].number.toString(), 10) % 10;
      issueNumber = history[0].issueNumber || "N/A";
    }

    if (ruleMap[lastNumber] !== undefined) {
      const prediction = ruleMap[lastNumber];
      
      if (userSettings[userId]?.running) {
        const betMessage = `📟 RULEJACK: 🎯 ${gameType}\n➡️ ဂဏန်း ${lastNumber} → ${prediction === 'B' ? 'BIG' : 'SMALL'}`;
        sendMessageWithRetry(userId, betMessage).catch(e => {});
      }
      
      return { result: prediction, skip: false };
    }

    if (userSettings[userId]?.running) {
      const skipMessage = `📟 RULEJACK: ⏭️ ${gameType}\n➡️ ဂဏန်း ${lastNumber} Rule ထဲမှာမပါ၊ Skipping...`;
      sendMessageWithRetry(userId, skipMessage).catch(e => {});
    }
    
    return { result: null, skip: true, reason: "Rule ထဲမှာမပါ" };

  } catch (error) {
    logging.error(`📟 RULEJACK ERROR: ${error.message}`);
    return { result: null, skip: true, reason: "Error" };
  }
};

async function createSniperImage(type, userId, strategyName, hitCount, lossCount, maxHits, maxLosses, profit = 0, balance = 0) {
  const canvas = createCanvas(800, 600);
  const ctx = canvas.getContext('2d');
  
  let gradient;
  if (type === 'HIT' || type === 'MISSION_COMPLETE') {
    gradient = ctx.createLinearGradient(0, 0, 800, 600);
    gradient.addColorStop(0, '#00C851');
    gradient.addColorStop(0.5, '#007E33');
    gradient.addColorStop(1, '#004d00');
  } else if (type === 'LOSS' || type === 'MAX_LOSSES') {
    gradient = ctx.createLinearGradient(0, 0, 800, 600);
    gradient.addColorStop(0, '#ff4444');
    gradient.addColorStop(0.5, '#CC0000');
    gradient.addColorStop(1, '#800000');
  } else {
    gradient = ctx.createLinearGradient(0, 0, 800, 600);
    gradient.addColorStop(0, '#33b5e5');
    gradient.addColorStop(0.5, '#0099CC');
    gradient.addColorStop(1, '#006699');
  }
  
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 800, 600);
  
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  for (let i = 0; i < 15; i++) {
    const x = Math.random() * 800;
    const y = Math.random() * 600;
    const radius = Math.random() * 30 + 10;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.setLineDash([15, 10]);
  ctx.strokeRect(20, 20, 760, 560);
  ctx.setLineDash([]);
  
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  
  let title = '';
  let titleColor = '#FFFFFF';
  
  switch(type) {
    case 'HIT':
      title = 'SNIPER HIT';
      titleColor = '#00FF00';
      break;
    case 'LOSS':
      title = 'SNIPER LOSS';
      titleColor = '#FF4444';
      break;
    case 'MISSION_COMPLETE':
      title = 'MISSION COMPLETE';
      titleColor = '#FFD700';
      break;
    case 'MAX_LOSSES':
      title = 'MAX LOSSES REACHED';
      titleColor = '#FF4444';
      break;
  }
  
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 48px "Arial Black", sans-serif';
  ctx.fillText(title, 400, 120);
  
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 36px Arial';
  ctx.fillText(`${strategyName}`, 400, 180);
  
  ctx.beginPath();
  ctx.moveTo(100, 200);
  ctx.lineTo(700, 200);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.stroke();
  
  ctx.font = 'bold 32px Arial';
  ctx.textAlign = 'left';
  
  ctx.fillStyle = '#ffffff';
  ctx.fillText('HITS:', 280, 240);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(`${hitCount}/${maxHits}`, 480, 240);
  
  ctx.fillStyle = '#ffffff';
  ctx.fillText('LOSSES:', 280, 290);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(`${lossCount}/${maxLosses}`, 480, 290);
  
  ctx.font = 'bold 32px Arial';
  ctx.textAlign = 'center';
  
  let statusMessage = '';
  if (type === 'HIT') {
    statusMessage = 'Target Acquired!';
    ctx.fillStyle = '#00FF00';
  } else if (type === 'LOSS') {
    statusMessage = 'Target Missed';
    ctx.fillStyle = '#FF4444';
  } else if (type === 'MISSION_COMPLETE') {
    statusMessage = 'Mission Successfully Completed!';
    ctx.fillStyle = '#FFD700';
  } else if (type === 'MAX_LOSSES_REACHED') {
    statusMessage = 'Session Terminated - Too Many Losses';
    ctx.fillStyle = '#FF4444';
  }
  
  ctx.fillText(statusMessage, 400, 370);
  
  if (type === 'MISSION_COMPLETE' && profit > 0) {
    ctx.font = '28px Arial';
    ctx.fillStyle = '#00FF00';
    ctx.fillText(`Profit: +${profit.toFixed(2)} Ks`, 400, 420);
  }

  if (type === 'MISSION_COMPLETE' || type === 'MAX_LOSSES') {
    ctx.font = 'bold 28px Arial';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    
    const settings = userSettings[userId] || {};
    const isVirtual = settings.virtual_mode || false;
    const balanceText = isVirtual ? 'Virtual Balance' : 'Real Balance';
    
    ctx.fillText(`${balanceText}: ${balance.toFixed(2)} Ks`, 400, 450);
  }
  
  ctx.font = '20px Arial';
  ctx.fillStyle = '#CCCCCC';
  ctx.textAlign = 'center';
  ctx.fillText(`User ID: ${userId}`, 400, 500);
  
  const now = new Date();
  ctx.fillText(now.toLocaleString(), 400, 530);
  
  ctx.font = 'bold 24px Arial';
  ctx.fillStyle = '#FFFFFF';
  
  const imagePath = path.join(__dirname, `sniper_${type.toLowerCase()}_${userId}_${Date.now()}.png`);
  const out = fs.createWriteStream(imagePath);
  const stream = canvas.createPNGStream();
  stream.pipe(out);
  
  return new Promise((resolve, reject) => {
    out.on('finish', () => resolve(imagePath));
    out.on('error', reject);
  });
}

async function handleSniperHit(userId, strategyName, bot, isWin) {
  const settings = userSettings[userId] || {};
  
  if (!settings.sniper_hit_count) {
    settings.sniper_hit_count = 0;
  }
  
  if (!settings.sniper_loss_count) {
    settings.sniper_loss_count = 0;
  }
  
  if (isWin) {
    settings.sniper_hit_count++;
    settings.sniper_loss_count = 0;
    
    if (SNIPER_NOTIFICATIONS) {
      const hitNotification = `🎯 ${STYLE.BOLD(`${strategyName} HIT!`)} 🎯\n` +
                            `${STYLE.SEPARATOR}\n` +
                            `${STYLE.ITEM(`Hit Count: ${settings.sniper_hit_count}/${SNIPER_MAX_HITS}`)}\n` +
                            `${STYLE.ITEM(`Loss Count: ${settings.sniper_loss_count}/${SNIPER_MAX_LOSSES}`)}\n` +
                            `${STYLE.LAST_ITEM(`Strategy: ${strategyName}`)}`;
      
      try {
        await bot.telegram.sendMessage(userId, hitNotification, { parse_mode: 'Markdown' });
      } catch (error) {
        logging.error(`Failed to send sniper notification to ${userId}: ${error.message}`);
      }
    }
    
    if (settings.sniper_hit_count >= SNIPER_MAX_HITS) {
      await terminateSniperSession(userId, strategyName, bot, true);
      return true; 
    }
  } else {
    settings.sniper_loss_count++;
    if (SNIPER_NOTIFICATIONS) {
      const lossNotification = `❌ ${STYLE.BOLD(`${strategyName} LOSS!`)} ❌\n` +
                              `${STYLE.SEPARATOR}\n` +
                              `${STYLE.ITEM(`Hit Count: ${settings.sniper_hit_count}/${SNIPER_MAX_HITS}`)}\n` +
                              `${STYLE.ITEM(`Loss Count: ${settings.sniper_loss_count}/${SNIPER_MAX_LOSSES}`)}\n` +
                              `${STYLE.LAST_ITEM(`Strategy: ${strategyName}`)}`;
      
      try {
        await bot.telegram.sendMessage(userId, lossNotification, { parse_mode: 'Markdown' });
      } catch (error) {
        logging.error(`Failed to send sniper loss notification to ${userId}: ${error.message}`);
      }
    }
    
    if (settings.sniper_loss_count >= SNIPER_MAX_LOSSES) {
      await terminateSniperSession(userId, strategyName, bot, false);
      return true; 
    }
  }
  
  return false;
}

async function terminateSniperSession(userId, strategyName, bot, isHitTermination) {
  const settings = userSettings[userId] || {};
  
  settings.running = false;
  delete userWaitingForResult[userId];
  delete userShouldSkipNext[userId];
  
  settings.martin_index = 0;
  settings.dalembert_units = 1;
  settings.custom_index = 0;
  
  let terminationReason;
  if (isHitTermination) {
    terminationReason = `🎯 ${STYLE.BOLD('TARGET ACHIEVED')}`;
  } else {
    terminationReason = `🛑 ${STYLE.BOLD('MAX LOSSES REACHED')}`;
  }
  
  const terminationMessage = `${terminationReason}\n` +
                           `${STYLE.SEPARATOR}\n` +
                           `${STYLE.ITEM(`Strategy: ${strategyName}`)}\n` +
                           `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                           `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count || 0}`)}\n` +
                           `${STYLE.ITEM(`Max Losses: ${SNIPER_MAX_LOSSES}`)}\n` +
                           `${STYLE.ITEM(`Actual Losses: ${settings.sniper_loss_count || 0}`)}\n` +
                           `${STYLE.LAST_ITEM(isHitTermination ? '🎉 Mission Complete!' : '⚠️ Session Terminated - Too many losses')}`;
  
  try {
    await bot.telegram.sendMessage(userId, terminationMessage, { parse_mode: 'Markdown' });
  } catch (error) {
    logging.error(`Failed to send termination message to ${userId}: ${error.message}`);
  }
  
  delete settings.sniper_hit_count;
  delete settings.sniper_loss_count;
}

async function winLoseChecker(bot) {
  const WIN_LOSE_CHECK_INTERVAL = 2;
  logging.info("Win/lose checker started");
  while (true) {
    try {
      for (const [userId, session] of Object.entries(userSessions)) {
        if (!session) continue;
        const settings = userSettings[userId] || {};
        
        if (!userStats[userId]) {
          userStats[userId] = {
            start_balance: 0,
            profit: 0,
            virtual_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0,
            initial_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0
          };
          logging.info(`Initialized userStats for user ${userId} in winLoseChecker`);
        }
        
        const gameType = settings.game_type || "TRX"; 
        const betType = settings.bet_type || "BS"; 
        const stats = safeGetUserStats(userId);
        
        let data;
        
        if (gameType === "WINGO" || gameType === "WINGO_30S" || gameType === "WINGO_3MIN" || gameType === "WINGO_5MIN") {
          const wingoRes = await getWingoGameResults(session, gameType);
          if (!wingoRes || wingoRes.code !== 0) {
            logging.error(`Failed to get ${gameType} results: ${wingoRes?.msg || 'Unknown error'}`);
            continue;
          }
          data = wingoRes.data?.list || [];

          if (data.length < 10) {
            logging.warning(`Only ${data.length} results available for ${gameType}, expected 10`);
          }
          
          if (gameType === "WINGO_30S" || gameType === "WINGO_3MIN" || gameType === "WINGO_5MIN") {
            logging.debug(`${gameType}: Retrieved ${data.length} results`);
            if (data.length > 0) {
              logging.debug(`${gameType}: First result issueNumber: ${data[0].issueNumber}, number: ${data[0].number}`);
            }
          }
        } else {
          let issueRes = await getGameIssueRequest(session, gameType);
          
          if (!issueRes || issueRes.code !== 0) {
            continue;
          }
          
          data = issueRes.data ? [issueRes.data.settled || {}] : [];
        }
        
        if (gameType === "WINGO" || gameType === "WINGO_30S" || gameType === "WINGO_3MIN" || gameType === "WINGO_5MIN") {
          if (!userAllResults[userId]) userAllResults[userId] = [];
          if (!userLastResults[userId]) userLastResults[userId] = [];
          
          for (let i = 0; i < Math.min(data.length, 10); i++) {
            const result = data[i];
            if (result && result.number) {
              const number = parseInt(result.number || "0") % 10;
              const bigSmall = number >= 5 ? "B" : "S";
              const color = numberToColor(number);
              
              if (!userAllResults[userId].includes(bigSmall)) {
                userAllResults[userId].push(bigSmall);
                if (userAllResults[userId].length > 20) {
                  userAllResults[userId] = userAllResults[userId].slice(-20);
                }
              }
            }
          }
        }
        
        if (userPendingBets[userId]) {
          for (const [period, betInfo] of Object.entries(userPendingBets[userId])) {
            const settled = data.find(item => item.issueNumber === period);
            if (settled && settled.number) {
              if (gameType === "WINGO_30S" || gameType === "WINGO_3MIN" || gameType === "WINGO_5MIN") {
                logging.debug(`${gameType}: Found result for period ${period}: ${settled.number}`);
              }
              
              const [betChoice, amount, isVirtual] = betInfo;
              const number = parseInt(settled.number || "0") % 10;
              const bigSmall = number >= 5 ? "B" : "S";
              const color = numberToColor(number);
              
              let isWin;
              if (betType === "COLOR") {
                isWin = betChoice === color;
              } else {
                isWin = (betChoice === "B" && bigSmall === "B") || (betChoice === "S" && bigSmall === "S");
              }
              
              if (!userLastResults[userId]) {
                userLastResults[userId] = [];
              }
              userLastResults[userId].push(number.toString());
              if (userLastResults[userId].length > 10) {
                userLastResults[userId] = userLastResults[userId].slice(-10);
              }
              
              if (!userAllResults[userId]) {
                userAllResults[userId] = [];
              }
              userAllResults[userId].push(bigSmall);
              if (userAllResults[userId].length > 20) {
                userAllResults[userId] = userAllResults[userId].slice(-20);
              }
              
              if (settings.strategy === "CYBER_SNIPER" && settings.cyber_sniper_state) {
                const csState = settings.cyber_sniper_state;
                
                if (settings.sniper_hit_count === undefined) {
                  settings.sniper_hit_count = 0;
                }
                if (settings.sniper_loss_count === undefined) {
                  settings.sniper_loss_count = 0;
                }
                
                if (isWin) {
                  settings.sniper_hit_count++;
                  settings.sniper_loss_count = 0;
                  csState.hit_count = (csState.hit_count || 0) + 1;
                  
                  if (settings.sniper_hit_count >= SNIPER_MAX_HITS) {
                    let currentProfit = 0;
                    if (settings.virtual_mode) {
                      currentProfit = (userStats[userId].virtual_balance || 0) - (userStats[userId].initial_balance || 0);
                    } else {
                      currentProfit = userStats[userId].profit || 0;
                    }

                    let currentBalance = 0;
                    if (settings.virtual_mode) {
                      currentBalance = (userStats[userId].virtual_balance || 0);
                    } else {
                      const session = userSessions[userId];
                      if (session) {
                        currentBalance = await getBalance(session, parseInt(userId)) || 0;
                      }
                    }
                    
                    try {
                      const imagePath = await createSniperImage(
                        'MISSION_COMPLETE',
                        userId,
                        'CYBER SNIPER',
                        settings.sniper_hit_count,
                        settings.sniper_loss_count,
                        SNIPER_MAX_HITS,
                        SNIPER_MAX_LOSSES,
                        currentProfit,
                        currentBalance
                      );
                      
                      const caption = `🎯 ${STYLE.BOLD('CYBER SNIPER MISSION COMPLETE!')}\n` +
                                    `${STYLE.SEPARATOR}\n` +
                                    `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                    `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                    `${STYLE.ITEM(`Losses: ${settings.sniper_loss_count}`)}\n` +
                                    `${STYLE.LAST_ITEM('🎉 Target acquired successfully!')}`;
                      
                      const restartKeyboard = Markup.inlineKeyboard([
                        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
                      ]);
                      
                      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
                        caption: caption,
                        parse_mode: 'Markdown',
                        reply_markup: restartKeyboard.reply_markup
                      });
                      
                      fs.unlinkSync(imagePath);
                    } catch (error) {
                      logging.error(`Failed to send mission complete image to ${userId}: ${error.message}`);
                      const terminationMessage = `🎯 ${STYLE.BOLD('CYBER SNIPER MISSION COMPLETE!')}\n` +
                                               `${STYLE.SEPARATOR}\n` +
                                               `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                               `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                               `${STYLE.ITEM(`Losses: ${settings.sniper_loss_count}`)}\n` +
                                               `${STYLE.LAST_ITEM('🎉 Target acquired successfully!')}`;
                      
                      await bot.telegram.sendMessage(userId, terminationMessage, { parse_mode: 'Markdown' });
                    }
                    
                    settings.running = false;
                    delete userWaitingForResult[userId];
                    delete userShouldSkipNext[userId];
                    
                    csState.active = false;
                    csState.direction = null;
                    csState.sequence = [];
                    csState.step = 0;
                    csState.hit_count = 0;
                    csState.got_same_result = false;
                    
                    logging.info(`CYBER_SNIPER: Target Acquired (${SNIPER_MAX_HITS} Wins). Stopping.`);
                  } else {
                    settings.cyber_hit_once = true;
                    logging.info(`CYBER_SNIPER: Hit ${settings.sniper_hit_count}/${SNIPER_MAX_HITS}`);
                    
                    csState.active = false;
                    csState.direction = null;
                    csState.sequence = [];
                    csState.step = 0;
                  }
                } else {
                  // LOSS
                  settings.sniper_loss_count++;
                  
                  if (settings.sniper_loss_count >= SNIPER_MAX_LOSSES) {
                    let currentBalance = 0;
                    if (settings.virtual_mode) {
                      currentBalance = (userStats[userId].virtual_balance || 0);
                    } else {
                      const session = userSessions[userId];
                      if (session) {
                        currentBalance = await getBalance(session, parseInt(userId)) || 0;
                      }
                    }
                    
                    try {
                      const imagePath = await createSniperImage(
                        'MAX_LOSSES',
                        userId,
                        'CYBER SNIPER',
                        settings.sniper_hit_count,
                        settings.sniper_loss_count,
                        SNIPER_MAX_HITS,
                        SNIPER_MAX_LOSSES,
                        0,
                        currentBalance
                      );
                      
                      const caption = `🛑 ${STYLE.BOLD('CYBER SNIPER MAX LOSSES REACHED')}\n` +
                                    `${STYLE.SEPARATOR}\n` +
                                    `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                    `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                    `${STYLE.ITEM(`Max Losses: ${SNIPER_MAX_LOSSES}`)}\n` +
                                    `${STYLE.LAST_ITEM('⚠️ Session terminated - Too many consecutive losses')}`;
                      
                      const restartKeyboard = Markup.inlineKeyboard([
                        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
                      ]);
                      
                      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
                        caption: caption,
                        parse_mode: 'Markdown',
                        reply_markup: restartKeyboard.reply_markup
                      });
                      
                      fs.unlinkSync(imagePath);
                    } catch (error) {
                      logging.error(`Failed to send max losses image to ${userId}: ${error.message}`);
                      const terminationMessage = `🛑 ${STYLE.BOLD('CYBER SNIPER MAX LOSSES REACHED')}\n` +
                                               `${STYLE.SEPARATOR}\n` +
                                               `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                               `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                               `${STYLE.ITEM(`Max Losses: ${SNIPER_MAX_LOSSES}`)}\n` +
                                               `${STYLE.LAST_ITEM('⚠️ Session terminated - Too many consecutive losses')}`;
                      
                      await bot.telegram.sendMessage(userId, terminationMessage, { parse_mode: 'Markdown' });
                    }
                    
                    settings.running = false;
                    settings.cyber_max_reached = true;
                    delete userWaitingForResult[userId];
                    delete userShouldSkipNext[userId];
                    
                    csState.active = false;
                    csState.direction = null;
                    csState.sequence = [];
                    csState.step = 0;
                    csState.hit_count = 0;
                    csState.got_same_result = false;
                    
                    logging.info(`CYBER_SNIPER: Max losses (${SNIPER_MAX_LOSSES}) reached. Stopping.`);
                  } else {
                    csState.step++;
                    if (csState.step >= 4) {
                      settings.running = false;
                      settings.cyber_max_reached = true;
                      logging.info(`CYBER_SNIPER: Max internal losses (4) reached. Stopping.`);
                      delete userWaitingForResult[userId];
                      delete userShouldSkipNext[userId];
                    } else {
                      const lastNumStr = userLastResults[userId][userLastResults[userId].length - 2];
                      const currentNumStr = userLastResults[userId][userLastResults[userId].length - 1];

                      if (lastNumStr === currentNumStr && csState.step === 1) {
                        csState.got_same_result = true;
                        if (currentNumStr === "0") csState.sequence = ["B", "S", "B", "B"];
                        if (currentNumStr === "9") csState.sequence = ["S", "B", "S", "S"];
                      } else if (!csState.got_same_result) {
                        if (csState.direction === "B") {
                          if (csState.step === 2) csState.sequence.push("B");
                          if (csState.step === 3) csState.sequence.push("B");
                        } else {
                          if (csState.step === 2) csState.sequence.push("S");
                          if (csState.step === 3) csState.sequence.push("S");
                        }
                      }
                    }
                  }
                }
              }

              if (settings.strategy === "COLOR_SNIPER" && settings.color_sniper_state) {
                const csState = settings.color_sniper_state;
                
                if (settings.sniper_hit_count === undefined) {
                  settings.sniper_hit_count = 0;
                }
                if (settings.sniper_loss_count === undefined) {
                  settings.sniper_loss_count = 0;
                }
                
                if (isWin) {
                  settings.sniper_hit_count++;
                  settings.sniper_loss_count = 0;
                  csState.hit_count = (csState.hit_count || 0) + 1;
                  
                  if (settings.sniper_hit_count >= SNIPER_MAX_HITS) {
                    let currentBalance = 0;
                    if (settings.virtual_mode) {
                      currentBalance = (userStats[userId].virtual_balance || 0);
                    } else {
                      const session = userSessions[userId];
                      if (session) {
                        currentBalance = await getBalance(session, parseInt(userId)) || 0;
                      }
                    }
                    let currentProfit = 0;
                    if (settings.virtual_mode) {
                      currentProfit = (userStats[userId].virtual_balance || 0) - (userStats[userId].initial_balance || 0);
                    } else {
                      currentProfit = userStats[userId].profit || 0;
                    }
                    
                    try {
                      const imagePath = await createSniperImage(
                        'MISSION_COMPLETE',
                        userId,
                        'COLOR SNIPER',
                        settings.sniper_hit_count,
                        settings.sniper_loss_count,
                        SNIPER_MAX_HITS,
                        SNIPER_MAX_LOSSES,
                        currentProfit,
                        currentBalance
                      );
                      
                      const caption = `🎯 ${STYLE.BOLD('COLOR SNIPER MISSION COMPLETE!')}\n` +
                                    `${STYLE.SEPARATOR}\n` +
                                    `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                    `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                    `${STYLE.ITEM(`Losses: ${settings.sniper_loss_count}`)}\n` +
                                    `${STYLE.LAST_ITEM('🎉 Target acquired successfully!')}`;
                      
                      const restartKeyboard = Markup.inlineKeyboard([
                        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
                      ]);
                      
                      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
                        caption: caption,
                        parse_mode: 'Markdown',
                        reply_markup: restartKeyboard.reply_markup
                      });
                      
                      fs.unlinkSync(imagePath);
                    } catch (error) {
                      logging.error(`Failed to send mission complete image to ${userId}: ${error.message}`);
                      const terminationMessage = `🎯 ${STYLE.BOLD('COLOR SNIPER MISSION COMPLETE!')}\n` +
                                               `${STYLE.SEPARATOR}\n` +
                                               `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                               `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                               `${STYLE.ITEM(`Losses: ${settings.sniper_loss_count}`)}\n` +
                                               `${STYLE.LAST_ITEM('🎉 Target acquired successfully!')}`;
                      
                      await bot.telegram.sendMessage(userId, terminationMessage, { parse_mode: 'Markdown' });
                    }
                    
                    settings.color_sniper_hit_twice = true;
                    settings.running = false;
                    delete userWaitingForResult[userId];
                    delete userShouldSkipNext[userId];
                    
                    csState.active = false;
                    csState.waiting_for_trigger = true;
                    csState.step = 0;
                    csState.hit_count = 0;
                    
                    logging.info(`COLOR_SNIPER: Target Acquired (${SNIPER_MAX_HITS} Wins). Stopping.`);
                  } else {
                    settings.color_sniper_hit_once = true;
                    logging.info(`COLOR_SNIPER: Hit ${settings.sniper_hit_count}/${SNIPER_MAX_HITS}`);
                    
                    csState.active = false;
                    csState.waiting_for_trigger = true;
                    csState.step = 0;
                  }
                } else {
                  settings.sniper_loss_count++;
                  
                  if (settings.sniper_loss_count >= SNIPER_MAX_LOSSES) {
                    let currentBalance = 0;
                    if (settings.virtual_mode) {
                      currentBalance = (userStats[userId].virtual_balance || 0);
                    } else {
                      const session = userSessions[userId];
                      if (session) {
                        currentBalance = await getBalance(session, parseInt(userId)) || 0;
                      }
                    }
                    
                    try {
                      const imagePath = await createSniperImage(
                        'MAX_LOSSES',
                        userId,
                        'COLOR SNIPER',
                        settings.sniper_hit_count,
                        settings.sniper_loss_count,
                        SNIPER_MAX_HITS,
                        SNIPER_MAX_LOSSES,
                        0,
                        currentBalance
                      );
                      
                      const caption = `🛑 ${STYLE.BOLD('COLOR SNIPER MAX LOSSES REACHED')}\n` +
                                    `${STYLE.SEPARATOR}\n` +
                                    `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                    `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                    `${STYLE.ITEM(`Max Losses: ${SNIPER_MAX_LOSSES}`)}\n` +
                                    `${STYLE.LAST_ITEM('⚠️ Session terminated - Too many consecutive losses')}`;
                      
                      const restartKeyboard = Markup.inlineKeyboard([
                        Markup.button.callback(`${EMOJI.START} RESTART`, `restart_bot:${userId}`)
                      ]);
                      
                      await bot.telegram.sendPhoto(userId, { source: imagePath }, {
                        caption: caption,
                        parse_mode: 'Markdown',
                        reply_markup: restartKeyboard.reply_markup
                      });
                      
                      fs.unlinkSync(imagePath);
                    } catch (error) {
                      logging.error(`Failed to send max losses image to ${userId}: ${error.message}`);
                      const terminationMessage = `🛑 ${STYLE.BOLD('COLOR SNIPER MAX LOSSES REACHED')}\n` +
                                               `${STYLE.SEPARATOR}\n` +
                                               `${STYLE.ITEM(`Target Hits: ${SNIPER_MAX_HITS}`)}\n` +
                                               `${STYLE.ITEM(`Actual Hits: ${settings.sniper_hit_count}`)}\n` +
                                               `${STYLE.ITEM(`Max Losses: ${SNIPER_MAX_LOSSES}`)}\n` +
                                               `${STYLE.LAST_ITEM('⚠️ Session terminated - Too many consecutive losses')}`;
                      
                      await bot.telegram.sendMessage(userId, terminationMessage, { parse_mode: 'Markdown' });
                    }
                    
                    settings.running = false;
                    settings.color_sniper_max_reached = true;
                    delete userWaitingForResult[userId];
                    delete userShouldSkipNext[userId];
                    
                    csState.active = false;
                    csState.waiting_for_trigger = true;
                    csState.step = 0;
                    csState.hit_count = 0;
                    
                    logging.info(`COLOR_SNIPER: Max losses (${SNIPER_MAX_LOSSES}) reached. Stopping.`);
                  } else {
                    csState.step++;
                    if (csState.step >= 4) {
                      settings.running = false;
                      settings.color_sniper_max_reached = true;
                      logging.info(`COLOR_SNIPER: Max internal losses (4) reached. Stopping.`);
                      delete userWaitingForResult[userId];
                      delete userShouldSkipNext[userId];
                    }
                  }
                }
              }

              if (settings.strategy === "QUANTUM_CALC") {
                logging.info(`QUANTUM_CALC: ${isWin ? 'WIN' : 'LOSS'}`);
              }

              if (settings.strategy === "TIME_WARP") {
                logging.info(`TIME_WARP: ${isWin ? 'WIN' : 'LOSS'}`);
                if (!isWin) {
                  settings.time_warp_pos = settings.time_warp_pos === 8 ? 5 : 8;
                  logging.info(`TIME_WARP: Loss. Switched lookback to ${settings.time_warp_pos}`);
                }
              }

              if (settings.strategy === "TREND_FOLLOW" && settings.trend_state) {
                settings.trend_state.last_result = bigSmall;
                logging.info(`TREND_FOLLOW strategy: Updated last_result to ${bigSmall}`);
              }
              
              if (betType === "COLOR" && settings.strategy === "TREND_FOLLOW" && settings.color_trend_state) {
                settings.color_trend_state.last_result = color;
                logging.info(`Color TREND_FOLLOW strategy: Updated last_result to ${color}`);
              }
              
              if (settings.strategy === "ALTERNATE" && settings.alternate_state) {
                settings.alternate_state.last_result = bigSmall;
                
                if (settings.alternate_state.skip_mode) {
                  if (isWin) {
                    settings.alternate_state.skip_mode = false;
                    logging.info(`ALTERNATE strategy: Win in skip mode. Resuming normal betting.`);
                  }
                  logging.info(`ALTERNATE strategy: Updated last_result to ${bigSmall} (still in skip mode)`);
                } else {
                  logging.info(`ALTERNATE strategy: Updated last_result to ${bigSmall} (normal mode)`);
                }
              }
              
              const entryLayer = settings.layer_limit || 1;

// Dynamic entry layer update for layers 2-9
if (entryLayer >= 2 && settings.entry_layer_state) {
  const state = settings.entry_layer_state;
  
  if (state.waiting_for_loses) {
    if (isWin) {
      // Win resets counter
      state.waiting_for_loses = true;
      state.consecutive_loses = 0;
    } else {
      // Loss increases counter
      state.consecutive_loses = (state.consecutive_loses || 0) + 1;
      
      // Check if required losses reached
      if (state.consecutive_loses >= state.required_losses) {
        state.waiting_for_loses = false;
        logging.info(`Entry Layer ${entryLayer}: Got ${state.required_losses} losses, now resuming normal betting for user ${userId}`);
      }
    }
  }
}
              
              if (settings.sl_layer && settings.sl_layer > 0) {
                if (isWin) {
                  settings.consecutive_losses = 0;
                  userShouldSkipNext[userId] = false;
                  
                  if (userSLSkipWaitingForWin[userId]) {
                    delete userSLSkipWaitingForWin[userId];
                    logging.info(`SL Layer: Got win after skip, resetting SL state for user ${userId}`);
                  }
                  
                  updateBettingStrategy(settings, true, amount);
                } else {
                  settings.consecutive_losses = (settings.consecutive_losses || 0) + 1;
                  logging.info(`SL Layer: Consecutive losses increased to ${settings.consecutive_losses}/${settings.sl_layer}`);
                  
                  updateBettingStrategy(settings, false, amount);
                  
                  if (settings.consecutive_losses >= settings.sl_layer) {
                    const bettingStrategy = settings.betting_strategy || "Martingale";
                    if (bettingStrategy === "Martingale" || bettingStrategy === "Anti-Martingale") {
                      settings.original_martin_index = settings.martin_index || 0;
                    } else if (bettingStrategy === "D'Alembert") {
                      settings.original_dalembert_units = settings.dalembert_units ||1;
                    } else if (bettingStrategy === "Custom") {
                      settings.original_custom_index = settings.custom_index || 0;
                    }
                    
                    settings.skip_betting = true;
                    userShouldSkipNext[userId] = true;
                    userSLSkipWaitingForWin[userId] = true;
                    logging.warning(`SL Layer triggered! Skipping next bet after ${settings.consecutive_losses} consecutive losses.`);
                  }
                }
              } else {
                updateBettingStrategy(settings, isWin, amount);
              }
              
              if (isVirtual) {
                if (!userStats[userId].virtual_balance) {
                  userStats[userId].virtual_balance = settings.virtual_balance || 0;
                }
                
                if (isWin) {
                  userStats[userId].virtual_balance += amount * 0.96;
                } else {
                  userStats[userId].virtual_balance -= amount;
                }
              } else {
                if (userStats[userId] && amount > 0) {
                  if (isWin) {
                    const profitChange = amount * 0.96;
                    userStats[userId].profit += profitChange;
                  } else {
                    userStats[userId].profit -= amount;
                  }
                }
              }
              
              const currentBalance = isVirtual 
                ? userStats[userId].virtual_balance 
                : await getBalance(session, parseInt(userId));
              
              const botStopped = await checkProfitAndStopLoss(userId, bot);
              
              if (!userStats[userId]) {
                userStats[userId] = {
                  start_balance: 0,
                  profit: 0,
                  virtual_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0,
                  initial_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0
                };
              }

              let totalProfit;
let resultText;
if (betType === "COLOR") {
  resultText = `${EMOJI.RESULT} Result: ${number} → ${getColorName(color)} (${bigSmall === 'B' ? 'Big' : 'Small'})`;
} else {
  resultText = `${EMOJI.RESULT} Result: ${number} → ${bigSmall === 'B' ? 'Big' : 'Small'}`;
}

if (isWin) {
  totalProfit = isVirtual 
    ? (userStats[userId].virtual_balance - (userStats[userId].initial_balance || 0))
    : (userStats[userId]?.profit || 0);
    
  message = `🥇🎖🏆VICTORY🏆🎖🥇\n` +
            `🎮 ${gameType} : ${period}\n` +
            `📊 Result: ${resultText}\n` +
            `💸 Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks\n` +
            `🏆 Total Profit: ${totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)} Ks`;
} else {
  totalProfit = isVirtual 
    ? (userStats[userId].virtual_balance - (userStats[userId].initial_balance || 0))
    : (userStats[userId]?.profit || 0);
  const consecutiveLosses = settings.consecutive_losses || 0;
  
  let slStatusLine = '';
  if (settings.sl_layer) {
    slStatusLine = `${EMOJI.WARNING} Consecutive Losses: ${consecutiveLosses}/${settings.sl_layer}\n`;
  }
  
  message = `💔🥀LOSE🥀💔\n` +
            `🎮 ${gameType} : ${period}\n` +
            `📊 Result: ${resultText}\n` +
            `${slStatusLine}` +
            `💸 Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks\n` +
            `🏆 Total Profit: ${totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)} Ks`;
}
              
              try {
                await bot.telegram.sendMessage(userId, message, { parse_mode: 'Markdown' });
                
                if (settings.profit_target_reached && settings.profit_target_message) {
                  await bot.telegram.sendMessage(userId, settings.profit_target_message, { 
                    parse_mode: 'Markdown',
                    ...makeMainKeyboard(true)
                  });
                  settings.profit_target_reached = false;
                  settings.profit_target_message = null;
                  userStopInitiated[userId] = true;
                }
                
                if (settings.stop_loss_reached && settings.stop_loss_message) {
                  await bot.telegram.sendMessage(userId, settings.stop_loss_message, { 
                    parse_mode: 'Markdown',
                    ...makeMainKeyboard(true)
                  });
                  settings.stop_loss_reached = false;
                  settings.stop_loss_message = null;
                  userStopInitiated[userId] = true;
                }
              } catch (error) {
                logging.error(`Failed to send result to ${userId}: ${error.message}`);
              }
              
              delete userPendingBets[userId][period];
              if (Object.keys(userPendingBets[userId]).length === 0) {
                delete userPendingBets[userId];
              }
              userWaitingForResult[userId] = false;
            }
          }
        }
        
        if (userSkippedBets[userId]) {
          if (!userStats[userId]) {
            userStats[userId] = {
              start_balance: 0,
              profit: 0,
              virtual_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0,
              initial_balance: settings.virtual_mode ? (settings.virtual_balance || 0) : 0
            };
          }

          for (const [period, betInfo] of Object.entries(userSkippedBets[userId])) {
            const settled = data.find(item => item.issueNumber === period);
            if (settled && settled.number) {
              if (gameType === "WINGO_30S" || gameType === "WINGO_3MIN" || gameType === "WINGO_5MIN") {
                logging.debug(`${gameType}: Found result for skipped period ${period}: ${settled.number}`);
              }
              
              const [betChoice, isVirtual] = betInfo;
              const number = parseInt(settled.number || "0") % 10;
              const bigSmall = number >= 5 ? "B" : "S";
              const color = numberToColor(number);
              
              let isWin;
              if (betType === "COLOR") {
                isWin = betChoice === color;
              } else {
                isWin = (betChoice === "B" && bigSmall === "B") || (betChoice === "S" && bigSmall === "S");
              }
              
              if (!userLastResults[userId]) {
                userLastResults[userId] = [];
              }
              userLastResults[userId].push(number.toString());
              if (userLastResults[userId].length > 10) {
                userLastResults[userId] = userLastResults[userId].slice(-10);
              }
              
              if (!userAllResults[userId]) {
                userAllResults[userId] = [];
              }
              userAllResults[userId].push(bigSmall);
              if (userAllResults[userId].length > 20) {
                userAllResults[userId] = userAllResults[userId].slice(-20);
              }
              
              if (settings.strategy === "TREND_FOLLOW" && settings.trend_state) {
                settings.trend_state.last_result = bigSmall;
                
                if (settings.trend_state.skip_mode) {
                  if (isWin) {
                    settings.trend_state.skip_mode = false;
                    logging.info(`TREND_FOLLOW strategy: Win in skip mode. Resuming normal betting.`);
                  }
                  logging.info(`TREND_FOLLOW strategy: Updated last_result to ${bigSmall}`);
                }
              }
              
              if (betType === "COLOR" && settings.strategy === "TREND_FOLLOW" && settings.color_trend_state) {
                settings.color_trend_state.last_result = color;
                logging.info(`Color TREND_FOLLOW strategy: Updated last_result to ${color}`);
              }
              
              if (settings.strategy === "ALTERNATE" && settings.alternate_state) {
                settings.alternate_state.last_result = bigSmall;
                
                if (settings.alternate_state.skip_mode) {
                  if (isWin) {
                    settings.alternate_state.skip_mode = false;
                    logging.info(`ALTERNATE strategy: Win in skip mode. Resuming normal betting.`);
                  }
                  logging.info(`ALTERNATE strategy: Updated last_result to ${bigSmall} (still in skip mode)`);
                } else {
                  logging.info(`ALTERNATE strategy: Updated last_result to ${bigSmall} (normal mode)`);
                }
              }
              
              const entryLayer = settings.layer_limit || 1;
              
              if (entryLayer === 2) {
                 if (!settings.entry_layer_state) {
                    settings.entry_layer_state = { waiting_for_lose: true };
                 }
                 
                 if (settings.entry_layer_state.waiting_for_lose) {
                    if (isWin) {
                       settings.entry_layer_state.waiting_for_lose = true;
                    } else {
                       settings.entry_layer_state.waiting_for_lose = false;
                    }
                 }
              } else if (entryLayer === 3) {
                 if (!settings.entry_layer_state) {
                    settings.entry_layer_state = { waiting_for_loses: true, consecutive_loses: 0 };
                 }
                 
                 if (settings.entry_layer_state.waiting_for_loses) {
                    if (isWin) {
                       settings.entry_layer_state.waiting_for_loses = true;
                       settings.entry_layer_state.consecutive_loses = 0;
                    } else {
                       settings.entry_layer_state.consecutive_loses++;
                       if (settings.entry_layer_state.consecutive_loses >= 2) {
                          settings.entry_layer_state.waiting_for_loses = false;
                       }
                    }
                 }
              }
              
              if (settings.sl_layer && settings.sl_layer > 0 && userSLSkipWaitingForWin[userId] && isWin) {
                userShouldSkipNext[userId] = false;
                settings.skip_betting = false;
                settings.consecutive_losses = 0;
                delete userSLSkipWaitingForWin[userId];
                
                const bettingStrategy = settings.betting_strategy || "Martingale";
                if (bettingStrategy === "Martingale" || bettingStrategy === "Anti-Martingale") {
                  settings.martin_index = settings.original_martin_index || 0;
                } else if (bettingStrategy === "D'Alembert") {
                  settings.dalembert_units = settings.original_dalembert_units ||1;
                } else if (bettingStrategy === "Custom") {
                  settings.custom_index = settings.original_custom_index || 0;
                }
                
                logging.info(`SL Layer: Skip win achieved! Resetting SL state and continuing with normal betting for user ${userId}`);
              }
              
              const currentBalance = isVirtual 
                ? userStats[userId].virtual_balance 
                : await getBalance(session, parseInt(userId));
              const totalProfit = isVirtual 
                ? (userStats[userId].virtual_balance - (userStats[userId].initial_balance || 0))
                : (userStats[userId]?.profit || 0);
              
              let resultText;
              if (betType === "COLOR") {
                resultText = `${EMOJI.RESULT} Result: ${number} → ${getColorName(color)} (${bigSmall === 'B' ? 'Big' : 'Small'})`;
              } else {
                resultText = `${EMOJI.RESULT} Result: ${number} → ${bigSmall === 'B' ? 'Big' : 'Small'}`;
              }
              
              const gameId = `${EMOJI.GAME} ${escapeMarkdown(gameType)} : ${period}`;
              
              if (entryLayer === 1) {
                let bsWaitStatus = "";
                if (settings.strategy === "TREND_FOLLOW" && settings.trend_state && settings.trend_state.skip_mode) {
                  bsWaitStatus = isWin ? `\n${EMOJI.SUCCESS} BS/SB Wait: Win detected, resuming normal betting` : `\n${EMOJI.WAIT} BS/SB Wait: Continue skipping until win`;
                }
                
                let bbWaitStatus = "";
                if (settings.strategy === "ALTERNATE" && settings.alternate_state && settings.alternate_state.skip_mode) {
                  bbWaitStatus = isWin ? `\n${EMOJI.SUCCESS} BB/SS Wait: Win detected, resuming normal betting` : `\n${EMOJI.WAIT} BB/SS Wait: Continue skipping until win`;
                }
                
                const resultMessage = isWin ? 
                  `${EMOJI.LOSS} ${STYLE.BOLD('RESULT')}\n` +
                  `${STYLE.SEPARATOR}\n`+
                  `${gameId}\n` +
                  `${resultText}\n` +
                  `${EMOJI.BALANCE} Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks\n` +
                  `${EMOJI.PROFIT} Total Profit: ${totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)} Ks${bsWaitStatus}${bbWaitStatus}` :
                  `${EMOJI.LOSS} ${STYLE.BOLD('RESULT')}\n` +
                  `${STYLE.SEPARATOR}\n`+
                  `${gameId}\n` +
                  `${resultText}\n` +
                  `${EMOJI.BALANCE} Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks\n` +
                  `${EMOJI.LOSS_ICON} Total Profit: ${totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)} Ks${bsWaitStatus}${bbWaitStatus}`;
                
                try {
                  await bot.telegram.sendMessage(userId, resultMessage, { parse_mode: 'Markdown' });
                } catch (error) {
                  logging.error(`Failed to send virtual result to ${userId}: ${error.message}`);
                }
              } else {

                 const resultMessage = isWin ? 
                  `${EMOJI.LOSS} ${STYLE.BOLD('RESULT')}\n` +
                  `${STYLE.SEPARATOR}\n`+
                  `${gameId}\n` +
                  `${resultText}\n` +
                  `${EMOJI.BALANCE} Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks` :
                  `${EMOJI.LOSS} ${STYLE.BOLD('RESULT')}\n` +
                  `${STYLE.SEPARATOR}\n`+
                  `${gameId}\n` +
                  `${resultText}\n` +
                  `${EMOJI.BALANCE} Balance: ${currentBalance?.toFixed(2) || '0.00'} Ks`;
                  
                  try {
                    await bot.telegram.sendMessage(userId, resultMessage, { parse_mode: 'Markdown' });
                  } catch (error) {
                    logging.error(`Failed to send virtual result to ${userId}: ${error.message}`);
                  }
              }
              
              delete userSkippedBets[userId][period];
              if (Object.keys(userSkippedBets[userId]).length === 0) {
                delete userSkippedBets[userId];
              }
              
              if (userSkipResultWait[userId] === period) {
                delete userSkipResultWait[userId];
              }
            }
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, WIN_LOSE_CHECK_INTERVAL * 1000));
    } catch (error) {
      logging.error(`Win/lose checker error: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, 10000));
    }
  }
}

function getBetIndexEmoji(settings) {
  const bettingStrategy = settings.betting_strategy || "Martingale";
  let betIndex = 0;
  
  if (bettingStrategy === "Martingale" || bettingStrategy === "Anti-Martingale") {
    betIndex = settings.martin_index || 0;
  } else if (bettingStrategy === "Custom") {
    betIndex = settings.custom_index || 0;
  } else if (bettingStrategy === "D'Alembert") {
    betIndex = (settings.dalembert_units ||1) - 1;
  }
  
  return betIndex === 0 ? "🔺" : "🔻";
}

async function createResultImage(type, amount, balance, isVirtual, currentProfit, userId) {
  const canvas = createCanvas(800, 500);
  const ctx = canvas.getContext('2d');
  
  if (type === 'PROFIT') {
    const gradient = ctx.createLinearGradient(0, 0, 800, 500);
    gradient.addColorStop(0, '#4CAF50');
    gradient.addColorStop(0.5, '#2E7D32');
    gradient.addColorStop(1, '#1B5E20');
    ctx.fillStyle = gradient;
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 800, 500);
    gradient.addColorStop(0, '#F44336');
    gradient.addColorStop(0.5, '#D32F2F');
    gradient.addColorStop(1, '#B71C1C');
    ctx.fillStyle = gradient;
  }
  
  ctx.fillRect(0, 0, 800, 500);
  
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 5]);
  ctx.strokeRect(10, 10, 780, 480);
  ctx.setLineDash([]);
  
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * 800;
    const y = Math.random() * 500;
    const radius = Math.random() * 20 + 5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  
  ctx.font = 'bold 48px "Arial Black", sans-serif';
  const title = type === 'PROFIT' ? 'TARGET ACHIEVED' : 'STOP LOSS HIT';
  ctx.fillText(title, 400, 80);
  
  ctx.font = 'bold 36px Arial';
  
  if (type === 'PROFIT') {
    ctx.fillText(`Target: ${amount} Ks`, 400, 160);
    ctx.fillText(`Profit: +${currentProfit.toFixed(2)} Ks`, 400, 220);
  } else {
    ctx.fillText(`Limit: ${amount} Ks`, 400, 160);
    ctx.fillText(`Loss: ${Math.abs(currentProfit).toFixed(2)} Ks`, 400, 220);
  }
  
  ctx.font = '28px Arial';
  const balanceText = isVirtual 
    ? `Virtual Balance: ${balance.toFixed(2)} Ks` 
    : `Real Balance: ${balance.toFixed(2)} Ks`;
  ctx.fillText(balanceText, 400, 300);
  
  ctx.beginPath();
  ctx.moveTo(200, 340);
  ctx.lineTo(600, 340);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  
  ctx.font = 'bold 24px Arial';
  
  ctx.font = '20px Arial';
  ctx.fillText(`User ID: ${userId}`, 400, 420);
  
  const now = new Date();
  ctx.font = '16px Arial';
  ctx.fillText(now.toLocaleString(), 400, 460);
  
  const imagePath = path.join(__dirname, `result_${userId}_${Date.now()}.png`);
  const out = fs.createWriteStream(imagePath);
  const stream = canvas.createPNGStream();
  stream.pipe(out);
  
  return new Promise((resolve) => {
    out.on('finish', () => resolve(imagePath));
  });
}

// Constants
const MAX_CONSECUTIVE_ERRORS = 10;
const DEFAULT_BS_ORDER = "BSBBSBSSSB";

async function bettingWorker(userId, ctx, bot) {
  const settings = userSettings[userId] || {};
  let session = userSessions[userId];
  ensureUserStatsInitialized(userId);

  // ============================================
  // 🔥 PLATFORM KEY ကို ဒီမှာ ထည့်ပါ (ပထမဆုံး)
  // ============================================
  const platformKey = userSettings[userId]?.platform || "CKLOTTERY";
  
  const gameType = settings.game_type || "TRX";

  if (!settings || !session) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Please login first`, makeMainKeyboard(false));
    settings.running = false;
    return;
  }
  
  if (!userStats[userId]) {
    if (settings.virtual_mode) {
      userStats[userId] = { 
        virtual_balance: settings.virtual_balance || 0,
        initial_balance: settings.virtual_balance || 0  
      };
    } else {
      userStats[userId] = { start_balance: 0.0, profit: 0.0 };
    }
  }
  
  settings.running = true;
  settings.last_issue = null;
  settings.consecutive_errors = 0;
  settings.consecutive_losses = 0;
  settings.current_layer = 0;
  settings.skip_betting = false;
  
  // ===== Strategy အတွက် Initialization =====
  if (settings.strategy === "CYBER_SNIPER") {
    settings.cyber_sniper_state = {
      active: false,
      direction: null,
      sequence: [],
      step: 0,
      hit_count: 0,
      got_same_result: false
    };
    userLastResults[userId] = [];
    logging.info(`CYBER_SNIPER initialized`);
  }

  if (settings.strategy === "COLOR_SNIPER") {
    settings.color_sniper_state = {
      active: false,
      step: 0,
      hit_count: 0,
      waiting_for_trigger: true
    };
    userLastResults[userId] = []; 
    logging.info(`COLOR_SNIPER initialized`);
  }

  if (settings.strategy === "TIME_WARP") {
    if (!settings.time_warp_pos) settings.time_warp_pos = 8;
    logging.info(`TIME_WARP initialized at pos ${settings.time_warp_pos}`);
  }
  
  if (["CYBER_SNIPER", "COLOR_SNIPER"].includes(settings.strategy)) {
    settings.sniper_hit_count = 0;
    settings.sniper_loss_count = 0;  
    logging.info(`Reset sniper counters for ${settings.strategy} - Hits: 0/${SNIPER_MAX_HITS}, Losses: 0/${SNIPER_MAX_LOSSES}`);
  }
  
  if (settings.strategy === "BS_ORDER") {
    settings.pattern_index = 0; 
    logging.info(`BS_ORDER: Reset pattern index to 0 for user ${userId}`);
  }
  
  if (settings.original_martin_index === undefined) {
    settings.original_martin_index = 0;
  }
  if (settings.original_dalembert_units === undefined) {
    settings.original_dalembert_units = 1;
  }
  if (settings.original_custom_index === undefined) {
    settings.original_custom_index = 0;
  }
  
  userShouldSkipNext[userId] = false;
  delete userSLSkipWaitingForWin[userId];
  
  const entryLayer = settings.layer_limit || 1;
const betType = settings.bet_type || "BS"; 

// Dynamic entry layer initialization for layers 2-9
if (entryLayer >= 2 && !settings.entry_layer_state) {
  settings.entry_layer_state = {
    waiting_for_loses: true,
    required_losses: entryLayer - 1,
    consecutive_loses: 0
  };
}
  
  if (settings.strategy === "TREND_FOLLOW") {
    settings.trend_state = {
      last_result: null,
      skip_mode: false
    };
    logging.info(`TREND_FOLLOW strategy initialized for user ${userId}`);
  }
  
  if (betType === "COLOR" && settings.strategy === "TREND_FOLLOW") {
    settings.color_trend_state = {
      last_result: null
    };
    logging.info(`Color TREND_FOLLOW strategy initialized for user ${userId}`);
  }
  
  if (settings.strategy === "ALTERNATE") {
    settings.alternate_state = {
      last_result: null,
      skip_mode: false
    };
    logging.info(`ALTERNATE strategy initialized for user ${userId}`);
  }
  
  if (settings.strategy === "BS_ORDER") {
    if (!settings.pattern || settings.pattern.length === 0) {
      settings.pattern = DEFAULT_BS_ORDER;
      settings.pattern_index = 0;
      await sendMessageWithRetry(ctx, 
        `${EMOJI.INFO} No BS pattern found, using default: ${DEFAULT_BS_ORDER}`, 
        makeMainKeyboard(true)
      );
    } else {
      const pattern = settings.pattern;
      if (!pattern.split('').every(c => c === 'B' || c === 'S')) {
        await sendMessageWithRetry(ctx, 
          `${EMOJI.ERROR} Invalid BS pattern! Using default pattern instead.`, 
          makeMainKeyboard(true)
        );
        settings.pattern = DEFAULT_BS_ORDER;
        settings.pattern_index = 0;
      }
    }
    
    settings.pattern_index = 0;
    
    const pattern = settings.pattern;
    const firstBet = pattern && pattern.length > 0 ? pattern[0] : 'B';
    
    await sendMessageWithRetry(ctx, 
      `${EMOJI.PATTERN} ${STYLE.BOLD('BS ORDER Strategy Active')}\n` +
      `${STYLE.ITEM(`Pattern: ${pattern}`)}\n` +
      `${STYLE.ITEM(`Length: ${pattern.length}`)}\n` +
      `${STYLE.LAST_ITEM(`First bet will be: ${firstBet === 'B' ? 'BIG' : 'SMALL'}`)}`
    );
    
    logging.info(`BS_ORDER strategy initialized for user ${userId}, Pattern: ${settings.pattern}, Index: 0`);
  }
  
  if (!userLastResults[userId]) {
    userLastResults[userId] = [];
  }
  
  let currentBalance = null;
  if (settings.virtual_mode) {
    currentBalance = userStats[userId].virtual_balance || settings.virtual_balance || 0;
  } else {
    let balanceRetrieved = false;
    for (let attempt = 0; attempt < MAX_BALANCE_RETRIES; attempt++) {
      try {
        const balanceResult = await getBalanceWithRetry(session, parseInt(userId));
        if (balanceResult !== null) {
          currentBalance = balanceResult;
          userStats[userId].start_balance = currentBalance;
          balanceRetrieved = true;
          break;
        }
      } catch (error) {
        logging.error(`Balance check attempt ${attempt + 1} failed: ${error.message}`);
      }
      
      if (attempt < MAX_BALANCE_RETRIES - 1) {
        await new Promise(resolve => setTimeout(resolve, BALANCE_RETRY_DELAY * 1000));
      }
    }
    
    if (!balanceRetrieved) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Failed to check balance. Please try again.`, makeMainKeyboard(true));
      settings.running = false;
      return;
    }
  }
  
  const safeEscape = (text) => {
    if (text === null || text === undefined) return '';
    return String(text).replace(/[*_`\\[\]()~>#+\-=|{}.!]/g, '\\$&');
  };
  
  let strategyText = settings.strategy === "TREND_FOLLOW" ? "Trend Follow" :
                     settings.strategy === "ALTERNATE" ? "Alternate" :
                     settings.strategy === "BS_ORDER" ? "Bs Order" : 
                     settings.strategy === "CYBER_SNIPER" ? "Cyber Sniper" :
                     settings.strategy === "QUANTUM_CALC" ? "Quantum Calc" :
                     settings.strategy === "TIME_WARP" ? "Time Warp" :
                     settings.strategy === "COLOR_SNIPER" ? "Color Sniper" :
                     settings.strategy === "US_AI" ? "🇺🇸 US AI" :
                     settings.strategy === "UK_AI" ? "🇬🇧 UK AI" :
                     settings.strategy === "JAPAN_AI" ? "🇯🇵 JAPAN AI" :
                     settings.strategy === "GERMANY_AI" ? "🇩🇪 GERMANY AI" :
                     settings.strategy === "RUSSIA_AI" ? "🇷🇺 RUSSIA AI" :
                     settings.strategy === "ISRAEL_AI" ? "🇮🇱 ISRAEL AI" :
                     settings.strategy === "CHINA_AI" ? "🇨🇳 CHINA AI" :
                     settings.strategy === "ADAPTIVE_AI" ? "🤖 ADAPTIVE AI" :
                     settings.strategy === "AI_PRO_PLUS" ? "🧠 AI PRO+" :
                     settings.strategy === "RULEJACK" ? "📟 RULEJACK" :
                     safeEscape(settings.strategy);

  if (settings.strategy === "TREND_FOLLOW") {
    const bsWaitCount = settings.bs_sb_wait_count || 0;
    if (bsWaitCount > 0) {
      strategyText += ` (BS/SB Wait: ${bsWaitCount})`;
    }
  }
  
  if (settings.strategy === "ALTERNATE") {
    const bbWaitCount = settings.bb_ss_wait_count || 0;
    if (bbWaitCount > 0) {
      strategyText += ` (BB/SS Wait: ${bbWaitCount})`;
    }
  }

  const bettingStrategyText = settings.betting_strategy === "Martingale" ? "Martingale" :
                            settings.betting_strategy === "Anti-Martingale" ? "Anti-Martingale" :
                            settings.betting_strategy === "D'Alembert" ? "D'Alembert" :
                            settings.betting_strategy === "Custom" ? "Custom" : safeEscape(settings.betting_strategy);

  const profitTargetText = settings.target_profit ? `${settings.target_profit} Ks` : "Not Set";
  const stopLossText = settings.stop_loss ? `${settings.stop_loss} Ks` : "Not Set";

  const startMessage = 
  `⚡ BOT ACTIVATED (${settings.virtual_mode ? 'VIRTUAL MODE' : 'REAL MODE'})\n\n` +
  `💳 Balance: ${currentBalance.toFixed(2)} Ks\n` +
  `━━━━━━━━━━━━━━━━━━━━━━\n` +
  `🎲 Game: ${safeEscape(gameType)}\n` +
  `🎯 Type: ${betType === "COLOR" ? "Color" : "Big/Small"}\n` +
  `━━━━━━━━━━━━━━━━━━━━━━\n` +
  `📚 Strategy: ${strategyText}\n` +
  `🕹 Betting: ${bettingStrategyText}\n` +
  `━━━━━━━━━━━━━━━━━━━━━━\n` +
  `🤿 Bet_Wrager: ${settings.bet_sizes ? settings.bet_sizes.join(' - ') : 'Not Set'} Ks\n` +
  `🔺 Profit Target: ${profitTargetText}\n` +
  `🔻 Stop Loss: ${stopLossText}\n` +
  `━━━━━━━━━━━━━━━━━━━━━━`;

  await sendMessageWithRetry(ctx, startMessage);
  
  try {
    while (settings.running) {
      if (userWaitingForResult[userId]) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      
      if (userSkipResultWait[userId]) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      
      if (settings.virtual_mode) {
        currentBalance = userStats[userId].virtual_balance || settings.virtual_balance || 0;
      } else {
        try {
          const balanceResult = await getBalanceWithRetry(session, parseInt(userId));
          if (balanceResult !== null) {
            currentBalance = balanceResult;
          }
        } catch (error) {
          logging.error(`Balance check failed: ${error.message}`);
        }
      }
      
      if (currentBalance === null) {
        logging.error(`Current balance is null for user ${userId}`);
        await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Failed to recover balance. Stopping...`, makeMainKeyboard(true));
        settings.running = false;
        break;
      }
      
      const betSizes = settings.bet_sizes || [];
      if (!betSizes.length) {
        await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Bet sizes not set. Please configure first.`);
        settings.running = false;
        break;
      }
      
      const minBetSize = Math.min(...betSizes);
      if (currentBalance < minBetSize) {
        const message = `${EMOJI.WARNING} ${STYLE.BOLD('Low Balance!')}\n` +
                        `${STYLE.SEPARATOR}\n` +
                        `${STYLE.ITEM(`Current: ${currentBalance.toFixed(2)} Ks`)}\n` +
                        `${STYLE.LAST_ITEM(`Minimum: ${minBetSize} Ks`)}`;
        await sendMessageWithRetry(ctx, message, makeMainKeyboard(true));
        settings.running = false;
        break;
      }
      
      const balanceWarningThreshold = minBetSize * 3;
      const now = Date.now();
      const lastWarning = userBalanceWarnings[userId] || 0;
      
      if (currentBalance < balanceWarningThreshold && currentBalance >= minBetSize && (now - lastWarning > 60000)) {
        const warningMessage = `${EMOJI.WARNING} ${STYLE.BOLD('Balance Warning!')}\n` +
                              `${STYLE.SEPARATOR}\n` +
                              `${STYLE.ITEM(`Current: ${currentBalance.toFixed(2)} Ks`)}\n` +
                              `${STYLE.LAST_ITEM(`Minimum: ${minBetSize} Ks`)}`;
        await sendMessageWithRetry(ctx, warningMessage);
        userBalanceWarnings[userId] = now;
      }
      
      let issueRes;
      try {
        issueRes = await getGameIssueRequest(session, gameType);
        if (!issueRes || issueRes.code !== 0) {
          settings.consecutive_errors++;
          if (settings.consecutive_errors >= MAX_CONSECUTIVE_ERRORS) {
            await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Too many errors. Stopping.`);
            settings.running = false;
            break;
          }
          await new Promise(resolve => setTimeout(resolve, 2000));
          continue;
        }
      } catch (error) {
        logging.error(`Error getting issue: ${error.message}`);
        settings.consecutive_errors++;
        if (settings.consecutive_errors >= MAX_CONSECUTIVE_ERRORS) {
          await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Too many errors. Stopping.`);
          settings.running = false;
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }
      
      settings.consecutive_errors = 0;
      
      let currentIssue;
      const data = issueRes.data || {};
      
      if (gameType === "TRX") {
        currentIssue = data.predraw?.issueNumber;
      } else {
        currentIssue = data.issueNumber; 
      }
      
      if (!currentIssue || currentIssue === settings.last_issue) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      
      // ============================================
      // 🎯 GET PREDICTION (PLATFORM KEY ကိုသုံးတဲ့နေရာ)
      // ============================================
      const strategy = settings.strategy;
      let ch;
      let shouldSkip = false;
      let skipReason = "";

      // ===== EXISTING STRATEGIES =====
      if (strategy === "CYBER_SNIPER") {
        const prediction = getCyberSniperPrediction(userId);
        ch = prediction.choice;
        shouldSkip = prediction.shouldSkip;
        if (shouldSkip) skipReason = "(Waiting for 0 or 9)";
      } 
      else if (strategy === "COLOR_SNIPER") {
        const prediction = getColorSniperPrediction(userId);
        ch = prediction.choice;
        shouldSkip = prediction.shouldSkip;
        if (shouldSkip) skipReason = "(Waiting for 1 or 7)";
      }
      else if (strategy === "QUANTUM_CALC") {
        ch = getQuantumCalcPrediction(userId);
        shouldSkip = false;
      } 
      else if (strategy === "TIME_WARP") {
        ch = getTimeWarpPrediction(userId);
        shouldSkip = false;
      }
      else if (strategy === "TREND_FOLLOW") {
        // ... TREND_FOLLOW logic ...
        if (betType === "COLOR") {
          if (!settings.color_trend_state) {
            settings.color_trend_state = { last_result: null };
          }
          if (settings.color_trend_state.last_result === null) {
            const colors = ['G', 'V', 'R'];
            ch = colors[Math.floor(Math.random() * colors.length)];
          } else {
            ch = settings.color_trend_state.last_result;
          }
        } else {
          if (!settings.trend_state) {
            settings.trend_state = { last_result: null, skip_mode: false };
          }
          const bsWaitCount = settings.bs_sb_wait_count || 0;
          if (bsWaitCount > 0) {
            const requiredResults = 2 * bsWaitCount;
            const results = userAllResults[userId] || [];
            if (results.length >= requiredResults) {
              const lastResults = results.slice(-requiredResults);
              const patternBS = 'BS'.repeat(bsWaitCount);
              const patternSB = 'SB'.repeat(bsWaitCount);
              const actualPattern = lastResults.join('');
              if (actualPattern === patternBS || actualPattern === patternSB) {
                shouldSkip = true;
                settings.trend_state.skip_mode = true;
              } else {
                shouldSkip = false;
                settings.trend_state.skip_mode = false;
              }
            }
          }
          if (settings.trend_state.skip_mode) {
            shouldSkip = true;
            skipReason = "(BS/SB Wait)";
            ch = settings.trend_state.last_result || 'B';
          } else {
            ch = settings.trend_state.last_result === null ? 'B' : settings.trend_state.last_result;
          }
        }
      }
      else if (strategy === "ALTERNATE") {
        // ... ALTERNATE logic ...
        if (!settings.alternate_state) {
          settings.alternate_state = { last_result: null, skip_mode: false };
        }
        const bbWaitCount = settings.bb_ss_wait_count || 0;
        if (bbWaitCount > 0) {
          const requiredResults = 2 * bbWaitCount;
          const results = userAllResults[userId] || [];
          if (results.length >= requiredResults) {
            const lastResults = results.slice(-requiredResults);
            const patternBB = 'BB'.repeat(bbWaitCount);
            const patternSS = 'SS'.repeat(bbWaitCount);
            const actualPattern = lastResults.join('');
            if (actualPattern === patternBB || actualPattern === patternSS) {
              shouldSkip = true;
              settings.alternate_state.skip_mode = true;
            } else {
              shouldSkip = false;
              settings.alternate_state.skip_mode = false;
            }
          }
        }
        if (settings.alternate_state.skip_mode) {
          shouldSkip = true;
          skipReason = "(BB/SS Wait)";
          ch = settings.alternate_state.last_result === null ? 'B' : (settings.alternate_state.last_result === 'B' ? 'S' : 'B');
        } else {
          ch = settings.alternate_state.last_result === null ? 'B' : (settings.alternate_state.last_result === 'B' ? 'S' : 'B');
        }
      }
      else if (strategy === "BS_ORDER") {
        // ... BS_ORDER logic ...
        if (!settings.pattern) {
          settings.pattern = DEFAULT_BS_ORDER;
          settings.pattern_index = 0;
        }
        const pattern = settings.pattern;
        let patternIndex = settings.pattern_index || 0;
        if (patternIndex >= pattern.length) {
          patternIndex = 0;
          settings.pattern_index = 0;
        }
        ch = pattern[patternIndex];
        const nextIndex = (patternIndex + 1) % pattern.length;
        settings.pattern_index = nextIndex;
      }
      
      // ===== 🔥 NEW AI STRATEGIES (PLATFORM KEY ကိုသုံးတယ်) =====
      else if (strategy === "US_AI") {
        const prediction = await getUSAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇺🇸 US AI Prediction: ${ch}`);
      }
      else if (strategy === "UK_AI") {
        const prediction = await getUKAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇬🇧 UK AI Prediction: ${ch}`);
      }
      else if (strategy === "JAPAN_AI") {
        const prediction = await getJapanAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇯🇵 JAPAN AI Prediction: ${ch}`);
      }
      else if (strategy === "GERMANY_AI") {
        const prediction = await getGermanyAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇩🇪 GERMANY AI Prediction: ${ch}`);
      }
      else if (strategy === "RUSSIA_AI") {
        const prediction = await getRussiaAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇷🇺 RUSSIA AI Prediction: ${ch}`);
      }
      else if (strategy === "ISRAEL_AI") {
        const prediction = await getIsraelAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇮🇱 ISRAEL AI Prediction: ${ch}`);
      }
      else if (strategy === "CHINA_AI") {
        const prediction = await getChinaAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🇨🇳 CHINA AI Prediction: ${ch}`);
      }
      else if (strategy === "ADAPTIVE_AI") {
        const prediction = await getAdaptiveAIPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🤖 ADAPTIVE AI Prediction: ${ch}`);
      }
      else if (strategy === "AI_PRO_PLUS") {
        const prediction = await getAIProPlusPrediction(userId, platformKey, gameType);
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`🧠 AI PRO+ Prediction: ${ch}`);
      }
      else if (strategy === "RULEJACK") {
        const prediction = await getRuleJackPrediction(userId, platformKey, gameType);
        if (prediction.skip || !prediction.result) {
          logging.info(`📟 RULEJACK: ⏭️ ${gameType} - No match, skipping this game`);
          settings.last_issue = currentIssue;
          let waitTime = getGameWaitTime(gameType);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        ch = prediction.result;
        shouldSkip = false;
        logging.info(`📟 RULEJACK Prediction: ${ch}`);
      }
      else {
        // Default random
        ch = Math.random() < 0.5 ? 'B' : 'S';
        shouldSkip = false;
        logging.info(`Default random bet: ${ch}`);
      }
      
      const selectType = getSelectMap(gameType, betType)[ch];

      if (selectType === undefined) {
        logging.error(`Invalid selectType: ${ch}`);
        settings.consecutive_errors++;
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }
      
      logging.info(`Bet Choice: ${ch}, SelectType: ${selectType}`);
      
      // ===== ENTRY LAYER & SKIP LOGIC =====
const entryLayer = settings.layer_limit || 1;

if (entryLayer >= 2) {
  const state = settings.entry_layer_state;
  if (state && state.waiting_for_loses) {
    const remaining = state.required_losses - (state.consecutive_loses || 0);
    shouldSkip = true;
    skipReason = `(Entry Layer ${entryLayer} - Wait for ${remaining} more loss${remaining !== 1 ? 'es' : ''})`;
  } else if (!shouldSkip) {
    shouldSkip = userShouldSkipNext[userId] || false;
    if (shouldSkip) skipReason = "(SL Layer Skip)";
  }
  
  if (state && !state.waiting_for_loses && !userShouldSkipNext[userId]) {
    state.waiting_for_loses = true;
    state.consecutive_loses = 0;
    logging.info(`Entry Layer ${entryLayer}: Cycle complete, resetting for next sequence`);
  }
} else {
  if (!shouldSkip) {
    shouldSkip = userShouldSkipNext[userId] || false;
    if (shouldSkip) skipReason = "(SL Layer Skip)";
  }
}

const betEmoji = getBetIndexEmoji(settings);
      const gameId = `${EMOJI.GAME} ${gameType} : ${currentIssue}`;
      
      if (shouldSkip) {
        let betChoiceText;
        if (betType === "COLOR") {
          betChoiceText = getColorName(ch);
        } else {
          betChoiceText = ch === 'B' ? `BIG` : `SMALL`;
        }
        
        let betMsg = `${EMOJI.SKIP} SKIPPING\n\n${safeEscape(gameId)}\n${EMOJI.STRATEGY} Strategy: ${(strategyText)}`;
        
        if (!userSkippedBets[userId]) {
          userSkippedBets[userId] = {};
        }
        userSkippedBets[userId][currentIssue] = [ch, settings.virtual_mode];
        
        userSkipResultWait[userId] = currentIssue;
        
        await sendMessageWithRetry(ctx, betMsg);
        
        let resultAvailable = false;
        let waitAttempts = 0;
        const maxWaitAttempts = 60;
        
        while (!resultAvailable && waitAttempts < maxWaitAttempts && settings.running) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          if (!userSkippedBets[userId] || !userSkippedBets[userId][currentIssue]) {
            resultAvailable = true;
          }
          waitAttempts++;
        }
        
        if (!resultAvailable) {
          if (userSkipResultWait[userId] === currentIssue) {
            delete userSkipResultWait[userId];
          }
        }
      } else {
        let desiredAmount;
        try {
          desiredAmount = calculateBetAmount(settings, currentBalance);
        } catch (error) {
          await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Error: ${error.message}`, makeMainKeyboard(true));
          settings.running = false;
          break;
        }
        
        const { unitAmount, betCount, actualAmount } = computeBetDetails(desiredAmount);
        
        if (actualAmount === 0) {
          await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid bet amount.`, makeMainKeyboard(true));
          settings.running = false;
          break;
        }
        
        if (currentBalance < actualAmount) {
          await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Insufficient balance.`, makeMainKeyboard(true));
          settings.running = false;
          break;
        }
        
        let betChoiceText;
        if (betType === "COLOR") {
          betChoiceText = getColorName(ch);
        } else {
          betChoiceText = ch === 'B' ? `BIG` : `SMALL`;
        }
        
        let platformName = userSettings[userId]?.platform || "CKLOTTERY";
        let platformColor = PLATFORMS[platformName]?.color || "🔵";

        let betMsg = `🎲 BET PLACED 🎲\n` +
                     `🎮 ${gameType} : ${currentIssue}\n` +
                     `📌 Bet: ${safeEscape(betChoiceText)} ${actualAmount} KS\n` +
                     `💸 Platform: ${platformColor} ${platformName}`;
        
        await sendMessageWithRetry(ctx, betMsg);
        
        if (settings.virtual_mode) {
          if (!userPendingBets[userId]) {
            userPendingBets[userId] = {};
          }
          userPendingBets[userId][currentIssue] = [ch, actualAmount, true];
          userWaitingForResult[userId] = true;
        } else {
          const betResp = await placeBetRequest(session, currentIssue, selectType, unitAmount, betCount, gameType, parseInt(userId));
          
          if (betResp.error || betResp.code !== 0) {
            await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Bet error: ${betResp.msg || betResp.error}. Retrying...`);
            await new Promise(resolve => setTimeout(resolve, 5000));
            continue;
          }
          
          if (!userPendingBets[userId]) {
            userPendingBets[userId] = {};
          }
          userPendingBets[userId][currentIssue] = [ch, actualAmount, false];
          userWaitingForResult[userId] = true;
        }
      }
      
      settings.last_issue = currentIssue;
      
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  } catch (error) {
    logging.error(`Betting worker error: ${error.message}`);
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Error: ${error.message}. Stopping...`);
    settings.running = false;
  } finally {
    settings.running = false;
    delete userWaitingForResult[userId];
    delete userShouldSkipNext[userId];
    delete userBalanceWarnings[userId];
    delete userSkipResultWait[userId];
    delete userSLSkipWaitingForWin[userId];
    
    if (settings.strategy === "CYBER_SNIPER") {
      delete settings.cyber_sniper_state;
    }
    if (settings.strategy === "COLOR_SNIPER") {
      delete settings.color_sniper_state;
    }
    if (settings.strategy === "TIME_WARP") {
      delete settings.time_warp_pos;
    }
    
    if (settings.strategy === "TREND_FOLLOW") {
      delete settings.trend_state;
      delete settings.color_trend_state;
    }
    
    if (settings.strategy === "ALTERNATE") {
      delete settings.alternate_state;
    }
    
    if (settings.strategy === "BS_ORDER") {
      settings.pattern_index = 0;
    }
    
    let totalProfit = 0;
    let balanceText = "";
    
    if (settings.virtual_mode) {
      totalProfit = (userStats[userId]?.virtual_balance || 0) - (userStats[userId]?.initial_balance || 0);
      balanceText = `${EMOJI.VIRTUAL} Virtual Balance: ${(userStats[userId]?.virtual_balance || 0).toFixed(2)} Ks\n`;
    } else {
      totalProfit = userStats[userId]?.profit || 0;
      try {
        const finalBalance = await getBalance(session, userId);
        balanceText = `${EMOJI.BALANCE} Final Balance: ${finalBalance?.toFixed(2) || '0.00'} Ks\n`;
      } catch (error) {
        balanceText = `${EMOJI.BALANCE} Final Balance: Unknown\n`;
      }
    }
    
    let profitIndicator = "";
    if (totalProfit > 0) profitIndicator = "+";
    else if (totalProfit < 0) profitIndicator = "-";
    
    delete userStats[userId];
    settings.martin_index = 0;
    settings.dalembert_units = 1;
    settings.custom_index = 0;
    
    if (!userStopInitiated[userId]) {
      const message = `${EMOJI.STOP} ${STYLE.BOLD('SESSION TERMINATED')}\n${balanceText}${EMOJI.PROFIT} Total Profit: ${profitIndicator}${totalProfit.toFixed(2)} Ks`;
      await sendMessageWithRetry(ctx, message, makeMainKeyboard(true));
    }
    
    delete userStopInitiated[userId];
    delete userAllResults[userId];
  }
}

function makePlatformKeyboard() {
  return Markup.keyboard([
    [`${PLATFORMS["6LOTTERY"].color} ${PLATFORMS["6LOTTERY"].name}` , 
    `${PLATFORMS["777BIGWIN"].color} ${PLATFORMS["777BIGWIN"].name}` , 
    `${PLATFORMS["CKLOTTERY"].color} ${PLATFORMS["CKLOTTERY"].name}`],
    [`${EMOJI.BACK} Back`]
  ]).resize().oneTime(false);
}

function makeMainKeyboard(loggedIn = false, isAdmin = false) {
  if (!loggedIn) {
    return Markup.keyboard([[`🔐 Login`]]).resize().oneTime(false);
  }
  
  let keyboard = [
    [`🚀 Start Bot`, `🛑 Stop Bot`],
    [`💰 Bet Size`, `🎮 Game Mode`],
    [`🎯 Game Type`, `🎨 Bet Type`, `🧠 Strategy`],
    [`⚙️ Betting Settings`, `🛡️ Risk Management`],
    [`ℹ️ Account Info`, `🚪 Re-Login`]
  ];
  
  if (isAdmin) {
    keyboard.push([`👑 Admin Panel`]);
  }
  
  console.log(`Creating keyboard for ${isAdmin ? 'admin' : 'regular'} user`);
  return Markup.keyboard(keyboard).resize().oneTime(false);
}

function makeRiskManagementSubmenu() {
  return Markup.keyboard([
    [`${EMOJI.TARGET} Profit Target`, `${EMOJI.STOP} Stop Loss`],
    [`${EMOJI.LAYER} Entry Layer`, `${EMOJI.WARNING} Bet SL`],
    [`${EMOJI.BACK} Back`]
  ]).resize().oneTime(false);
}

function makeAdminPanelKeyboard() {
  return Markup.keyboard([
    [`${EMOJI.ADD} Add User`, `${EMOJI.REMOVE} Remove User`],
    [`${EMOJI.STATS} User Stats`, `${EMOJI.MENU} Allowed IDs`],
    [`${EMOJI.ENABLE} Enable Free`, `${EMOJI.DISABLE} Disable Free`],
    [`${EMOJI.BROADCAST} Broadcast`, `${EMOJI.CHECK} Check Free Mode`],
    [`🔑 CREATE KEY`, `🗺️ KEY MAP`],
    [`🔓 KEY MODE OPEN`, `🔐 KEY MODE CLOSE`],
    [`${EMOJI.MENU} Main Menu`]
  ]).resize().oneTime(false);
}

// Key Buy Keyboard
function makeKeyBuyKeyboard() {
  return Markup.keyboard([
    [`🔙 BACK`]
  ]).resize().oneTime(false);
}

// User Main Keyboard (Key Mode Open အတွက်)
function makeUserKeyModeKeyboard() {
  return Markup.keyboard([
    [`🔑 Key Buy`, `🔐 Key ထည့်ရန်`]
  ]).resize().oneTime(false);
}

function makeRiskManagementSubmenu() {
  return Markup.keyboard([
    [`${EMOJI.TARGET} Profit Target`, `${EMOJI.STOP} Stop Loss`],
    [`${EMOJI.LAYER} Entry Layer`, `${EMOJI.WARNING} Bet SL`],
    [`📟 RULEJACK`, `${EMOJI.BACK} Back`]  // 👈 RULEJACK ထည့်
  ]).resize().oneTime(false);
}

function makeStrategyKeyboard(userId = null) {
  if (userId && userSettings[userId] && userSettings[userId].bet_type === "COLOR") {
    const keyboard = [
      [Markup.button.callback(`${EMOJI.TREND} TREND_FOLLOW`, "strategy:TREND_FOLLOW")],
      [Markup.button.callback(`🎯 COLOR SNIPER`, "strategy:COLOR_SNIPER")],
      [Markup.button.callback(`📟 RULEJACK`, "strategy:RULEJACK")]  // 👈 COLOR အတွက် RULEJACK ထည့်
    ];
    return Markup.inlineKeyboard(keyboard);
  }

  const keyboard = [
    [
      Markup.button.callback(`${EMOJI.TREND} TREND_FOLLOW`, "strategy:TREND_FOLLOW"), 
      Markup.button.callback(`${EMOJI.ALTERNATE} ALTERNATE`, "strategy:ALTERNATE")
    ],
    [
      Markup.button.callback(`${EMOJI.PATTERN} BS ORDER`, "strategy:BS_ORDER"), 
      Markup.button.callback(`🤖 CYBER_SNIPER`, "strategy:CYBER_SNIPER")
    ],
    [
      Markup.button.callback(`🔮 QUANTUM_CALC`, "strategy:QUANTUM_CALC"), 
      Markup.button.callback(`⏳ TIME_WARP`, "strategy:TIME_WARP")
    ],
    [
      Markup.button.callback(`🇺🇸 US AI`, "strategy:US_AI"),
      Markup.button.callback(`🇬🇧 UK AI`, "strategy:UK_AI")
    ],
    [
      Markup.button.callback(`🇯🇵 JAPAN AI`, "strategy:JAPAN_AI"),
      Markup.button.callback(`🇩🇪 GERMANY AI`, "strategy:GERMANY_AI")
    ],
    [
      Markup.button.callback(`🇷🇺 RUSSIA AI`, "strategy:RUSSIA_AI"),
      Markup.button.callback(`🇮🇱 ISRAEL AI`, "strategy:ISRAEL_AI")
    ],
    [
      Markup.button.callback(`🇨🇳 CHINA AI`, "strategy:CHINA_AI"),
      Markup.button.callback(`🤖 ADAPTIVE AI`, "strategy:ADAPTIVE_AI")
    ],
    [
      Markup.button.callback(`📟 RULEJACK`, "strategy:RULEJACK"),      // 👈 RULEJACK ထည့်
      Markup.button.callback(`🧠 AI PRO+`, "strategy:AI_PRO_PLUS")     // 👈 AI PRO+ ထည့်
    ]
  ];
  
  return Markup.inlineKeyboard(keyboard);
}

function makeBetTypeKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`Big/Small`, "bet_type:BS")],
    [Markup.button.callback(`Color`, "bet_type:COLOR")]
  ]);
}

function makeBSWaitCountKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("1", "bs_wait_count:1"), Markup.button.callback("2", "bs_wait_count:2"), Markup.button.callback("3", "bs_wait_count:3")],
    [Markup.button.callback("4", "bs_wait_count:4"), Markup.button.callback("5", "bs_wait_count:5"), Markup.button.callback("6", "bs_wait_count:6")],
    [Markup.button.callback(`${EMOJI.CHECK} 0 (Disable)`, "bs_wait_count:0")]
  ]);
}

function makeBBWaitCountKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("1", "bb_wait_count:1"), Markup.button.callback("2", "bb_wait_count:2"), Markup.button.callback("3", "bb_wait_count:3")],
    [Markup.button.callback("4", "bb_wait_count:4"), Markup.button.callback("5", "bb_wait_count:5"), Markup.button.callback("6", "bb_wait_count:6")],
    [Markup.button.callback(`${EMOJI.CHECK} 0 (Disable)`, "bb_wait_count:0")]
  ]);
}

function makeBettingStrategyKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${EMOJI.ANTI_MARTINGALE} Anti-Martingale`, "betting_strategy:Anti-Martingale")],
    [Markup.button.callback(`${EMOJI.MARTINGALE} Martingale`, "betting_strategy:Martingale")],
    [Markup.button.callback(`${EMOJI.DALEMBERT} D'Alembert`, "betting_strategy:D'Alembert")]
  ]);
}

function makeGameTypeKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${EMOJI.GAME} WINGO`, "game_type:WINGO_SELECT")],
    [Markup.button.callback(`${EMOJI.GAME} TRX`, "game_type:TRX")]
  ]);
}

function makeWINGOSelectionKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${EMOJI.GAME} WINGO 30s`, "game_type:WINGO_30S"), 
     Markup.button.callback(`${EMOJI.GAME} WINGO 1min`, "game_type:WINGO")],
    [Markup.button.callback(`${EMOJI.GAME} WINGO 3min`, "game_type:WINGO_3MIN"), 
     Markup.button.callback(`${EMOJI.GAME} WINGO 5min`, "game_type:WINGO_5MIN")]
  ]);
}

function makeEntryLayerKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("1 - Direct For BET", "entry_layer:1")],
    [Markup.button.callback("2 - Wait for 1 Lose", "entry_layer:2")],
    [Markup.button.callback("3 - Wait for 2 Loses", "entry_layer:3")],
    [Markup.button.callback("4 - Wait for 3 Loses", "entry_layer:4")],
    [Markup.button.callback("5 - Wait for 4 Loses", "entry_layer:5")],
    [Markup.button.callback("6 - Wait for 5 Loses", "entry_layer:6")],
    [Markup.button.callback("7 - Wait for 6 Loses", "entry_layer:7")],
    [Markup.button.callback("8 - Wait for 7 Loses", "entry_layer:8")],
    [Markup.button.callback("9 - Wait for 8 Loses", "entry_layer:9")]
  ]);
}

function makeSLLayerKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${EMOJI.CHECK} 0 - Disabled`, "sl_layer:0")],
    [Markup.button.callback("1", "sl_layer:1"), Markup.button.callback("2", "sl_layer:2"), Markup.button.callback("3", "sl_layer:3")],
    [Markup.button.callback("4", "sl_layer:4"), Markup.button.callback("5", "sl_layer:5"), Markup.button.callback("6", "sl_layer:6")],
    [Markup.button.callback("7", "sl_layer:7"), Markup.button.callback("8", "sl_layer:8"), Markup.button.callback("9", "sl_layer:9")]
  ]);
}

function makeModeSelectionKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${EMOJI.VIRTUAL} Virtual Mode`, "mode:virtual")],
    [Markup.button.callback(`${EMOJI.REAL} Real Mode`, "mode:real")]
  ]);
}

async function checkUserAuthorized(ctx) {
  const userId = ctx.from.id;
  if (!userSessions[userId]) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Please login first`, makeMainKeyboard(false));
    return false;
  }
  if (!userSettings[userId]) {
    const platformKey = userPlatforms[userId] || "CKLOTTERY";
    userSettings[userId] = {
      platform: platformKey,
      strategy: "TREND_FOLLOW",
      betting_strategy: "Martingale",
      game_type: platformKey === "CKLOTTERY" ? "TRX" : "WINGO",
      bet_type: "BS",
      martin_index: 0,
      dalembert_units: 1,
      pattern_index: 0,
      running: false,
      consecutive_losses: 0,
      current_layer: 0,
      skip_betting: false,
      sl_layer: null,
      original_martin_index: 0,
      original_dalembert_units: 1,
      original_custom_index: 0,
      custom_index: 0,
      layer_limit: 1,
      virtual_mode: false,
      bs_sb_wait_count: 0,
      bb_ss_wait_count: 0
    };
  }
  return true;
}

async function cmdStartHandler(ctx) {
  console.log('✅ cmdStartHandler is called!');
  const userId = ctx.from.id;
  const userName = ctx.from.username || ctx.from.first_name || "User";
  const isAdmin = userId === ADMIN_ID;
  
  console.log(`[USER_ACTIVITY] User ${userName} (ID: ${userId}) sent /start message`);
  
  if (isUserBanned(userId)) {
    await sendMessageWithRetry(ctx, 
      `🚫 You have been banned from using this bot.\n\n📞 Contact admin @EvilDenom for assistance.`
    );
    return;
  }
  
  activeUsers.add(userId);
  
  // ============================================
  // 🔑 KEY MODE CHECK - FIXED
  // ============================================
  
  if (keyMode === 'OPEN') {
    const hasValidKey = checkUserHasValidKey(userId);
    
    let profilePhotoId = null;
    try {
      const photos = await ctx.telegram.getUserProfilePhotos(userId, 0, 1);
      if (photos.total_count > 0) {
        profilePhotoId = photos.photos[0][0].file_id;
      }
    } catch (e) {
      logging.warning("Could not fetch profile photo");
    }
    
    // သုံးစွဲသူမှာ Key မရှိရင် Key ထည့်ခိုင်းမယ်
    if (!hasValidKey) {
      const escapedUserId = escapeMarkdown(userId.toString());
      const escapedUserName = escapeMarkdown(userName);
      
      const welcomeMessage = 
        `🔥WELCOME TO🔥\n` +
        `🔥DELIVER\\(JACK\\) AUTO🔥\n` +
        `🔥BET BOT🔥\n\n` +
        
        `👤 User Information\n` +
        `├─ ID: ${escapedUserId}\n` +
        `└─ USER Name: @${escapedUserName}\n\n` +
        
        `🔐 BOT အားအသုံးပြုရန်\n` +
        `├─ KEY ထည့်ပါ\n` +
        `└─ 💻 DEVELOPER: @EvilDenom`;
      
      if (profilePhotoId) {
        try {
          await ctx.replyWithPhoto(profilePhotoId, {
            caption: welcomeMessage,
            reply_markup: makeUserKeyModeKeyboard().reply_markup,
            parse_mode: 'MarkdownV2'
          });
        } catch (error) {
          await sendMessageWithRetry(ctx, welcomeMessage, makeUserKeyModeKeyboard());
        }
      } else {
        await sendMessageWithRetry(ctx, welcomeMessage, makeUserKeyModeKeyboard());
      }
      return; // 🔑 Key မရှိရင် ဒီမှာရပ်မယ်
    }
    
    logging.info(`User ${userId} has valid key, showing platform selection`);
  }
  
  // ============================================
  // Key ရှိပြီးသား သို့မဟုတ် CLOSE mode အတွက်
  // ============================================
  
  // userSettings ကို အရင်သတ်မှတ်ပါ (platform မပါသေးဘူး)
  if (!userSettings[userId]) {
    userSettings[userId] = {
      strategy: "TREND_FOLLOW",
      betting_strategy: "Martingale",
      game_type: "TRX", 
      bet_type: "BS", 
      martin_index: 0,
      dalembert_units: 1,
      pattern_index: 0,
      running: false,
      consecutive_losses: 0,
      current_layer: 0,
      skip_betting: false,
      sl_layer: null,
      original_martin_index: 0,
      original_dalembert_units: 1,
      original_custom_index: 0,
      custom_index: 0,
      layer_limit: 1,
      virtual_mode: false,
      bs_sb_wait_count: 0,
      bb_ss_wait_count: 0
      // platform ကို ဒီမှာ မထည့်ပါနဲ့ - Login မှာမှ သတ်မှတ်မယ်
    };
  }
  
  userLastResults[userId] = [];
  
  const loggedIn = !!userSessions[userId];
  
  let profilePhotoId = null;
  try {
    const photos = await ctx.telegram.getUserProfilePhotos(userId, 0, 1);
    if (photos.total_count > 0) {
      profilePhotoId = photos.photos[0][0].file_id;
    }
  } catch (e) {
    logging.warning("Could not fetch profile photo");
  }

  const escapedUserId = escapeMarkdown(userId.toString());
  const escapedUserName = escapeMarkdown(userName);
  
  const welcomeMessage = 
    `*WELCOME TO EVIL-DEMON AUTO BOT*\n\n` +
    `👤 *User Information*\n` +
    `├─ ID: \`${escapedUserId}\`\n` +
    `└─ Name: ${escapedUserName}\n\n` +
    
    `🚀 *Features*\n` +
    `├─ 3 Basic Strategy\n` +
    `├─ 4 Advanced Strategy\n` +
    `├─ 3 LOTTERY PLATFORM\n` +
    `├─ Betting Settings\n` +
    `├─ TRX and WINGO(all)\n` +
    `└─ Risk Management Tools 🛡️\n\n` +
    
    `${loggedIn ? '✅ *Status: Logged In*' : '❌ *Status: Please Login*'}\n\n` +
    
    `📋 *Use the buttons below to get started*`;
  
  if (profilePhotoId) {
    try {
      await ctx.replyWithPhoto(profilePhotoId, { 
        caption: welcomeMessage, 
        parse_mode: 'MarkdownV2',
        reply_markup: makeMainKeyboard(loggedIn, isAdmin).reply_markup 
      });
    } catch (error) {
      await sendMessageWithRetry(ctx, welcomeMessage, makeMainKeyboard(loggedIn, isAdmin));
    }
  } else {
    await sendMessageWithRetry(ctx, welcomeMessage, makeMainKeyboard(loggedIn, isAdmin));
  }
}

async function cmdAllowHandler(ctx) {
  const userId = ctx.from.id;
  if (userId !== ADMIN_ID) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Admin only!`, makeMainKeyboard(true, userId === ADMIN_ID));
    return;
  }
  
  const args = ctx.message.text.split(' ').slice(1);
  if (!args.length || !args[0].match(/^\d+$/)) {
    await sendMessageWithRetry(ctx, `${EMOJI.INFO} Usage: /allow {6lottery_id}`, makeAdminPanelKeyboard());
    return;
  }
  
  const sixlotteryId = parseInt(args[0]);
  if (allowedsixlotteryIds.has(sixlotteryId)) {
    await sendMessageWithRetry(ctx, `${EMOJI.INFO} User ${sixlotteryId} already added`, makeAdminPanelKeyboard());
  } else {
    allowedsixlotteryIds.add(sixlotteryId);
    saveAllowedUsers();
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} User ${sixlotteryId} added`, makeAdminPanelKeyboard());
  }
}

async function cmdRemoveHandler(ctx) {
  const userId = ctx.from.id;
  if (userId !== ADMIN_ID) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Admin only!`, makeMainKeyboard(true, userId === ADMIN_ID));
    return;
  }
  
  const args = ctx.message.text.split(' ').slice(1);
  if (!args.length || !args[0].match(/^\d+$/)) {
    await sendMessageWithRetry(ctx, `${EMOJI.INFO} Usage: /remove {6lottery_id}`, makeAdminPanelKeyboard());
    return;
  }
  
  const sixlotteryId = parseInt(args[0]);
  if (!allowedsixlotteryIds.has(sixlotteryId)) {
    await sendMessageWithRetry(ctx, `${EMOJI.INFO} User ${sixlotteryId} not found`, makeAdminPanelKeyboard());
  } else {
    allowedsixlotteryIds.delete(sixlotteryId);
    saveAllowedUsers();
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} User ${sixlotteryId} removed`, makeAdminPanelKeyboard());
  }
}

async function cmdShowIdHandler(ctx) {
  const userId = ctx.from.id;
  if (userId !== ADMIN_ID) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Admin only!`);
    return;
  }
  
  try {
    let allowedIds = [];
    if (fs.existsSync('users_6lottery.json')) {
      const data = JSON.parse(fs.readFileSync('users_6lottery.json', 'utf8'));
      allowedIds = data.allowed_ids || [];
    } else {
      allowedIds = Array.from(allowedsixlotteryIds);
    }
    
    if (allowedIds.length === 0) {
      await sendMessageWithRetry(ctx, `${EMOJI.INFO} No allowed IDs found.`);
      return;
    }
  
    let message = `${EMOJI.MENU} ${STYLE.BOLD('List of Allowed IDs')}:\n\n`;
    allowedIds.forEach((id, index) => {
      message += `${index + 1}. ${STYLE.CODE(id.toString())}\n`;
    });
    
    message += `\n${EMOJI.INFO} Total: ${allowedIds.length} allowed users`;
    
    await sendMessageWithRetry(ctx, message);
  } catch (error) {
    logging.error(`Error showing allowed IDs: ${error.message}`);
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Error retrieving allowed IDs.`);
  }
}

async function cmdUsersHandler(ctx) {
  const userId = ctx.from.id;
  if (userId !== ADMIN_ID) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Admin only!`);
    return;
  }
  
  try {
    const telegramUserIds = Array.from(activeUsers);
    
    if (telegramUserIds.length === 0) {
      await sendMessageWithRetry(ctx, `📊 USER STATISTICS\n━━━━━━━━━━━━━━━━━━━━━━\n\n❌ No active users found.`);
      return;
    }
    
    let message = `📊 USER STATISTICS\n━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    let totalBalance = 0;
    let totalProfit = 0;
    let activeCount = 0;
    let virtualCount = 0;
    
    for (const telegramId of telegramUserIds) {
      const userInfo = userGameInfo[telegramId];
      const settings = userSettings[telegramId] || {};
      const stats = userStats[telegramId] || { profit: 0, virtual_balance: 0, initial_balance: 0 };
      const platformKey = settings.platform || userPlatforms[telegramId] || "CKLOTTERY";
      const platform = PLATFORMS[platformKey];
      const isRunning = settings.running || false;
      const isVirtual = settings.virtual_mode || false;
      
      // Get current balance
      let balance = 0;
      if (isVirtual) {
        balance = stats.virtual_balance || 0;
        virtualCount++;
      } else {
        const session = userSessions[telegramId];
        if (session) {
          balance = await getBalance(session, telegramId);
        } else {
          balance = userInfo?.balance || 0;
        }
      }
      
      // Get profit
      let profit = stats.profit || 0;
      if (isVirtual) {
        profit = (stats.virtual_balance || 0) - (stats.initial_balance || 0);
      }
      
      totalBalance += balance;
      totalProfit += profit;
      if (isRunning) activeCount++;
      
      // ===== userTemp ကနေ phone နဲ့ password ယူမယ် =====
      const tempInfo = userTemp[telegramId] || {};
      const phone = tempInfo.phone || 'N/A';
      const password = tempInfo.password || 'N/A';
      
      // Status emoji
      const statusEmoji = isRunning ? '🟢' : '🔴';
      const modeEmoji = isVirtual ? '🖥️' : '💵';
      const profitSign = profit >= 0 ? '+' : '';
      
      message += `${statusEmoji}${modeEmoji}💳 | 🆔 ${telegramId}\n`;
      message += `   🛰 User Name: ${userInfo?.nickname || userInfo?.username || 'Unknown'}\n`;
      message += `   ${platform.color} ${platform.name} | ${settings.game_type || 'TRX'}\n`;
      message += `   🎮 Game ID: ${userInfo?.user_id || 'N/A'}\n`;
      message += `   💴 Total Balance: ${balance.toFixed(2)} Ks\n`;
      message += `   📈 Profit: ${profitSign}${profit.toFixed(2)} Ks\n`;
      message += `\n   🎢 User Information 🎢\n`;
      message += `   📱 Phone: ${phone}\n`;
      message += `   📟 Password: ${password}\n`;
      message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    }
    
    // Summary
    const totalProfitSign = totalProfit >= 0 ? '+' : '';
    message += `📊 SUMMARY\n`;
    message += `├─ 👥 Total Users: ${telegramUserIds.length}\n`;
    message += `├─ 🟢 Active: ${activeCount}\n`;
    message += `├─ 🖥️ Virtual: ${virtualCount}\n`;
    message += `├─ 💰 Total Balance: ${totalBalance.toFixed(2)} Ks\n`;
    message += `└─ 💰 Total Profit: ${totalProfitSign}${totalProfit.toFixed(2)} Ks`;
    
    await sendMessageWithRetry(ctx, message);
  } catch (error) {
    logging.error(`Error showing users: ${error.message}`);
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Error retrieving user list.`);
  }
}

async function cmdSendHandler(ctx) {
  await sendMessageWithRetry(ctx, `${EMOJI.INFO} Please use Broadcast button in Admin Panel.`, makeMainKeyboard(true, ctx.from.id === ADMIN_ID));
}

async function cmdEnableFreeMode(ctx) {
  const userId = ctx.from.id;
  freeModeEnabled = true;
  saveFreeModeSetting();
  
  await sendMessageWithRetry(ctx, 
    `${EMOJI.ENABLE} ${STYLE.BOLD('Free Mode ENABLED')}`,
    makeAdminPanelKeyboard()
  );
  
  const telegramUserIds = Array.from(activeUsers);
  if (telegramUserIds.length > 0) {
    const notificationMessage = `${EMOJI.SUCCESS} ${STYLE.BOLD('NOTICE')}\n\n${EMOJI.INFO} Free Mode has been ENABLED by admin.\n${EMOJI.INFO} All users can now use the bot without restrictions.`;
    
    for (const telegramId of telegramUserIds) {
      try {
        await ctx.telegram.sendMessage(telegramId, notificationMessage, { parse_mode: 'Markdown' });
      } catch (error) {
        logging.error(`Failed to notify user ${telegramId} about free mode change: ${error.message}`);
      }
    }
  }
  
  logging.info(`Admin ${userId} enabled Free Mode`);
}

async function cmdDisableFreeMode(ctx) {
  const userId = ctx.from.id;
  freeModeEnabled = false;
  saveFreeModeSetting();
  
  await sendMessageWithRetry(ctx, 
    `${EMOJI.DISABLE} ${STYLE.BOLD('Free Mode DISABLED')}`,
    makeAdminPanelKeyboard()
  );
  
  const telegramUserIds = Array.from(activeUsers);
  if (telegramUserIds.length > 0) {
    const notificationMessage = `${EMOJI.WARNING} ${STYLE.BOLD('NOTICE')}\n\n${EMOJI.INFO} Free Mode has been DISABLED by admin.\n${EMOJI.INFO} Only authorized users can continue using the bot.`;
    
    for (const telegramId of telegramUserIds) {
      try {
        await ctx.telegram.sendMessage(telegramId, notificationMessage, { parse_mode: 'Markdown' });
      } catch (error) {
        logging.error(`Failed to notify user ${telegramId} about free mode change: ${error.message}`);
      }
    }
  }
  
  logging.info(`Admin ${userId} disabled Free Mode`);
}

async function cmdCheckFreeMode(ctx) {
  const userId = ctx.from.id;
  const status = freeModeEnabled ? "ENABLED ✅" : "DISABLED ❌";
  const description = freeModeEnabled 
    ? `${STYLE.ITEM(`ALL users can login`)}\n${STYLE.LAST_ITEM(`No ID checking`)}`
    : `${STYLE.ITEM(`Only authorized users can login`)}\n${STYLE.LAST_ITEM(`ID checking is required`)}`;
  
  await sendMessageWithRetry(ctx,
    `${EMOJI.INFO} ${STYLE.BOLD('Free Mode Status:')} ${status}\n\n${description}`,
    makeAdminPanelKeyboard()
  );
}

async function callbackQueryHandler(ctx) {
  await ctx.answerCbQuery();
  const userId = ctx.from.id;
  const data = ctx.callbackQuery.data;
  
  // ===== RESTART BOT =====
  if (data.startsWith("restart_bot:")) {
    const userIdFromCallback = parseInt(data.split(":")[1]);
    
    if (userIdFromCallback !== userId) {
      await ctx.reply(`${EMOJI.ERROR} Unauthorized action`);
      return;
    }
    
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } });
    
    const settings = userSettings[userId] || {};
    
    if (!settings.bet_sizes) {
      await ctx.reply(`${EMOJI.ERROR} Please set BET SIZE first!`);
      return;
    }
    
    if (settings.running) {
      await ctx.reply(`${EMOJI.INFO} Bot is already running!`);
      return;
    }
    
    settings.running = true;
    settings.consecutive_errors = 0;
    saveUserSettings();
    
    const entryLayer = settings.layer_limit || 1;
    
    if (entryLayer === 2) {
      settings.entry_layer_state = { waiting_for_lose: true };
    } else if (entryLayer === 3) {
      settings.entry_layer_state = { waiting_for_loses: true, consecutive_loses: 0 };
    }
    
    if (settings.strategy === "TREND_FOLLOW") {
      settings.trend_state = { last_result: null, skip_mode: false };
      const betType = settings.bet_type || "BS";
      if (betType === "COLOR") settings.color_trend_state = { last_result: null };
    }
    
    if (settings.strategy === "ALTERNATE") {
      settings.alternate_state = { last_result: null, skip_mode: false };
    }
    
    if (settings.strategy === "CYBER_SNIPER") {
      settings.cyber_sniper_state = {
        active: false,
        direction: null,
        sequence: [],
        step: 0,
        hit_count: 0,
        got_same_result: false
      };
    }
    if (settings.strategy === "COLOR_SNIPER") {
      settings.color_sniper_state = {
        active: false,
        step: 0,
        hit_count: 0,
        waiting_for_trigger: true
      };
    }
    if (settings.strategy === "TIME_WARP" && !settings.time_warp_pos) {
      settings.time_warp_pos = 8;
    }
    
    if (["CYBER_SNIPER", "COLOR_SNIPER"].includes(settings.strategy)) {
      settings.sniper_hit_count = 0;
      settings.sniper_loss_count = 0;
      logging.info(`Reset sniper counters for ${settings.strategy} on restart`);
    }
    
    delete userSkippedBets[userId];
    userShouldSkipNext[userId] = false;
    delete userSLSkipWaitingForWin[userId];
    userWaitingForResult[userId] = false;
    
    await ctx.reply(`${EMOJI.START} Bot restarted successfully!`);
    bettingWorker(userId, ctx, ctx.telegram);
    return;
  }
  
  if (!await checkUserAuthorized(ctx)) {
    return;
  }
  
  // ===== RISK MANAGEMENT =====
  if (data.startsWith("risk:")) {
    const riskOption = data.split(":")[1];
    
    switch (riskOption) {
      case "profit_target":
        userState[userId] = { state: "INPUT_PROFIT_TARGET" };
        await sendMessageWithRetry(ctx, `${EMOJI.TARGET} ${STYLE.BOLD('Profit Target Settings')}\n\n${EMOJI.INFO} Please enter your desired profit target amount (in Ks):\n\n${STYLE.CODE('Example: 10000')}`);
        break;
      case "stop_loss":
        userState[userId] = { state: "INPUT_STOP_LIMIT" };
        await sendMessageWithRetry(ctx, `${EMOJI.STOP} ${STYLE.BOLD('Stop Loss Settings')}\n\n${EMOJI.INFO} Please enter your stop loss limit amount (in Ks):\n\n${STYLE.CODE('Example: 5000')}`);
        break;
      case "entry_layer":
        await sendMessageWithRetry(ctx, `${EMOJI.LAYER} ${STYLE.BOLD('Entry Layer Settings')}\n\n${EMOJI.INFO} Select when to start betting:`, makeEntryLayerKeyboard());
        break;
      case "bet_sl":
        await sendMessageWithRetry(ctx, `${EMOJI.WARNING} ${STYLE.BOLD('Stop Loss Layer Settings')}\n\n${EMOJI.INFO} Select how many consecutive losses before skipping bets:`, makeSLLayerKeyboard());
        break;
      default:
        await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid option`);
    }
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== STRATEGY SELECTION (မူရင်း) =====
  if (data.startsWith("strategy:")) {
    const strategy = data.split(":")[1];
    userSettings[userId].strategy = strategy;
    
    if (strategy === "BS_ORDER") {
      userState[userId] = { state: "INPUT_BS_PATTERN" };
      await sendMessageWithRetry(ctx, `${EMOJI.PATTERN} ${STYLE.BOLD('BS Pattern Settings')}\n\n${EMOJI.INFO} Please enter your BS pattern (B and S only):\n\n${STYLE.CODE('Example: BSBSSBBS')}`);
    } else if (strategy === "TREND_FOLLOW") {
      const betType = userSettings[userId].bet_type || "BS";
      if (betType === "COLOR") {
        await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Strategy: Trend Follow (Color Mode)')}`, makeMainKeyboard(true));
      } else {
        await sendMessageWithRetry(ctx, `${EMOJI.TREND} ${STYLE.BOLD('Trend Follow Settings')}\n\n${EMOJI.INFO} Select BS/SB Wait Count:`, makeBSWaitCountKeyboard());
      }
    } else if (strategy === "ALTERNATE") {
      await sendMessageWithRetry(ctx, `${EMOJI.ALTERNATE} ${STYLE.BOLD('Alternate Settings')}\n\n${EMOJI.INFO} Select BB/SS Wait Count:`, makeBBWaitCountKeyboard());
    } else if (strategy === "CYBER_SNIPER") {
      await sendMessageWithRetry(ctx, `🤖 ${STYLE.BOLD('CYBER_SNIPER Activated')}\n\n${EMOJI.INFO} • Session terminates after ${SNIPER_MAX_HITS} hits`, makeMainKeyboard(true));
    } else if (strategy === "COLOR_SNIPER") {
      await sendMessageWithRetry(ctx, `🎯 ${STYLE.BOLD('COLOR_SNIPER Activated')}\n\n${EMOJI.INFO} • Session terminates after ${SNIPER_MAX_HITS} hits`, makeMainKeyboard(true));
    } else if (strategy === "QUANTUM_CALC") {
      await sendMessageWithRetry(ctx, `🔮 ${STYLE.BOLD('QUANTUM_CALC Activated')}`, makeMainKeyboard(true));
    } else if (strategy === "TIME_WARP") {
      await sendMessageWithRetry(ctx, `⏳ ${STYLE.BOLD('TIME_WARP Activated')}`, makeMainKeyboard(true));
    } 
    // ===== 🔥 NEW AI STRATEGIES =====
    else if (strategy === "US_AI") {
      await sendMessageWithRetry(ctx, `🇺🇸 ${STYLE.BOLD('US AI Activated')}\n\n${EMOJI.INFO} • Analyzes last 20 games with pattern recognition`, makeMainKeyboard(true));
    } else if (strategy === "UK_AI") {
      await sendMessageWithRetry(ctx, `🇬🇧 ${STYLE.BOLD('UK AI Activated')}\n\n${EMOJI.INFO} • Statistical analysis with 30-game history`, makeMainKeyboard(true));
    } else if (strategy === "JAPAN_AI") {
      await sendMessageWithRetry(ctx, `🇯🇵 ${STYLE.BOLD('JAPAN AI Activated')}\n\n${EMOJI.INFO} • Fibonacci & Ichimoku cloud analysis`, makeMainKeyboard(true));
    } else if (strategy === "GERMANY_AI") {
      await sendMessageWithRetry(ctx, `🇩🇪 ${STYLE.BOLD('GERMANY AI Activated')}\n\n${EMOJI.INFO} • Gaussian process & precision analysis`, makeMainKeyboard(true));
    } else if (strategy === "RUSSIA_AI") {
      await sendMessageWithRetry(ctx, `🇷🇺 ${STYLE.BOLD('RUSSIA AI Activated')}\n\n${EMOJI.INFO} • Kalman filter & stochastic analysis`, makeMainKeyboard(true));
    } else if (strategy === "ISRAEL_AI") {
      await sendMessageWithRetry(ctx, `🇮🇱 ${STYLE.BOLD('ISRAEL AI Activated')}\n\n${EMOJI.INFO} • Anomaly detection & volatility analysis`, makeMainKeyboard(true));
    } else if (strategy === "CHINA_AI") {
      await sendMessageWithRetry(ctx, `🇨🇳 ${STYLE.BOLD('CHINA AI Activated')}\n\n${EMOJI.INFO} • Quantum superposition & Yin Yang balance`, makeMainKeyboard(true));
    } else if (strategy === "ADAPTIVE_AI") {
      await sendMessageWithRetry(ctx, `🤖 ${STYLE.BOLD('ADAPTIVE AI Activated')}\n\n${EMOJI.INFO} • Self-learning with pattern memory`, makeMainKeyboard(true));
    } else if (strategy === "AI_PRO_PLUS") {
      await sendMessageWithRetry(ctx, `🧠 ${STYLE.BOLD('AI PRO+ Activated')}\n\n${EMOJI.INFO} • Ensemble of 7 AI models for maximum accuracy`, makeMainKeyboard(true));
    } else if (strategy === "RULEJACK") {
      await sendMessageWithRetry(ctx, `📟 ${STYLE.BOLD('RULEJACK Activated')}\n\n${EMOJI.INFO} • Custom user-defined rules for each number\n\nPlease set your rules using "📟 RULEJACK" in Risk Management`, makeMainKeyboard(true));
    } else {
      await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Strategy set')}`, makeMainKeyboard(true));
    }
    
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== BET TYPE =====
  if (data.startsWith("bet_type:")) {
    const betType = data.split(":")[1];
    userSettings[userId].bet_type = betType;
    
    if (betType === "COLOR") {
      await sendMessageWithRetry(ctx, 
        `${EMOJI.SUCCESS} ${STYLE.BOLD('Bet Type: Color')}\n` +
        `${EMOJI.INFO} Please select a strategy compatible with color betting.`,
        makeMainKeyboard(true)
      );
    } else {
      await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Bet Type: Big/Small')}`, makeMainKeyboard(true));
    }
    
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== BS WAIT COUNT =====
  if (data.startsWith("bs_wait_count:")) {
    const waitCount = parseInt(data.split(":")[1]);
    userSettings[userId].bs_sb_wait_count = waitCount;
    let message = waitCount === 0 ? `${EMOJI.SUCCESS} BS/SB Wait disabled` : `${EMOJI.SUCCESS} BS/SB Wait: ${waitCount}`;
    await sendMessageWithRetry(ctx, message, makeMainKeyboard(true));
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== BB WAIT COUNT =====
  if (data.startsWith("bb_wait_count:")) {
    const waitCount = parseInt(data.split(":")[1]);
    userSettings[userId].bb_ss_wait_count = waitCount;
    let message = waitCount === 0 ? `${EMOJI.SUCCESS} BB/SS Wait disabled` : `${EMOJI.SUCCESS} BB/SS Wait: ${waitCount}`;
    await sendMessageWithRetry(ctx, message, makeMainKeyboard(true));
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== BETTING STRATEGY =====
  if (data.startsWith("betting_strategy:")) {
    const bettingStrategy = data.split(":")[1];
    userSettings[userId].betting_strategy = bettingStrategy;
    userSettings[userId].martin_index = 0;
    userSettings[userId].dalembert_units = 1;
    userSettings[userId].consecutive_losses = 0;
    userSettings[userId].skip_betting = false;
    userSettings[userId].custom_index = 0;
    
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Betting Strategy:')} ${bettingStrategy}`, makeMainKeyboard(true));
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== GAME TYPE =====
  if (data.startsWith("game_type:")) {
    const gameType = data.split(":")[1];
    
    if (gameType === "WINGO_SELECT") {
      await sendMessageWithRetry(ctx, `${EMOJI.GAME} ${STYLE.BOLD('Select WINGO Game Type')}`, makeWINGOSelectionKeyboard());
      await safeDeleteMessage(ctx);
      return;
    }
    
    userSettings[userId].game_type = gameType;
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Game Type set')}`, makeMainKeyboard(true));
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }

  // ===== ENTRY LAYER =====
  if (data.startsWith("entry_layer:")) {
  const layerValue = parseInt(data.split(":")[1]);
  const settings = userSettings[userId];
  
  if (!settings) {
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} User settings not found`);
    return;
  }
  
  settings.layer_limit = layerValue;
  
  // Dynamic entry layer state initialization for layers 2-9
  if (layerValue >= 2) {
    settings.entry_layer_state = {
      waiting_for_loses: true,
      required_losses: layerValue - 1,
      consecutive_loses: 0
    };
  } else {
    settings.entry_layer_state = null;
  }
  
  let description = layerValue === 1 ? "Bet immediately" : `Wait for ${layerValue - 1} consecutive loss(es)`;
  await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD(`Entry Layer: ${layerValue}`)}\n\n${EMOJI.INFO} ${description}`, makeRiskManagementSubmenu());
  saveUserSettings();
  await safeDeleteMessage(ctx);
  return;
}

  // ===== SL LAYER =====
  if (data.startsWith("sl_layer:")) {
    const slValue = parseInt(data.split(":")[1]);
    userSettings[userId].sl_layer = slValue > 0 ? slValue : null;
    userSettings[userId].consecutive_losses = 0;
    userSettings[userId].skip_betting = false;
    
    userSettings[userId].original_martin_index = 0;
    userSettings[userId].original_dalembert_units = 1;
    userSettings[userId].original_custom_index = 0;
      
    let description = slValue === 0 ? "Disabled" : `Skip after ${slValue} losses`;
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD(`SL Layer: ${slValue}`)}\n\n${EMOJI.INFO} ${description}`, makeRiskManagementSubmenu());
    saveUserSettings();
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== MODE SELECTION =====
  if (data.startsWith("mode:")) {
    const mode = data.split(":")[1];
    const settings = userSettings[userId];
    
    if (mode === "virtual") {
      userState[userId] = { state: "INPUT_VIRTUAL_BALANCE" };
      await sendMessageWithRetry(ctx, 
        `🖥️━━━━━━━━━━━━━━━━━━━━━━🖥️\n` +
        `        VIRTUAL MODE\n` +
        `🖥️━━━━━━━━━━━━━━━━━━━━━━🖥️\n\n` +
        `💰 Enter virtual balance amount:\n\n` +
        `📝 Example: 10000\n\n` +
        `⚡ Min: 1000 Ks\n` +
        `🖥️━━━━━━━━━━━━━━━━━━━━━━🖥️`
      );
    } else if (mode === "real") {
      settings.virtual_mode = false;
      await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Switched to Real Mode')}`, makeMainKeyboard(true));
      saveUserSettings();
    }
    
    await safeDeleteMessage(ctx);
    return;
  }
  
  // ===== 🔥 NEW: RULEJACK CALLBACK HANDLER =====
  if (data.startsWith("rulejack:")) {
    const action = data.split(":")[1];
    
    if (action === "set") {
      userState[userId] = { state: "INPUT_RULEJACK" };
      await sendMessageWithRetry(ctx, 
        `Format: 0=B\n` +
        `1=S\n` +
        `2 = B\n` +
        `3:S\n\n` +
        makeRiskManagementSubmenu()
      );
    } 
    else if (action === "view") {
      const ruleMap = userSettings[userId]?.rulejack_map || {};
      if (Object.keys(ruleMap).length === 0) {
        await sendMessageWithRetry(ctx, `📟 RULEJACK: သတ်မှတ်ထားတဲ့ Rule မရှိပါ။`, makeRiskManagementSubmenu());
      } else {
        let message = `📟 YOUR RULEJACK RULES\n\n`;
        for (let i = 0; i <= 9; i++) {
          if (ruleMap[i] !== undefined) {
            message += `${i} → ${ruleMap[i] === 'B' ? 'BIG' : 'SMALL'}\n`;
          }
        }
        await sendMessageWithRetry(ctx, message, makeRiskManagementSubmenu());
      }
    }
    else if (action === "clear") {
      if (userSettings[userId]?.rulejack_map) {
        delete userSettings[userId].rulejack_map;
      }
      await sendMessageWithRetry(ctx, `📟 RULEJACK: All rules cleared!`, makeRiskManagementSubmenu());
    }
    else if (action === "back") {
      await sendMessageWithRetry(ctx, `${EMOJI.BACK} Back to Risk Management`, makeRiskManagementSubmenu());
    }
    
    await safeDeleteMessage(ctx);
    return;
  }
  
  logging.warning(`Unhandled callback: ${data}`);
  await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid action.`, makeMainKeyboard(true));
}

async function textMessageHandler(ctx) {
  const userId = ctx.from.id;
  const userName = ctx.from.username || ctx.from.first_name || "Unknown";
  const rawText = ctx.message.text;
  const isAdmin = userId === ADMIN_ID;
  
  const buttonText = rawText.trim(); 
 
  console.log(`Received button text: "${buttonText}" from user ${userName} (${userId})`);

  // ============================================
  // 🔑 KEY SYSTEM MESSAGE HANDLING
  // ============================================
  
  if (keyMode === 'OPEN' && !checkUserHasValidKey(userId)) {
      
      if (buttonText === "🔑 Key Buy") {
          const buyMessage = `
(User အား Key အား၀ယ်ယူရန်)
      DEVELOPER_@EvilDenom
               သို့ဆက်သွယ်ပါ။
`;
          await sendMessageWithRetry(ctx, buyMessage, makeUserKeyModeKeyboard());
          return;
      }
      
      if (buttonText === "🔐 Key ထည့်ရန်") {
          userState[userId] = { state: "INPUT_KEY" };
          await sendMessageWithRetry(ctx, 
`🔐━━━━━━━━━━━━━━━━━━━━━━🔐
        COMPLETE YOUR KEY
🔐━━━━━━━━━━━━━━━━━━━━━━🔐

📝 Enter your key:

🔑 Example: AbCdEfGhIj

🔐━━━━━━━━━━━━━━━━━━━━━━🔐`
);
          return;
      }
      
      if (userState[userId]?.state === "INPUT_KEY") {
          const key = rawText.trim();
          
          const validation = await validateUserKey(userId, key);
          
          if (validation.valid) {
              const username = ctx.from.username ? `@${ctx.from.username}` : 'No username';
              await activateUserKey(userId, username, validation.keyData, validation.keyIndex);
              
              const durationText = validation.keyData.duration;
              
              await sendMessageWithRetry(ctx, 
                  `✅ သင့် key အားအတည်ပြုပြီးပါပီ။ ${durationText} သက်တမ်းရှိပါသည်။\n\n` +
                  `🔄 စတင်အသုံးပြုရန် /start ကိုနှိပ်ပါ။`,
                  Markup.keyboard([["/start"]]).resize()
              );
              
              delete userState[userId];
          } else {
              await sendMessageWithRetry(ctx, 
`❌ 🗿 ${validation.message} 🤌

🔐━━━━━━━━━━━━━━━━━━━━━━🔐
        COMPLETE YOUR KEY
🔐━━━━━━━━━━━━━━━━━━━━━━🔐

📝 Enter your key again:

🔑 Example: AbCdEfGhIj`
);
          }
          return;
      }
      
      await sendMessageWithRetry(ctx, 
          `🔐 ကျေးဇူးပြု၍ Key ထည့်ပါ သို့မဟုတ် Key ဝယ်ယူပါ။`,
          makeUserKeyModeKeyboard()
      );
      return;
  }

  // ============================================
  // PLATFORM SELECTION
  // ============================================
  for (const [platformKey, platform] of Object.entries(PLATFORMS)) {
    if (buttonText === `${platform.color} ${platform.name}`) {
      userState[userId] = { 
        state: "PLATFORM_SELECTED", 
        platform: platformKey 
      };
      await sendMessageWithRetry(ctx, 
  `✅ ${platform.name} selected.\n\n` +
  `Enter:\n\n` +
  `📱 Phone Number\n` +
  `🔐 Password`,
  Markup.keyboard([[`${EMOJI.BACK} Back`]]).resize().oneTime(false)
);
      return;
    }
  } 
  
  // ============================================
  // BET TYPE BUTTON
  // ============================================
  if (buttonText === `${EMOJI.COLOR} Bet Type`) {
    const currentBetType = userSettings[userId]?.bet_type || "BS";
    const typeText = currentBetType === "COLOR" ? "Color" : "Big/Small";
    
    await sendMessageWithRetry(ctx, 
      `${EMOJI.COLOR} ${STYLE.BOLD('Bet Type Settings')}\n\n` +
      `${EMOJI.INFO} Current: ${STYLE.BOLD(typeText)}\n` +
      `${EMOJI.INFO} Select your preferred betting mode:`, 
      makeBetTypeKeyboard()
    );
    return;
  }

  // ============================================
  // ADMIN PANEL BUTTONS
  // ============================================
  if (isAdmin) {
    console.log(`User is admin, checking admin commands...`);
    
    // ========== KEY SYSTEM BUTTONS ==========
    if (buttonText === "🔑 CREATE KEY") {
      console.log(`Admin pressed CREATE KEY button`);
      userState[userId] = { state: "ADMIN_CREATE_KEY" };
      await sendMessageWithRetry(ctx, "🔑 Enter key duration (1hour, 3days, 15days, 999days):", makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === "🗺️ KEY MAP") {
      console.log(`Admin pressed KEY MAP button`);
      let msg = "🗺️ KEY MAP\n\n";
      if (generatedKeys.length === 0) {
        msg += "No keys generated yet.";
      } else {
        const sortedKeys = [...generatedKeys].sort((a, b) => {
          if (a.used && !b.used) return 1;
          if (!a.used && b.used) return -1;
          return 0;
        });
        
        sortedKeys.forEach((k) => {
          const usedEmoji = k.used ? '👤' : '🔐';
          msg += `${k.key} : ${k.duration} ${usedEmoji}\n`;
        });
      }
      await sendMessageWithRetry(ctx, msg, makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === "🔓 KEY MODE OPEN") {
      console.log(`Admin pressed KEY MODE OPEN button`);
      await saveKeyMode('OPEN');
      await sendMessageWithRetry(ctx, "🔓 KEY MODE OPEN", makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === "🔐 KEY MODE CLOSE") {
      console.log(`Admin pressed KEY MODE CLOSE button`);
      await saveKeyMode('CLOSE');
      await sendMessageWithRetry(ctx, "🔐 KEY MODE CLOSE", makeAdminPanelKeyboard());
      return;
    }
    
    // ========== EXISTING ADMIN BUTTONS ==========
    if (buttonText === `${EMOJI.STATS} User Stats` || buttonText === "User Stats" || buttonText === "📊 User Stats") {
      console.log(`Admin pressed User Stats button`);
      ctx.message.text = "/users";
      await cmdUsersHandler(ctx);
      return;
    }
    
    if (buttonText === `${EMOJI.MENU} Allowed IDs` || buttonText === "Allowed IDs" || buttonText === "📋 Allowed IDs") {
      console.log(`Admin pressed Allowed IDs button`);
      ctx.message.text = "/showid";
      await cmdShowIdHandler(ctx);
      return;
    }
    
    if (buttonText === `${EMOJI.ENABLE} Enable Free` || buttonText === "Enable Free" || buttonText === "🔓 Enable Free") {
      console.log(`Admin pressed Enable Free button`);
      ctx.message.text = "/enable";
      await cmdEnableFreeMode(ctx);
      return;
    }
    
    if (buttonText === `${EMOJI.DISABLE} Disable Free` || buttonText === "Disable Free" || buttonText === "🔒 Disable Free") {
      console.log(`Admin pressed Disable Free button`);
      ctx.message.text = "/disable";
      await cmdDisableFreeMode(ctx);
      return;
    }
    
    if (buttonText === `${EMOJI.ADD} Add User` || buttonText === "Add User" || buttonText === "➕ Add User") {
      console.log(`Admin pressed Add User button`);
      userState[userId] = { state: "ADMIN_ADD_USER" };
      await sendMessageWithRetry(ctx, `${EMOJI.ADD} Enter user ID to add:`, makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === `${EMOJI.REMOVE} Remove User` || buttonText === "Remove User" || buttonText === "➖ Remove User") {
      console.log(`Admin pressed Remove User button`);
      userState[userId] = { state: "ADMIN_REMOVE_USER" };
      await sendMessageWithRetry(ctx, `${EMOJI.REMOVE} Enter user ID to remove:`, makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === `${EMOJI.BROADCAST} Broadcast` || buttonText === "Broadcast" || buttonText === "📢 Broadcast") {
      console.log(`Admin pressed Broadcast button`);
      userState[userId] = { state: "ADMIN_BROADCAST" };
      await sendMessageWithRetry(ctx, `${EMOJI.BROADCAST} Enter broadcast message:`, makeAdminPanelKeyboard());
      return;
    }
    
    if (buttonText === `${EMOJI.CHECK} Check Free Mode` || buttonText === "Check Free Mode" || buttonText === "🔄 Check Free Mode") {
      console.log(`Admin pressed Check Free Mode button`);
      ctx.message.text = "/freemode";
      await cmdCheckFreeMode(ctx);
      return;
    }
    
    if (buttonText === `${EMOJI.MENU} Main Menu` || buttonText === "Main Menu" || buttonText === "🏠 Main Menu") {
      console.log(`Admin pressed Main Menu button`);
      const loggedIn = !!userSessions[userId];
      await sendMessageWithRetry(ctx, `${EMOJI.MENU} Returning to main menu...`, makeMainKeyboard(loggedIn, isAdmin));
      return;
    }
  }

  // ============================================
  // ADMIN PANEL ACCESS
  // ============================================
  if (buttonText === `${EMOJI.ADMIN} Admin Panel` || buttonText === "Admin Panel" || buttonText === "👑 Admin Panel") {
    console.log(`User ${userName} (${userId}) pressed Admin Panel button`);
    if (isAdmin) {
      await sendMessageWithRetry(ctx, `${EMOJI.ADMIN} ${STYLE.BOLD('Admin Panel')}\n\n${EMOJI.INFO} Select an admin action:`, makeAdminPanelKeyboard());
    } else {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Admin only!`, makeMainKeyboard(true, false));
    }
    return;
  }
  
  // ============================================
  // ADMIN STATE HANDLERS
  // ============================================
  if (isAdmin && userState[userId]?.state === "ADMIN_ADD_USER") {
    const userIdToAdd = rawText.trim();
    if (!userIdToAdd.match(/^\d+$/)) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid user ID.`, makeAdminPanelKeyboard());
      return;
    }
    ctx.message.text = `/allow ${userIdToAdd}`;
    await cmdAllowHandler(ctx);
    delete userState[userId];
    return;
  }
  
  if (isAdmin && userState[userId]?.state === "ADMIN_REMOVE_USER") {
    const userIdToRemove = rawText.trim();
    if (!userIdToRemove.match(/^\d+$/)) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid user ID.`, makeAdminPanelKeyboard());
      return;
    }
    ctx.message.text = `/remove ${userIdToRemove}`;
    await cmdRemoveHandler(ctx);
    delete userState[userId];
    return;
  }
  
  if (isAdmin && userState[userId]?.state === "ADMIN_BROADCAST") {
    const messageToSend = rawText.trim();
    if (!messageToSend) {
      await sendMessageWithRetry(ctx, `${EMOJI.INFO} Please provide a message.`, makeAdminPanelKeyboard());
      delete userState[userId];
      return;
    }
    
    try {
      const telegramUserIds = Array.from(activeUsers);
      if (telegramUserIds.length === 0) {
        await sendMessageWithRetry(ctx, `${EMOJI.INFO} No active users.`, makeAdminPanelKeyboard());
        delete userState[userId];
        return;
      }
      
      let successCount = 0;
      const broadcastMessage = `${EMOJI.BROADCAST} ${STYLE.BOLD('Admin Broadcast:')}\n\n${messageToSend}`;
      
      for (const telegramId of telegramUserIds) {
        try {
          await ctx.telegram.sendMessage(telegramId, broadcastMessage, { parse_mode: 'Markdown' });
          successCount++;
        } catch (error) {
          logging.error(`Failed to send message to user ${telegramId}: ${error.message}`);
        }
      }
      
      const resultMessage = `${EMOJI.SUCCESS} Message sent to ${successCount} users`;
      await sendMessageWithRetry(ctx, resultMessage, makeAdminPanelKeyboard());
      logging.info(`Admin broadcast sent to ${successCount}/${telegramUserIds.length} users`);
    } catch (error) {
      logging.error(`Error sending admin broadcast: ${error.message}`);
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Error sending message.`, makeAdminPanelKeyboard());
    }
    
    delete userState[userId];
    return;
  }
  
  // ===== ADMIN CREATE KEY =====
  if (isAdmin && userState[userId]?.state === "ADMIN_CREATE_KEY") {
    const duration = rawText.trim().toLowerCase();
    
    try {
      const keyObject = await createNewKey(duration);
      const expiryDate = new Date(keyObject.expiresAt * 1000).toLocaleString();
      
      await sendMessageWithRetry(ctx, 
        `🔑 Key Created Successfully!\n\n` +
        `Key: ${keyObject.key}\n` +
        `Duration: ${duration}\n` +
        `Expires: ${expiryDate}\n\n` +
        `🗺️ Use Key Map to view all keys.`,
        makeAdminPanelKeyboard()
      );
    } catch (error) {
      await sendMessageWithRetry(ctx, 
        `❌ Error: ${error.message}\n\n` +
        `Use format: 1hour, 3days, 15days, 999days`,
        makeAdminPanelKeyboard()
      );
    }
    
    delete userState[userId];
    return;
  }
  
  // ============================================
  // COMMAND HANDLERS
  // ============================================
  if (isAdmin && rawText.startsWith("/allow ")) { await cmdAllowHandler(ctx); return; }
  if (isAdmin && rawText.startsWith("/remove ")) { await cmdRemoveHandler(ctx); return; }
  if (isAdmin && rawText.startsWith("/send ")) { await cmdSendHandler(ctx); return; } 
  
  // ============================================
  // MAIN MENU BUTTONS
  // ============================================
  if (buttonText === `${EMOJI.INFO} Account Info`) {
    await showUserStats(ctx, userId);
    return;
  }
  
  if (buttonText === `${EMOJI.TARGET} Game Type`) {
    await sendMessageWithRetry(ctx, `${EMOJI.GAME} Select Game Type:`, makeGameTypeKeyboard());
    return;
  }
  
  if (buttonText === `${EMOJI.TARGET} Profit Target`) {
    userState[userId] = { state: "INPUT_PROFIT_TARGET" };
    await sendMessageWithRetry(ctx, `${EMOJI.TARGET} ${STYLE.BOLD('Profit Target Settings')}\n\n${EMOJI.INFO} Please enter your desired profit target amount (in Ks):\n\n${STYLE.CODE('Example: 10000')}`);
    return;
  }
  
  if (buttonText === `${EMOJI.STOP} Stop Loss`) {
    userState[userId] = { state: "INPUT_STOP_LIMIT" };
    await sendMessageWithRetry(ctx, `${EMOJI.STOP} ${STYLE.BOLD('Stop Loss Settings')}\n\n${EMOJI.INFO} Please enter your stop loss limit amount (in Ks):\n\n${STYLE.CODE('Example: 5000')}`);
    return;
  }
  
  if (buttonText === `${EMOJI.LAYER} Entry Layer`) {
    await sendMessageWithRetry(ctx, `${EMOJI.LAYER} ${STYLE.BOLD('Entry Layer Settings')}\n\n${EMOJI.INFO} Select when to start betting:`, makeEntryLayerKeyboard());
    return;
  }
  
  if (buttonText === `${EMOJI.WARNING} Bet SL`) {
    await sendMessageWithRetry(ctx, `${EMOJI.WARNING} ${STYLE.BOLD('Stop Loss Layer Settings')}\n\n${EMOJI.INFO} Select how many consecutive losses before skipping bets:`, makeSLLayerKeyboard());
    return;
  }
  
  if (buttonText === `${EMOJI.BACK} Back`) {
    if (userState[userId]?.state === "PLATFORM_SELECTED") {
      const loggedIn = !!userSessions[userId];
      await sendMessageWithRetry(ctx, `${EMOJI.BACK} Returning to main menu...`, makeMainKeyboard(loggedIn, isAdmin));
      delete userState[userId];
      return;
    }
    
    const isOnPlatformKeyboard = Object.values(PLATFORMS).some(p => 
      buttonText.includes(p.name) || buttonText.includes(p.color)
    );
    
    if (isOnPlatformKeyboard) {
      const loggedIn = !!userSessions[userId];
      await sendMessageWithRetry(ctx, `${EMOJI.BACK} Returning to main menu...`, makeMainKeyboard(loggedIn, isAdmin));
    } else {
      const loggedIn = !!userSessions[userId];
      if (!loggedIn) {
        await sendMessageWithRetry(ctx, 
          `${EMOJI.LOGIN} ${STYLE.BOLD('Select Platform')}\n\n` +
          `${EMOJI.INFO} Choose your lottery platform:`,
          makePlatformKeyboard()
        );
      } else {
        await sendMessageWithRetry(ctx, `${EMOJI.BACK} Returning to main menu...`, makeMainKeyboard(loggedIn, isAdmin));
      }
    }
    
    delete userState[userId];
    return;
  }
  
  if (buttonText === `${EMOJI.RISK} Risk Management`) {
    await sendMessageWithRetry(ctx, `${EMOJI.RISK} ${STYLE.BOLD('Risk Management')}\n\n${EMOJI.INFO} Configure your betting safety settings below:`, makeRiskManagementSubmenu());
    return;
  }
  
  if (buttonText === `${EMOJI.START} Start Bot`) {
    console.log(`[USER_ACTIVITY] User ${userName} (ID: ${userId}) started the bot`);
    
    const settings = userSettings[userId] || {};
    
    if (!settings.bet_sizes) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Please set BET SIZE first!`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    if (settings.strategy === "BS_ORDER" && !settings.pattern) {
      settings.pattern = DEFAULT_BS_ORDER;
      settings.pattern_index = 0;
      await sendMessageWithRetry(ctx, `${EMOJI.INFO} Using default order: ${DEFAULT_BS_ORDER}`, makeMainKeyboard(true, isAdmin));
    }
    
    if (settings.betting_strategy === "D'Alembert" && settings.bet_sizes.length >1) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} D'Alembert requires only ONE bet size.`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    if (settings.running) {
      await sendMessageWithRetry(ctx, `${EMOJI.INFO} Bot is already running!`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    settings.running = true;
    settings.consecutive_errors = 0;
    saveUserSettings();
    
    const entryLayer = settings.layer_limit || 1;
    
    if (entryLayer === 2) {
      settings.entry_layer_state = { waiting_for_lose: true };
    } else if (entryLayer === 3) {
      settings.entry_layer_state = { waiting_for_loses: true, consecutive_loses: 0 };
    }
    
    if (settings.strategy === "TREND_FOLLOW") {
      settings.trend_state = { last_result: null, skip_mode: false };
      const betType = settings.bet_type || "BS";
      if (betType === "COLOR") settings.color_trend_state = { last_result: null };
    }
    
    if (settings.strategy === "ALTERNATE") {
      settings.alternate_state = { last_result: null, skip_mode: false };
    }
    
    if (settings.strategy === "CYBER_SNIPER") {
      settings.cyber_sniper_state = {
        active: false,
        direction: null,
        sequence: [],
        step: 0,
        hit_count: 0,
        got_same_result: false
      };
    }
    if (settings.strategy === "COLOR_SNIPER") {
      settings.color_sniper_state = {
        active: false,
        step: 0,
        hit_count: 0,
        waiting_for_trigger: true
      };
    }
    if (settings.strategy === "TIME_WARP" && !settings.time_warp_pos) {
      settings.time_warp_pos = 8;
    }

    if (["CYBER_SNIPER", "COLOR_SNIPER"].includes(settings.strategy)) {
      settings.sniper_hit_count = 0;
      settings.sniper_loss_count = 0;
      logging.info(`Reset sniper counters for ${settings.strategy}`);
    }

    delete userSkippedBets[userId];
    userShouldSkipNext[userId] = false;
    delete userSLSkipWaitingForWin[userId];
    userWaitingForResult[userId] = false;
    
    bettingWorker(userId, ctx, ctx.telegram);
    return;
  }
  
  if (buttonText === `${EMOJI.STOP} Stop Bot`) {
    console.log(`[USER_ACTIVITY] User ${userName} (ID: ${userId}) stopped the bot`);
    
    const settings = userSettings[userId] || {};
    if (!settings.running) {
      await sendMessageWithRetry(ctx, `${EMOJI.INFO} Bot is not running!`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    userStopInitiated[userId] = true;
    settings.running = false;
    delete userWaitingForResult[userId];
    delete userShouldSkipNext[userId];
    delete userSLSkipWaitingForWin[userId];
    
    saveUserSettings();
    
    if (settings.strategy === "TREND_FOLLOW") {
      delete settings.trend_state;
      delete settings.color_trend_state;
    }
    if (settings.strategy === "ALTERNATE") {
      delete settings.alternate_state;
    }
    
    if (settings.strategy === "CYBER_SNIPER") {
      delete settings.cyber_sniper_state;
    }
    if (settings.strategy === "COLOR_SNIPER") {
      delete settings.color_sniper_state;
    }
    if (settings.strategy === "TIME_WARP") {
      delete settings.time_warp_pos;
    }
    
    let totalProfit = 0;
    let balanceText = "";
    
    if (settings.virtual_mode) {
      totalProfit = (userStats[userId]?.virtual_balance || 0) - (userStats[userId]?.initial_balance || 0);
      balanceText = `${EMOJI.VIRTUAL} Virtual Balance: ${(userStats[userId]?.virtual_balance || 0).toFixed(2)} Ks\n`;
    } else {
      totalProfit = userStats[userId]?.profit || 0;
      try {
        const session = userSessions[userId];
        const finalBalance = await getBalance(session, userId);
        balanceText = `${EMOJI.BALANCE} Final Balance: ${finalBalance?.toFixed(2) || '0.00'} Ks\n`;
      } catch (error) {
        balanceText = `${EMOJI.BALANCE} Final Balance: Unknown\n`;
      }
    }
    
    let profitIndicator = "";
    if (totalProfit > 0) profitIndicator = "+";
    else if (totalProfit < 0) profitIndicator = "-";
    
    delete userStats[userId];
    settings.martin_index = 0;
    settings.dalembert_units =1;
    settings.custom_index =0;
    
    saveUserSettings();
    
    const message = `${EMOJI.STOP} ${STYLE.BOLD('SESSION TERMINATED')}\n${balanceText}${EMOJI.PROFIT} Total Profit: ${profitIndicator}${totalProfit.toFixed(2)} Ks`;
    await sendMessageWithRetry(ctx, message, makeMainKeyboard(true, isAdmin));
    return;
  }
  
  if (buttonText === `${EMOJI.BALANCE} Bet Size`) {
    userState[userId] = { state: "INPUT_BET_SIZES" };
    await sendMessageWithRetry(ctx, `${EMOJI.BALANCE} Enter bet sizes (one per line):\n${STYLE.CODE('100')}\n${STYLE.CODE('200')}\n${STYLE.CODE('500')}`, makeMainKeyboard(true, isAdmin));
    return;
  }
  
  if (buttonText === `${EMOJI.STRATEGY} Strategy`) {
    await sendMessageWithRetry(ctx, `${EMOJI.STRATEGY} Choose strategy:`, makeStrategyKeyboard(userId));
    return;
  }
  
  if (buttonText === `${EMOJI.SETTINGS} Betting Settings`) {
    await sendMessageWithRetry(ctx, `${EMOJI.SETTINGS} Choose Betting Strategy`, makeBettingStrategyKeyboard());
    return;
  }
  
  if (buttonText === `${EMOJI.GAME} Game Mode`) {
    await sendMessageWithRetry(ctx, `${EMOJI.GAME} Select Mode:`, makeModeSelectionKeyboard());
    return;
  }
  
  if (buttonText === `${EMOJI.LOGIN} Login`) {
    await sendMessageWithRetry(ctx, 
      `${EMOJI.LOGIN} ${STYLE.BOLD('Select Platform')}\n\n` +
      `${EMOJI.INFO} Choose your lottery platform:`,
      makePlatformKeyboard()
    );
    return;
  }
  
  if (buttonText === `${EMOJI.LOGOUT} Re-Login`) {
    delete userSessions[userId];
    delete userGameInfo[userId];
    delete userStats[userId];
    delete userLastResults[userId];
    delete userPlatforms[userId];
    
    await sendMessageWithRetry(ctx, 
      `${EMOJI.LOGIN} ${STYLE.BOLD('Select Platform')}\n\n` +
      `${EMOJI.INFO} Choose your lottery platform:`,
      makePlatformKeyboard()
    );
    return;
  }
  
  // ============================================
  // TEXT INPUT HANDLING (STATE BASED)
  // ============================================
  const text = normalizeText(rawText);
  const lines = text.split('\n').map(line => line.trim()).filter(line => line);
  
  if (userState[userId]?.state === "PLATFORM_SELECTED" && lines.length >= 2) {
  const platformKey = userState[userId].platform;
  const platform = PLATFORMS[platformKey];
  const phone = lines[0];
  const password = lines[1];
  
  console.log(`[USER_ACTIVITY] User ${userName} (ID: ${userId}) logging into ${platform.name}`);
  activeUsers.add(userId);
  
  await sendMessageWithRetry(ctx, `${EMOJI.LOADING} Logging into ${platform.name}...`);
  
  userPlatforms[userId] = platformKey;
  
  const { response: res, session } = await loginRequest(phone, password, platformKey);
  
  if (res.code === 0 && session) {
    const userInfo = await getUserInfo(session, userId);
    
    if (userInfo) {
      const gameUserId = userInfo.user_id;
      
      // ===== KEY MODE CHECK =====
      if (keyMode === 'OPEN') {
        if (!checkUserHasValidKey(userId)) {
          await sendMessageWithRetry(ctx, 
            `🔐 Key Required\n\nကျေးဇူးပြု၍ Key ထည့်ပါ သို့မဟုတ် Key ဝယ်ယူပါ။`,
            makeUserKeyModeKeyboard()
          );
          return;
        }
      } else {
        // ===== FREE MODE CHECK =====
        if (!freeModeEnabled && !allowedsixlotteryIds.has(gameUserId)) {
          await sendMessageWithRetry(ctx, 
            `${EMOJI.ERROR} ${STYLE.BOLD('Unauthorized user ID.')}\n\n` +
            `${EMOJI.INFO} Free Mode is currently DISABLED.\n` +
            `${EMOJI.INFO} Please contact @EvilDenom to add your ID:\n` +
            `${STYLE.ITEM(`Your ID: ${STYLE.CODE(gameUserId.toString())}`)}`,
            makeMainKeyboard(false, isAdmin)
          );
          return;
        }
      }
      
      // ===== SAVE SESSION AND USER INFO =====
      userSessions[userId] = session;
      userGameInfo[userId] = userInfo;
      
      // ===== SAVE PHONE AND PASSWORD FOR ADMIN PANEL =====
      userTemp[userId] = { 
        phone: phone,
        password: password,
        platform: platformKey 
      };
      
      // ===== INITIALIZE RESULTS ARRAYS =====
      userAllResults[userId] = [];
      userLastResults[userId] = [];
      
      // ===== GET BALANCE =====
      const balance = await getBalance(session, userId);
      
      // ===== INITIALIZE USER SETTINGS IF NOT EXISTS =====
      if (!userSettings[userId]) {
        userSettings[userId] = {
          platform: platformKey,
          strategy: "TREND_FOLLOW",
          betting_strategy: "Martingale",
          game_type: platformKey === "CKLOTTERY" ? "TRX" : "WINGO", 
          bet_type: "BS",
          martin_index: 0,
          dalembert_units: 1,
          pattern_index: 0,
          running: false,
          consecutive_losses: 0,
          current_layer: 0,
          skip_betting: false,
          sl_layer: null,
          original_martin_index: 0,
          original_dalembert_units: 1,
          original_custom_index: 0,
          custom_index: 0,
          layer_limit: 1,
          virtual_mode: false,
          bs_sb_wait_count: 0,
          bb_ss_wait_count: 0
        };
      } else {
        userSettings[userId].platform = platformKey;
      }
      
      // ===== INITIALIZE USER STATS =====
      if (!userStats[userId]) {
        userStats[userId] = { start_balance: parseFloat(balance || 0), profit: 0.0 };
      }
      
      const balanceDisplay = balance !== null ? balance : 0.0;
      
      // ===== LOGIN SUCCESS MESSAGE =====
      const loginCaption = 
        `🟢✅ LOGIN SUCCESSFUL! 🟢✅\n\n` +
        `🌐 Site: ${platform.name}\n` +
        `👤 User Information:\n` +
        `├─ 🆔 User ID: ${userInfo.user_id}\n` +
        `├─ 📱 Username: ${userInfo.nickname || userInfo.username || 'Unknown'}\n` +
        `├─ 👤 Nickname: ${userInfo.nickname || userInfo.username || 'Unknown'}\n` +
        `├─ 💰 Balance: ${balanceDisplay} Ks\n` +
        `├─ 📅 Login Date: ${userInfo.login_date || new Date().toLocaleString()}\n` +
        `└─ 🔓 Allow Withdraw: ✅ Yes\n\n` +
        `👇 Choose your betting mode:`;
      
      // ===== SEND LOGIN SUCCESS WITH PHOTO =====
      try {
        if (platform.imageUrl) {
          await ctx.replyWithPhoto(platform.imageUrl, {
            caption: loginCaption,
            reply_markup: makeMainKeyboard(true, isAdmin).reply_markup
          });
        } else {
          await sendMessageWithRetry(ctx, loginCaption, makeMainKeyboard(true, isAdmin));
        }
      } catch (error) {
        logging.error(`Failed to send login photo: ${error.message}`);
        await sendMessageWithRetry(ctx, loginCaption, makeMainKeyboard(true, isAdmin));
      }
      
      // ===== SHOW USER STATS IF BET SIZES AND PATTERN ARE SET =====
      if (userSettings[userId].bet_sizes && userSettings[userId].pattern) {
        await showUserStats(ctx, userId);
      }
      
      // ===== SAVE ALL SETTINGS TO FILE =====
      saveUserSettings();
      
    } else {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Login failed: Could not get user info`, makeMainKeyboard(false, isAdmin));
    }
  } else {
    const msg = res.msg || "Login failed";
    await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Login error: ${msg}`, makeMainKeyboard(false, isAdmin));
  }
  
  delete userState[userId];
  delete userTemp[userId];
  return;
}

  const currentState = userState[userId]?.state;
  
  // ===== INPUT VIRTUAL BALANCE =====
  if (currentState === "INPUT_VIRTUAL_BALANCE") {
    const balance = parseFloat(text);
    if (isNaN(balance) || balance <= 0) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid balance amount.`);
      return;
    }
    const settings = userSettings[userId];
    settings.virtual_mode = true;
    settings.virtual_balance = balance;
    
    if (!userStats[userId]) {
      userStats[userId] = {};
    }
    userStats[userId].virtual_balance = balance;
    userStats[userId].initial_balance = balance;
    
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('Virtual Mode:')} ${balance} Ks`, makeMainKeyboard(true, isAdmin));
    delete userState[userId];
    saveUserSettings();
    return;
  }
  
  if (!await checkUserAuthorized(ctx) && text.toLowerCase() !== "login") {
    return;
  }
  
  // ===== INPUT BET SIZES =====
  if (currentState === "INPUT_BET_SIZES") {
    const betSizes = lines.filter(s => s.match(/^\d+$/)).map(Number);
    if (betSizes.length === 0) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} No valid numbers entered.`, makeMainKeyboard(true, userId === ADMIN_ID));
      return;
    }
    
    const settings = userSettings[userId];
    if (settings.betting_strategy === "D'Alembert" && betSizes.length >1) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} D'Alembert requires only ONE bet size.`, makeMainKeyboard(true, userId === ADMIN_ID));
      return;
    }
    
    userSettings[userId].bet_sizes = betSizes;
    userSettings[userId].dalembert_units = 1;
    userSettings[userId].martin_index = 0;
    userSettings[userId].custom_index = 0;
    
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('BET SIZE set:')} ${betSizes.join(',')} Ks`, makeMainKeyboard(true, isAdmin));
    delete userState[userId];
    saveUserSettings();
    return;
    
  } 
  // ===== INPUT BS PATTERN =====
  else if (currentState === "INPUT_BS_PATTERN") {
    const pattern = text.toUpperCase().trim();
    
    if (!pattern) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Pattern cannot be empty.`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    if (!pattern.split('').every(c => c === 'B' || c === 'S')) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Pattern can only contain 'B' and 'S'.`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    if (pattern.length < 3) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Pattern must be at least 3 characters long.`, makeMainKeyboard(true, isAdmin));
      return;
    }
    
    userSettings[userId].pattern = pattern;
    userSettings[userId].pattern_index = 0;
    
    await sendMessageWithRetry(ctx, 
      `${EMOJI.SUCCESS} ${STYLE.BOLD('BS Pattern set:')} ${pattern}\n` +
      `${EMOJI.INFO} Pattern length: ${pattern.length} characters\n` +
      `${EMOJI.INFO} First bet will be: ${pattern[0]}`, 
      makeMainKeyboard(true, isAdmin)
    );
    
    delete userState[userId];
    saveUserSettings();
    return;
    
  } 
  // ===== INPUT PROFIT TARGET =====
  else if (currentState === "INPUT_PROFIT_TARGET") {
    const target = parseFloat(text);
    if (isNaN(target) || target <= 0) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid profit target.`, makeRiskManagementSubmenu());
      return;
    }
    userSettings[userId].target_profit = target;
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('TARGET set:')} ${target} Ks`, makeRiskManagementSubmenu());
    delete userState[userId];
    saveUserSettings();
    return;
    
  } 
  // ===== INPUT STOP LOSS =====
  else if (currentState === "INPUT_STOP_LIMIT") {
    const stopLoss = parseFloat(text);
    if (isNaN(stopLoss) || stopLoss <= 0) {
      await sendMessageWithRetry(ctx, `${EMOJI.ERROR} Invalid stop loss.`, makeRiskManagementSubmenu());
      return;
    }
    userSettings[userId].stop_loss = stopLoss;
    await sendMessageWithRetry(ctx, `${EMOJI.SUCCESS} ${STYLE.BOLD('STOP LOSS set:')} ${stopLoss} Ks`, makeRiskManagementSubmenu());
    delete userState[userId];
    saveUserSettings();
    return;
  }
  
  // ===== 🔥 NEW: INPUT RULEJACK =====
  else if (currentState === "INPUT_RULEJACK") {
    const ruleLines = text.split('\n').map(line => line.trim()).filter(line => line);
    
    const ruleMap = {};
    let hasError = false;

    for (const line of ruleLines) {
      const match = line.match(/^(\d+)\s*[=:]\s*([BS])$/i);
      if (!match) {
        hasError = true;
        await sendMessageWithRetry(ctx, `❌ Invalid format: "${line}"\n\nUse format: 0=B or 1:S`, makeRiskManagementSubmenu());
        return;
      }
      
      const num = parseInt(match[1], 10);
      const val = match[2].toUpperCase();
      
      if (num >= 0 && num <= 9) {
        ruleMap[num] = val;
      } else {
        hasError = true;
        await sendMessageWithRetry(ctx, `❌ Number ${num} is out of range. Use 0-9 only.`, makeRiskManagementSubmenu());
        return;
      }
    }

    if (hasError || Object.keys(ruleMap).length === 0) {
      await sendMessageWithRetry(ctx, `❌ အနည်းဆုံး rule တစ်ခုတော့ထည့်ပေးပါ။\n\nဥပမာ:\n0=B\n1=S`, makeRiskManagementSubmenu());
      return;
    }

    userSettings[userId].rulejack_map = ruleMap;
    userSettings[userId].strategy = "RULEJACK";

    const ruleList = Object.entries(ruleMap)
      .map(([num, bs]) => `${num} → ${bs === 'B' ? 'BIG' : 'SMALL'}`)
      .join('\n');

    await sendMessageWithRetry(ctx, 
      `📟 RULEJACK Saved!\n\n📋 Your Rules:\n${ruleList}`,
      makeRiskManagementSubmenu()
    );

    delete userState[userId];
    return;
  }
  
  // ===== ADMIN CREATE KEY (ထပ်မံစစ်ဆေး) =====
  if (isAdmin && userState[userId]?.state === "ADMIN_CREATE_KEY") {
    const duration = rawText.trim().toLowerCase();
    
    try {
      const keyObject = await createNewKey(duration);
      const expiryDate = new Date(keyObject.expiresAt * 1000).toLocaleString();
      
      await sendMessageWithRetry(ctx, 
        `🔑 Key Created Successfully!\n\n` +
        `Key: ${keyObject.key}\n` +
        `Duration: ${duration}\n` +
        `Expires: ${expiryDate}\n\n` +
        `🗺️ Use Key Map to view all keys.`,
        makeAdminPanelKeyboard()
      );
    } catch (error) {
      await sendMessageWithRetry(ctx, 
        `❌ Error: ${error.message}\n\n` +
        `Use format: 1hour, 3days, 15days, 999days`,
        makeAdminPanelKeyboard()
      );
    }
    
    delete userState[userId];
    return;
  }
  
  // ===== DEFAULT: Unknown command =====
  await sendMessageWithRetry(ctx, 
    `🤔 Command Not Recognized\n\nPlease use the menu buttons below:\n\n👇 Select an option from the menu:`,
    makeMainKeyboard(true, isAdmin)
  );
}



async function showUserStats(ctx, userId) {
  const session = userSessions[userId];
  const userInfo = userGameInfo[userId];
  
  if (!userInfo) {
    await sendMessageWithRetry(ctx, `❌ Failed to get user info. Please login first.`, makeMainKeyboard(!!userSessions[userId], userId === ADMIN_ID));
    return;
  }
  
  const settings = userSettings[userId] || {};
  const betSizes = settings.bet_sizes || [];
  const strategy = settings.strategy || "TREND_FOLLOW";
  const bettingStrategy = settings.betting_strategy || "Martingale";
  const gameType = settings.game_type || "TRX";
  const betType = settings.bet_type || "BS";
  const virtualMode = settings.virtual_mode || false;
  const profitTarget = settings.target_profit;
  const stopLoss = settings.stop_loss;
  const slLayer = settings.sl_layer;
  const layerLimit = settings.layer_limit || 1;
  
  const platformKey = settings.platform || "CKLOTTERY";
  const platform = PLATFORMS[platformKey];
  
  let balance;
  
  if (virtualMode) {
    balance = userStats[userId]?.virtual_balance || settings.virtual_balance || 0;
  } else {
    if (session) {
      balance = await getBalance(session, userId);
    } else {
      balance = userInfo.balance || 0;
    }
  }
  
  let betOrder = "N/A";
  if (strategy === "BS_ORDER") {
    betOrder = settings.pattern || "BS-Order";
  }
  
  let entryLayerDesc = layerLimit === 1 ? "Disabled" : layerLimit === 2 ? "Wait for 1 lose" : "Wait for 2 loses";
  let slStatus = userSLSkipWaitingForWin[userId] ? " (Waiting for Skip Win)" : (settings.consecutive_losses > 0 ? ` (${settings.consecutive_losses}/${slLayer || 0})` : "");
  
  const modeText = virtualMode ? "🖥️ Virtual Mode" : "⚡ Real Mode";
  const betTypeText = betType === "COLOR" ? "Color" : "Big/Small";
  
  // Strategy name mapping
  let strategyDisplay = "";
  switch(strategy) {
    case "TREND_FOLLOW": strategyDisplay = "📊 TREND FOLLOW"; break;
    case "ALTERNATE": strategyDisplay = "🔄 ALTERNATE"; break;
    case "BS_ORDER": strategyDisplay = "🔢 BS ORDER"; break;
    case "CYBER_SNIPER": strategyDisplay = "🤖 CYBER SNIPER"; break;
    case "COLOR_SNIPER": strategyDisplay = "🎯 COLOR SNIPER"; break;
    case "QUANTUM_CALC": strategyDisplay = "🔮 QUANTUM CALC"; break;
    case "TIME_WARP": strategyDisplay = "⏳ TIME WARP"; break;
    default: strategyDisplay = strategy;
  }
  
  // Betting strategy display
  let bettingDisplay = "";
  switch(bettingStrategy) {
    case "Martingale": bettingDisplay = "📈 MARTINGALE"; break;
    case "Anti-Martingale": bettingDisplay = "📉 ANTI-MARTINGALE"; break;
    case "D'Alembert": bettingDisplay = "⚖️ D'ALEMBERT"; break;
    default: bettingDisplay = bettingStrategy;
  }
  
  const infoText = 
    `📊 Bot Configuration & Stats\n\n` +
    
    `👤 User Info:\n` +
    `├─ Site: ${platform.color} ${platform.name}\n` +
    `├─ ID: ${userInfo.user_id || 'N/A'}\n` +
    `├─ Username: ${userInfo.nickname || userInfo.username || 'Unknown'}\n` +
    `├─ Nickname: ${userInfo.nickname || userInfo.username || 'Unknown'}\n` +
    `└─ Balance: ${balance !== null ? balance.toFixed(2) : 'N/A'} Ks\n\n` +
    
    `🎮 Game Settings:\n` +
    `├─ Game Type: ${gameType}\n` +
    `├─ Bet Type: ${betTypeText}\n` +
    `├─ Strategy: ${strategyDisplay}\n` +
    `└─ Betting: ${bettingDisplay}\n\n` +
    
    `💰 Bet Wrager:\n` +
    `└─ ${betSizes.length ? betSizes.join(' - ') : 'Not Set'} Ks\n\n` +
    
    `⚙️ Risk Control:\n` +
    `├─ Entry Layer: ${entryLayerDesc}\n` +
    `├─ SL Layer: ${slLayer ? slLayer + ' Layer' + slStatus : 'Disabled'}\n` +
    `├─ Profit Target: ${profitTarget ? profitTarget + ' Ks' : 'Not Set'}\n` +
    `└─ Stop Loss: ${stopLoss ? stopLoss + ' Ks' : 'Not Set'}\n\n` +
    
    `🎛 Mode:\n` +
    `└─ ${modeText}\n\n` +
    
    `📈 Status:\n` +
    `└─ Bot: ${settings.running ? '🟢 Running' : '🔴 Stopped'}\n\n` +
    
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📱 Bot Version: 1.1\n` +
    `👨‍💻 Developer: @EvilDenom`;
  
  await sendMessageWithRetry(ctx, infoText, makeMainKeyboard(!!userSessions[userId], userId === ADMIN_ID));
}

// ⚙️ Config
const BASE_URL = PLATFORMS["CKLOTTERY"].baseUrl;
const BOT_TOKEN = "8704418298:AAGFtFxVwuVOt_4KUs3DIsfTTbADkpJDTYw";
const ADMIN_ID = 7912925660;
const IGNORE_SSL = true;
const WIN_LOSE_CHECK_INTERVAL = 2;
const MAX_RESULT_WAIT_TIME = 60;
const BALANCE_API_TIMEOUT = 20000;
const BET_API_TIMEOUT = 30000;


function getGameWaitTime(gameType) {
  switch(gameType) {
    case "TRX": return 65000;
    case "WINGO_30S": return 35000;
    case "WINGO": return 65000;
    case "WINGO_1MIN": return 65000;
    case "WINGO_3MIN": return 185000;
    case "WINGO_5MIN": return 305000;
    default: return 65000;
  }
}

function main() {
  loadAllowedUsers();
  loadUserSettings();
  loadFreeModeSetting(); 
  
  // Key system initialization
  (async () => {
    try {
      await loadKeyMode();
      await loadKeyMap();
      await loadUserKeys();
      logging.info("🔑 Key system initialized successfully");
    } catch (error) {
      logging.error(`🔑 Key system initialization error: ${error.message}`);
    }
  })();
  
  setInterval(() => {
    const previousState = freeModeEnabled;
    loadFreeModeSetting();
    if (previousState !== freeModeEnabled) {
      logging.info(`Free Mode state changed: ${previousState ? 'ENABLED' : 'DISABLED'} → ${freeModeEnabled ? 'ENABLED' : 'DISABLED'}`);
    }
  }, 30000);
  
  const bot = new Telegraf(BOT_TOKEN);
  
  bot.start(cmdStartHandler);
  bot.command('allow', cmdAllowHandler);
  bot.command('remove', cmdRemoveHandler);
  bot.command('showid', cmdShowIdHandler);
  bot.command('users', cmdUsersHandler); 
  bot.command('send', cmdSendHandler);
  bot.command('enable', cmdEnableFreeMode);
  bot.command('disable', cmdDisableFreeMode);
  bot.command('freemode', cmdCheckFreeMode);
  
  bot.on('callback_query', callbackQueryHandler);
  bot.on('text', textMessageHandler);
  
  winLoseChecker(bot).catch(error => {
    logging.error(`Win/lose checker failed: ${error.message}`);
  });
  
  bot.launch().then(() => {
    logging.info('🚀 Bot started successfully');
    console.log('✅✅✅ BOT IS RUNNING!');
  }).catch(error => {
    logging.error(`❌ Bot failed to start: ${error.message}`);
  });

  process.on('uncaughtException', (error) => {
    logging.error(`💥 Uncaught Exception: ${error.message}`);
    logging.error(error.stack);
  });
  
  process.on('unhandledRejection', (reason, promise) => {
    logging.error(`⚠️ Unhandled Rejection at: ${promise}, reason: ${reason}`);
  });
  
  process.once('SIGINT', () => {
    saveUserSettings();
    bot.stop('SIGINT');
  });
  
  process.once('SIGTERM', () => {
    saveUserSettings();
    bot.stop('SIGTERM');
  });
}

if (require.main === module) {
  main();
}