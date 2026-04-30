import express from "express";
import fs from "fs";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  InteractionType,
  ModalBuilder,
  Partials,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle
} from "discord.js";
import * as configModule from "./config.js";
import {
  BUDGET_DEFINITIONS,
  BUDGET_KEYS,
  JUS_PURCHASE_ITEMS,
  POLICE_MILITARY_ITEMS,
  POLICE_SECTOR_ADDONS,
  buildBudgetConfirmButtons,
  buildBudgetHomeEmbed,
  buildBudgetLogsButtonRow,
  buildBudgetLogsEmbed,
  buildBudgetMenu,
  buildBudgetPurchaseDmEmbed,
  buildBudgetPurchaseDraftEmbed,
  buildPoliceSectorAddonMenu,
  buildPoliceSectorAddonRemoveMenu,
  buildSinglePurchaseMenu,
  formatBudgetCurrency,
  getBudgetDefinition
} from "./budget-system.js";
import {
  BANK_ACTIONS,
  CAR_ACTIONS,
  CAR_SHOWROOM_PAGE_SIZE,
  CRAFTABLE_WEAPONS,
  CRAFTING_TABLE_LEVELS,
  COLT_ROLE_ID,
  CRAFTING_TABLE_IMAGE_URL,
  DEFAULT_CITIZEN_VEHICLE_PRICE,
  EMERGENCY_VEHICLE_DEPARTMENTS,
  DEFAULT_FREE_VEHICLE_NAMES,
  EMERGENCY_VEHICLE_KEYWORDS,
  GUN2_ACTIONS,
  MDT_ACTIONS,
  M9_REQUIREMENTS,
  RESOURCE_CATALOG,
  RESOURCE_EMBED_IMAGE_URL,
  ROBBERY_REWARDS,
  SALARY_ROLE_DEFINITIONS,
  WEAPON_MARKET_IMAGE_URL
} from "./constants.js";
import { sendAuditLog } from "./audit.js";
import {
  buildApproveRejectButtons,
  buildBalanceEmbed,
  buildBankEmbed,
  buildBankMenu,
  buildCarPurchaseButtons,
  buildCarPurchaseConfirmEmbed,
  buildCarSelectMenu,
  buildCarShowroomButtons,
  buildCarShowroomEmbed,
  buildFineDmEmbed,
  buildFinePaymentConfirmEmbed,
  buildFineSelectMenu,
  buildGun2Buttons,
  buildGun2Embed,
  buildGunButton,
  buildGunEmbed,
  buildGunPurchaseButton,
  buildGunPurchaseEmbed,
  buildInventoryEmbed,
  buildLoanButtons,
  buildLoanEmbed,
  buildHoldRequestButtons,
  buildHoldRequestEmbed,
  buildMdtButtons,
  buildMdtEmbed,
  buildOwnedCarsEmbed,
  buildPinDmEmbed,
  buildPrivateNoticeEmbed,
  buildResourceTransferDmEmbed,
  buildSalaryReceiptDmEmbed,
  buildServiceHoldAppliedEmbed,
  buildServiceHoldDecisionEmbed,
  buildTransferButtons,
  buildTransferConfirmationEmbed,
  buildWeaponBrokenDmEmbed,
  buildWeaponPurchasedDmEmbed
} from "./embeds.js";
import {
  buildAccountInfoEmbedPolished,
  buildBalanceEmbedPolished,
  buildBankEmbedPolished,
  buildBankMenuPolished,
  buildFineDmEmbedPolished,
  buildGun2ButtonsPolished,
  buildGun2EmbedPolished,
  buildGunButtonPolished,
  buildGunEmbedPolished,
  buildGunPurchaseButtonPolished,
  buildGunPurchaseEmbedPolished,
  buildHoldRequestEmbedPolished,
  buildLoanEmbedPolished,
  buildMdtButtonsPolished,
  buildMdtEmbedPolished,
  buildPoliceBankButtonsPolished,
  buildPoliceBankEmbedPolished,
  buildGovernmentDebitDmEmbedPolished,
  buildBankFreezeDmEmbedPolished,
  buildBankUnfreezeDmEmbedPolished,
  buildAssetsSeizedDmEmbedPolished,
  buildAssetsReleasedDmEmbedPolished,
  buildServiceHoldDecisionEmbedPolished,
  buildTransferReceivedDmEmbedPolished,
  buildTransferConfirmationEmbedPolished
} from "./embeds-polish.js";
import {
  extractActiveVehicleEntry,
  fetchActiveVehicles,
  fetchEmergencyCalls,
  fetchKillLogs,
  fetchServerPlayers,
  getPlayerTeamByUsername,
  punishUnauthorizedVehicleUse,
  verifyWeaponOwnership
} from "./erlc.js";
import { buildOwnedCarsCardAttachment } from "./owned-cars-card.js";
import { buildBankBalanceCardAttachment } from "./bank-balance-card.js";
import { buildFinesCardAttachment } from "./fines-card.js";
import * as resourceCardModule from "./resource-card.js";
import {
  addOwnedVehicle,
  applyBudgetTransaction,
  applyWeeklyBudgetAllowances,
  consumeTransfer,
  createFine,
  createHoldRequest,
  createAccount,
  createPendingPin,
  createTransfer,
  allAccounts,
  appendTransaction,
  findAccountByAccountNumber,
  findAccountByName,
  findAccountByRobloxUsername,
  getFine,
  getFinesForUser,
  getBudget,
  getHoldRequest,
  getAccount,
  getPendingPin,
  getVehiclePriceRecord,
  listBudgetTransactions,
  listAllFines,
  listTransactionsForUser,
  listOwnedVehicles,
  listVehicleCatalog,
  removeFine,
  removeAccountByName,
  removeOwnedVehicle,
  registerVehicleName,
  setVehiclePrice,
  updateFine,
  updateHoldRequest,
  updateAccount,
  userOwnsVehicle
} from "./storage/database.js";
const config = configModule.config ?? configModule.default;
const assertConfig = configModule.assertConfig;
const buildResourceInventoryCardAttachment = resourceCardModule.buildResourceInventoryCardAttachment;
const buildResourceRewardCardAttachment = resourceCardModule.buildResourceRewardCardAttachment;

assertConfig();

const POLICE_BANK_LOG_CHANNEL_ID = "1498007229260107936";
const POLICE_BANK_ROLE_ID = "1498009237303988345";
const activeFinesViewMessages = new Map();
const processedRobberyCallIds = new Set();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel]
});

const app = express();
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = Buffer.from(buf);
  }
}));
app.use("/web", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-api-key, x-internal-api-key");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  return next();
});

const CRAFTING_IMAGE_FILE_PATH = "assets/crafting-table-guide.png";
const HAS_CRAFTING_IMAGE_FILE = fs.existsSync(CRAFTING_IMAGE_FILE_PATH);

function getCraftingImageFiles() {
  return HAS_CRAFTING_IMAGE_FILE ? [CRAFTING_IMAGE_FILE_PATH] : [];
}

function applyCraftingImage(embed) {
  if (HAS_CRAFTING_IMAGE_FILE) {
    embed.setImage(CRAFTING_TABLE_IMAGE_URL);
  }

  return embed;
}

function requireAccount(userId) {
  return getAccount(userId);
}

function buildUnpaidFinesSnapshot(targetUserId = null) {
  const fines = (targetUserId
    ? getFinesForUser(targetUserId).filter((fine) => fine.status !== "paid")
    : listAllFines().filter((fine) => fine.status !== "paid"))
    .map((fine) => {
      const fineAccount = fine.targetUserId ? getAccount(fine.targetUserId) : null;
      return {
        ...fine,
        targetName: fineAccount?.name || fine.targetName || "غير معروف"
      };
    });

  return fines;
}

async function buildFinesViewReplyPayload(targetUserId = null) {
  const fines = buildUnpaidFinesSnapshot(targetUserId);
  const member = targetUserId ? await client.users.fetch(targetUserId).catch(() => null) : null;

  if (!fines.length) {
    return {
      content: targetUserId ? "لا توجد مخالفات غير مسددة لهذا الشخص." : "لا توجد مخالفات غير مسددة حاليًا.",
      embeds: [],
      files: []
    };
  }

  const finesCard = await buildFinesCardAttachment(
    fines,
    member?.displayName || member?.username || ""
  );

  return {
    content: "",
    embeds: [
      new EmbedBuilder()
        .setColor(0x23272a)
        .setTitle(targetUserId ? "🚨 عرض مخالفات المواطن" : "🚨 سجل المخالفات غير المسددة")
        .setDescription(targetUserId
          ? `**يعرض هذا التقرير جميع المخالفات غير المسددة الخاصة بـ <@${targetUserId}> بشكل منظم داخل البطاقة.**`
          : "**يعرض هذا التقرير جميع المخالفات غير المسددة الحالية، ويتم حذف أي مخالفة من البطاقة تلقائيًا بعد السداد.**")
        .setImage("attachment://fines-view-card.png")
        .setFooter({ text: "Arab World • سجل المخالفات" })
        .setTimestamp()
    ],
    files: [finesCard]
  };
}

async function refreshActiveFinesViews(changedTargetUserId = null) {
  const entries = [...activeFinesViewMessages.entries()];

  for (const [messageId, view] of entries) {
    if (changedTargetUserId && view.targetUserId && view.targetUserId !== changedTargetUserId) {
      continue;
    }

    const channel = await client.channels.fetch(view.channelId).catch(() => null);
    if (!channel?.isTextBased?.()) {
      activeFinesViewMessages.delete(messageId);
      continue;
    }

    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (!message) {
      activeFinesViewMessages.delete(messageId);
      continue;
    }

    try {
      const payload = await buildFinesViewReplyPayload(view.targetUserId);
      await message.edit(payload);
    } catch (error) {
      console.error("Failed to refresh fines view:", error);
    }
  }
}

function buildBankAccountAuditField(account, label = "🏦 **اسم الحساب البنكي**") {
  return {
    name: label,
    value: `**${account?.name || "غير مسجل"}**`,
    inline: true
  };
}

function normalizeRobberyTypeInput(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) {
    return "";
  }

  const compact = raw
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  if (ROBBERY_REWARDS[compact]) {
    return compact;
  }

  if (compact.includes("atm") || compact.includes("saraf") || compact.includes("alsaraf")) {
    return compact.includes("alsaraf") || compact.includes("saraf")
      ? "alsaraf"
      : "atm";
  }

  if (
    compact.includes("cash") ||
    compact.includes("register") ||
    compact.includes("store") ||
    compact.includes("shop") ||
    compact.includes("gas") ||
    compact.includes("clerk") ||
    compact.includes("supermarket") ||
    compact.includes("market") ||
    compact.includes("grocery") ||
    compact.includes("bodega") ||
    compact.includes("convenience") ||
    compact.includes("cashier")
  ) {
    if (compact.includes("register")) {
      return "cash_register";
    }

    if (compact.includes("gas")) {
      return "gas_station";
    }

    if (compact.includes("shop")) {
      return "shop";
    }

    if (compact.includes("clerk")) {
      return "clerk";
    }

    if (compact.includes("cashier")) {
      return "cash_register";
    }

    return "store";
  }

  return compact;
}

function getRobberyDisplayLabel(robberyType) {
  const normalized = normalizeRobberyTypeInput(robberyType);
  const labels = {
    atm: "سرقة صراف آلي",
    alsaraf: "سرقة صراف",
    store: "سرقة بقالة",
    cash_register: "سرقة كاش ريجستر",
    register: "سرقة كاش ريجستر",
    shop: "سرقة متجر",
    gas_station: "سرقة محطة",
    clerk: "سرقة كاشير"
  };

  return labels[normalized] || robberyType || "سرقة غير معروفة";
}

function buildRobberySuccessDmEmbed({ robberyType, reward, afterBalance, robloxUsername }) {
  return new EmbedBuilder()
    .setColor(0x1f6b45)
    .setTitle("💰 **سرقة ناجحة**")
    .setDescription("**تمت العملية بنجاح وتم تحويل المبلغ إلى حسابك البنكي مباشرة.**")
    .addFields(
      { name: "🧾 **نوع السرقة**", value: `**${getRobberyDisplayLabel(robberyType)}**`, inline: true },
      { name: "💵 **المبلغ المحول**", value: `**${formatCurrency(reward)}**`, inline: true },
      { name: "💳 **رصيدك الحالي**", value: `**${formatCurrency(afterBalance)}**`, inline: true },
      { name: "🎮 **يوزر روبلوكس**", value: `**${robloxUsername || "غير معروف"}**`, inline: true }
    )
    .setFooter({ text: "Arab World • مكافأة السرقة" })
    .setTimestamp();
}

function buildWebsiteCarPurchaseDmEmbed({ account, vehicleName, price, beforeBalance, afterBalance }) {
  return new EmbedBuilder()
    .setColor(0x1f6b45)
    .setTitle("🚗 تم شراء مركبة من الموقع")
    .setDescription("**تمت عملية شراء المركبة بنجاح عبر معرض السيارات المرتبط بحسابك البنكي.**")
    .addFields(
      { name: "👤 **اسم صاحب الحساب**", value: `**${account?.name || "غير معروف"}**`, inline: true },
      { name: "🏦 **رقم الحساب**", value: `**${account?.accountNumber || "غير معروف"}**`, inline: true },
      { name: "🚘 **اسم المركبة**", value: `**${vehicleName || "غير معروف"}**`, inline: false },
      { name: "💵 **سعر المركبة**", value: `**${formatCurrency(price)}**`, inline: true },
      { name: "💳 **الرصيد قبل الشراء**", value: `**${formatCurrency(beforeBalance)}**`, inline: true },
      { name: "💳 **الرصيد بعد الشراء**", value: `**${formatCurrency(afterBalance)}**`, inline: true }
    )
    .setFooter({ text: "Arab World • شراء مركبة من الموقع" })
    .setTimestamp();
}

function buildWebsiteInsufficientFundsDmEmbed({ account, vehicleName, price }) {
  return new EmbedBuilder()
    .setColor(0x8d1111)
    .setTitle("❌ تعذر شراء المركبة من الموقع")
    .setDescription("**محاولة شراء مركبة من الموقع لم تكتمل لأن رصيدك البنكي لا يكفي.**")
    .addFields(
      { name: "🚘 **اسم المركبة**", value: `**${vehicleName || "غير معروف"}**`, inline: false },
      { name: "💵 **السعر المطلوب**", value: `**${formatCurrency(price)}**`, inline: true },
      { name: "💳 **رصيدك الحالي**", value: `**${formatCurrency(account?.balance || 0)}**`, inline: true },
      { name: "🏦 **رقم الحساب**", value: `**${account?.accountNumber || "غير معروف"}**`, inline: true }
    )
    .setFooter({ text: "Arab World • شراء مركبة من الموقع" })
    .setTimestamp();
}

function isAuthorizedInternalRequest(req) {
  const apiKey = String(req.headers["x-api-key"] || req.headers["x-internal-api-key"] || "").trim();
  return Boolean(apiKey) && apiKey === config.internalApiKey;
}

function buildWebsiteAccountSnapshot(account) {
  if (!account) {
    return null;
  }

  return {
    discordUserId: account.discordUserId,
    bankAccountId: account.accountNumber,
    accountNumber: account.accountNumber,
    name: account.name,
    robloxUsername: account.robloxUsername,
    balance: Number(account.balance || 0),
    bankFrozen: Boolean(account.bankFrozen),
    bankFrozenReason: account.bankFrozenReason || null,
    ownedCarsCount: Object.keys(account.cars ?? {}).length
  };
}

async function processWebsiteCarPurchase({
  account,
  vehicleName,
  requestedPrice = null,
  sourceLabel = "website_purchase"
}) {
  const cleanVehicleName = String(vehicleName || "").trim();
  if (!cleanVehicleName) {
    return { ok: false, error: "missing_vehicle_name" };
  }

  if (isAccountBankFrozen(account)) {
    return { ok: false, error: "account_frozen" };
  }

  if (userOwnsVehicle(account.discordUserId, cleanVehicleName)) {
    return { ok: false, error: "vehicle_already_owned" };
  }

  registerVehicleName(cleanVehicleName);
  const offer = getVehicleOffer(cleanVehicleName);
  const fallbackPrice = offer.isFree ? 0 : Number(offer.price || 0);
  const finalPrice = Number.isFinite(Number(requestedPrice)) && Number(requestedPrice) >= 0
    ? Number(requestedPrice)
    : fallbackPrice;

  if (finalPrice < 0) {
    return { ok: false, error: "invalid_price" };
  }

  if (Number(account.balance || 0) < finalPrice) {
    await client.users.fetch(account.discordUserId)
      .then((user) => user.send({ embeds: [buildWebsiteInsufficientFundsDmEmbed({ account, vehicleName: cleanVehicleName, price: finalPrice })] }).catch(() => null))
      .catch(() => null);

    return { ok: false, error: "insufficient_balance", price: finalPrice, account: getAccount(account.discordUserId) };
  }

  const beforeBalance = Number(account.balance || 0);
  const updated = updateAccount(account.discordUserId, (current) => {
    current.balance -= finalPrice;
    return current;
  });

  addOwnedVehicle(account.discordUserId, cleanVehicleName, {
    purchasePrice: finalPrice,
    grantedBy: "website",
    source: sourceLabel
  });

  const afterAccount = getAccount(account.discordUserId);
  appendTransaction({
    discordUserId: account.discordUserId,
    robloxUsername: afterAccount.robloxUsername,
    type: "website_vehicle_purchase",
    amount: finalPrice,
    direction: finalPrice > 0 ? "debit" : "none",
    balanceAfter: afterAccount.balance,
    metadata: {
      vehicleName: cleanVehicleName,
      source: sourceLabel
    }
  });

  await sendAuditLog(client, config.auditChannelId, {
    title: "🌐 **شراء مركبة من الموقع**",
    description: "**تم شراء مركبة عبر الموقع وخصم قيمتها من الرصيد البنكي بنجاح.**",
    fields: [
      { name: "👤 **صاحب الحساب**", value: `**<@${account.discordUserId}>**`, inline: true },
      buildBankAccountAuditField(afterAccount),
      { name: "🎮 **يوزر روبلوكس**", value: `**${afterAccount.robloxUsername || "غير معروف"}**`, inline: true },
      { name: "🚘 **المركبة**", value: `**${cleanVehicleName}**`, inline: true },
      { name: "💵 **السعر**", value: `**${formatCurrency(finalPrice)}**`, inline: true },
      { name: "💳 **الرصيد قبل**", value: `**${formatCurrency(beforeBalance)}**`, inline: true },
      { name: "💳 **الرصيد بعد**", value: `**${formatCurrency(afterAccount.balance)}**`, inline: true }
    ]
  });

  await client.users.fetch(account.discordUserId)
    .then((user) => user.send({ embeds: [buildWebsiteCarPurchaseDmEmbed({
      account: afterAccount,
      vehicleName: cleanVehicleName,
      price: finalPrice,
      beforeBalance,
      afterBalance: afterAccount.balance
    })] }).catch(() => null))
    .catch(() => null);

  return {
    ok: true,
    price: finalPrice,
    vehicleName: cleanVehicleName,
    account: afterAccount
  };
}

async function processRobberyReward({
  robloxUsername,
  robberyType,
  sourceLabel,
  location = "",
  forceSuccess = true
}) {
  const normalizedType = normalizeRobberyTypeInput(robberyType);
  const reward = ROBBERY_REWARDS[normalizedType];
  const account = findAccountByRobloxUsername(robloxUsername);

  if (!forceSuccess) {
    await sendRobberyAttemptLogs({
      robloxUsername,
      robberyType: normalizedType,
      success: false,
      account,
      location,
      sourceLabel,
      reason: account ? "" : "لا يوجد حساب بنكي مربوط بهذا اليوزر"
    });
    return { ok: true, success: false, robberyType: normalizedType };
  }

  if (!reward) {
    await sendRobberyAttemptLogs({
      robloxUsername,
      robberyType: normalizedType,
      success: true,
      account,
      location,
      sourceLabel,
      reason: "نوع السرقة غير مدعوم داخل المكافآت الحالية"
    });
    return { ok: false, error: "unsupported_robbery_type" };
  }

  if (!account) {
    await sendRobberyAttemptLogs({
      robloxUsername,
      robberyType: normalizedType,
      success: true,
      reward,
      location,
      sourceLabel,
      reason: "نجحت السرقة لكن لا يوجد حساب بنكي مربوط بهذا اليوزر"
    });
    return { ok: false, error: "account_not_found" };
  }

  const updated = updateAccount(account.discordUserId, (current) => {
    current.balance += reward;
    return current;
  });

  appendTransaction({
    discordUserId: account.discordUserId,
    robloxUsername,
    type: "robbery_reward",
    amount: reward,
    direction: "credit",
    balanceAfter: updated.balance,
    metadata: {
      robberyType: normalizedType,
      source: sourceLabel,
      location
    }
  });

  await sendRobberyAttemptLogs({
    robloxUsername,
    robberyType: normalizedType,
    success: true,
    reward,
    account,
    updatedAccount: updated,
    location,
    sourceLabel
  });

  await client.users.fetch(account.discordUserId).then((user) => user.send({
    embeds: [
      buildRobberySuccessDmEmbed({
        robberyType: normalizedType,
        reward,
        afterBalance: updated.balance,
        robloxUsername
      })
    ]
  }).catch(() => null)).catch(() => null);

  return {
    ok: true,
    success: true,
    robberyType: normalizedType,
    reward,
    balance: updated.balance,
    account,
    updated
  };
}

async function pollEmergencyCallsForRobberies() {
  const calls = await fetchEmergencyCalls();

  for (const call of calls) {
    const parsed = extractRobberyTypeAndUsernameFromCall(call);
    if (!parsed?.robloxUsername || !parsed.robberyType) {
      continue;
    }

    const uniqueCallId = `${call.CallNumber ?? call.callNumber ?? "unknown"}|${call.StartedAt ?? call.startedAt ?? "unknown"}|${parsed.robloxUsername}|${parsed.robberyType}`;
    if (processedRobberyCallIds.has(uniqueCallId)) {
      continue;
    }

    processedRobberyCallIds.add(uniqueCallId);
    if (processedRobberyCallIds.size > 1000) {
      const oldest = processedRobberyCallIds.values().next().value;
      processedRobberyCallIds.delete(oldest);
    }

    await processRobberyReward({
      robloxUsername: parsed.robloxUsername,
      robberyType: parsed.robberyType,
      sourceLabel: "emergency_call",
      location: parsed.location || parsed.description || "",
      forceSuccess: true
    });
  }
}

function extractRobberyEventPayload(body = {}) {
  const robloxUsername = firstString(
    body.robloxUsername,
    body.robloxUser,
    body.username,
    body.user,
    body.player,
    body.playerName,
    body.ownerUsername
  );

  const robberyType = firstString(
    body.robberyType,
    body.type,
    body.robbery,
    body.location,
    body.target,
    body.storeType,
    body.registerType,
    body.place
  );

  const successRaw = body.success ?? body.succeeded ?? body.isSuccess ?? body.result;
  const normalizedSuccess = typeof successRaw === "boolean"
    ? successRaw
    : String(successRaw || "").trim().toLowerCase();

  const success = typeof normalizedSuccess === "boolean"
    ? normalizedSuccess
    : ["true", "success", "successful", "passed", "win", "won"].includes(normalizedSuccess);

  return {
    robloxUsername,
    robberyType,
    success
  };
}

function extractRobberyTypeAndUsernameFromCall(call = {}) {
  const description = firstString(call.Description, call.description, call.Message, call.message);
  const location = firstString(call.PositionDescriptor, call.positionDescriptor, call.Location, call.location);
  const combined = `${description} ${location}`.trim();
  const lower = combined.toLowerCase();

  const robberyPatterns = [
    { key: "atm", regex: /atm robbery by ([a-z0-9_]+)/i },
    { key: "store", regex: /store robbery by ([a-z0-9_]+)/i },
    { key: "cash_register", regex: /cash register robbery by ([a-z0-9_]+)/i },
    { key: "gas_station", regex: /gas station robbery by ([a-z0-9_]+)/i },
    { key: "shop", regex: /shop robbery by ([a-z0-9_]+)/i },
    { key: "clerk", regex: /clerk robbery by ([a-z0-9_]+)/i }
  ];

  for (const pattern of robberyPatterns) {
    const match = description.match(pattern.regex);
    if (match?.[1]) {
      return {
        robberyType: pattern.key,
        robloxUsername: match[1].trim(),
        description,
        location
      };
    }
  }

  if (!lower.includes("robbery")) {
    return null;
  }

  const usernameMatch = description.match(/\bby\s+([a-z0-9_]+)/i);
  return {
    robberyType: normalizeRobberyTypeInput(description || location),
    robloxUsername: usernameMatch?.[1]?.trim() || "",
    description,
    location
  };
}

function resourceRequirementsText() {
  return Object.entries(M9_REQUIREMENTS.resources)
    .filter(([, amount]) => Number(amount) > 0)
    .map(([key, amount]) => `**${RESOURCE_CATALOG[key].label}: ${amount}**`)
    .join("\n");
}

function getCraftingWeaponsForLevel(levelKey) {
  return Object.values(CRAFTABLE_WEAPONS).filter((weapon) => {
    const allowedLevels = Array.isArray(weapon.levels) ? weapon.levels : ["level1"];
    return allowedLevels.includes(levelKey);
  });
}

function extractWeaponEventPayload(body = {}) {
  const robloxUsername = body.robloxUsername
    || body.robloxUser
    || body.username
    || body.user
    || body.player
    || body.playerName;

  const weaponCode = body.weaponCode
    || body.weapon
    || body.item
    || body.itemName
    || body.tool
    || "M9";

  return {
    robloxUsername: String(robloxUsername || "").trim(),
    weaponCode: String(weaponCode || "").trim().toUpperCase()
  };
}

function normalizeWeaponCode(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

  if (!normalized) {
    return "";
  }

  if (normalized === "M9" || normalized.includes("M9")) {
    return "M9";
  }

  return normalized;
}

function normalizeKillLogWeapon(value) {
  const normalized = normalizeWeaponCode(value);
  if (normalized.includes("M9")) {
    return "M9";
  }
  return normalized;
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return "";
}

function extractNestedString(value) {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (!value || typeof value !== "object") {
    return "";
  }

  return firstString(
    value.username,
    value.userName,
    value.name,
    value.player,
    value.playerName,
    value.displayName,
    value.weapon,
    value.weaponName,
    value.item,
    value.Killer,
    value.Killed,
    value.Weapon
  );
}

function extractRobloxName(value) {
  const raw = firstString(value);
  if (!raw) {
    return "";
  }

  const [username] = raw.split(":");
  return String(username || "").trim();
}

function extractKillLogEntry(entry = {}) {
  const weapon = normalizeKillLogWeapon(firstString(
    entry.weapon,
    entry.weaponName,
    entry.Weapon,
    entry.WeaponName,
    entry.gun,
    entry.firearm,
    entry.tool,
    entry.item,
    entry.killedBy,
    entry.cause,
    extractNestedString(entry.weaponData),
    extractNestedString(entry.killWeapon),
    extractNestedString(entry.weapon),
    extractNestedString(entry.Weapon)
  ));

  const killerUsername = extractRobloxName(firstString(
    entry.killerUsername,
    entry.killer,
    entry.Killer,
    entry.attacker,
    entry.attackerUsername,
    entry.murderer,
    entry.player,
    entry.playerName,
    entry.username,
    entry.user,
    extractNestedString(entry.killerData),
    extractNestedString(entry.attackerData),
    extractNestedString(entry.Killer)
  ));

  const victimUsername = extractRobloxName(firstString(
    entry.victimUsername,
    entry.victim,
    entry.Killed,
    entry.killed,
    entry.target,
    entry.targetUsername,
    extractNestedString(entry.victimData),
    extractNestedString(entry.targetData),
    extractNestedString(entry.Killed)
  ));

  const timestamp = firstString(
    entry.timestamp,
    String(entry.Timestamp || ""),
    entry.time,
    entry.createdAt,
    entry.date
  );

  const id = firstString(
    String(entry.id || ""),
    String(entry.logId || ""),
    String(entry._id || "")
  ) || `${timestamp}|${killerUsername}|${victimUsername}|${weapon}`;

  return {
    id,
    killerUsername,
    victimUsername,
    weapon
  };
}

const processedKillLogIds = new Set();
let hasKillLogWarmupCompleted = !config.erlcKillLogsSkipWarmup;

function rememberProcessedKillLog(id) {
  processedKillLogIds.add(id);
  if (processedKillLogIds.size > 1000) {
    const oldest = processedKillLogIds.values().next().value;
    processedKillLogIds.delete(oldest);
  }
}

function formatWeaponEnforcementReason(reason) {
  if (reason === "police_exempt") {
    return "اللاعب ضمن رتب الشرطة المستثناة من العقوبة";
  }

  if (reason === "police_team_exempt") {
    return "اللاعب داخل تيم الشرطة في الماب وتم تخطي العقوبة";
  }

  if (reason === "custom_role_exempt") {
    return "اللاعب يحمل رتبة مستثناة من عقوبة السلاح";
  }

  if (reason === "role_missing") {
    return "اللاعب موجود لكن لا يملك رتبة السلاح المطلوبة";
  }

  if (reason === "member_not_found") {
    return "تعذر العثور على اللاعب داخل سيرفر الدسكورد";
  }

  return reason || "allowed";
}

async function sendWeaponEnforcementAudit({
  sourceLabel,
  robloxUsername,
  weaponCode = "M9",
  result,
  victimUsername = ""
}) {
  const punished = !result.allowed;

  await sendAuditLog(client, config.auditChannelId, {
    title: punished ? "🚔 **تم تنفيذ عقوبة سلاح**" : "🛡️ **تم السماح باستخدام السلاح**",
    description: punished
      ? "**تم التحقق من اللاعب وثبت أنه غير مخول بحمل السلاح، لذلك تم تنفيذ `:pm` و `:jail` تلقائيًا.**"
      : "**تم التحقق من اللاعب وثبت أنه مخول بحمل السلاح، لذلك لم تُنفذ أي عقوبة.**",
    color: punished ? 0x8d1111 : 0x1f6b45,
    fields: [
      { name: "🎮 **اسم اللاعب**", value: `**${robloxUsername || "غير معروف"}**`, inline: true },
      { name: "🔫 **السلاح**", value: `**${weaponCode}**`, inline: true },
      { name: "📡 **المصدر**", value: `**${sourceLabel}**`, inline: true },
      { name: "👤 **عضو الدسكورد**", value: `**${result.memberId ? `<@${result.memberId}>` : "غير معروف"}**`, inline: true },
      { name: "☠️ **الطرف الآخر**", value: `**${victimUsername || "غير معروف"}**`, inline: true },
      { name: "🧾 **السبب**", value: `**${formatWeaponEnforcementReason(result.reason)}**`, inline: false }
    ]
  });
}

async function runWeaponCheckForDiscordId({ discordId, sourceLabel = "discord_id_api" }) {
  const guild = await client.guilds.fetch(config.guildId);
  const member = await guild.members.fetch(discordId).catch(() => null);

  if (!member) {
    await sendAuditLog(client, config.auditChannelId, {
      title: "🚨 **فحص سلاح عبر Discord ID**",
      description: "**تم طلب فحص سلاح لكن العضو غير موجود داخل السيرفر.**",
      fields: [
        { name: "🆔 **Discord ID**", value: `**${discordId}**`, inline: true },
        { name: "📌 **المصدر**", value: `**${sourceLabel}**`, inline: true },
        { name: "📌 **النتيجة**", value: "**member_not_found**", inline: true }
      ]
    });

    return {
      allowed: false,
      inServer: false,
      hasRole: false,
      reason: "member_not_found"
    };
  }

  const hasRole = member.roles.cache.has(config.m9RoleId);

  await sendAuditLog(client, config.auditChannelId, {
    title: hasRole ? "🛡️ **فحص سلاح عبر Discord ID ناجح**" : "🚨 **فحص سلاح عبر Discord ID مرفوض**",
    description: hasRole
      ? "**تم فحص العضو عبر Discord ID وظهر أنه يملك رتبة السلاح.**"
      : "**تم فحص العضو عبر Discord ID وظهر أنه لا يملك رتبة السلاح المطلوبة.**",
    fields: [
      { name: "👤 **العضو**", value: `**<@${member.id}>**`, inline: true },
      { name: "🆔 **Discord ID**", value: `**${discordId}**`, inline: true },
      { name: "📌 **المصدر**", value: `**${sourceLabel}**`, inline: true }
    ]
  });

  return {
    allowed: hasRole,
    inServer: true,
    hasRole,
    discordId: member.id,
    reason: hasRole ? "role_present" : "role_missing"
  };
}

function getRandomWeaponExpiryDate() {
  const days = 2 + Math.floor(Math.random() * 3);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

async function processExpiredWeapons() {
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) {
    return;
  }

  const accounts = Object.values(allAccounts());
  const now = Date.now();
  const trackedWeapons = [
    { key: "m9", roleId: config.m9RoleId, label: "M9" },
    { key: "colt", roleId: COLT_ROLE_ID, label: "Colt" }
  ];

  for (const account of accounts) {
    for (const trackedWeapon of trackedWeapons) {
      const weaponState = account.weapons?.[trackedWeapon.key];
      if (!weaponState?.expiresAt || weaponState.brokenAt) {
        continue;
      }

      if (new Date(weaponState.expiresAt).getTime() > now) {
        continue;
      }

      updateAccount(account.discordUserId, (current) => {
        current.weapons ??= {};
        current.weapons[trackedWeapon.key] = {
          ...current.weapons[trackedWeapon.key],
          brokenAt: new Date().toISOString(),
          active: false
        };
        return current;
      });

      const member = await guild.members.fetch(account.discordUserId).catch(() => null);
      await member?.roles.remove(trackedWeapon.roleId).catch(() => null);
      await member?.send({ embeds: [buildWeaponBrokenDmEmbed()] }).catch(() => null);

      await sendAuditLog(client, config.auditChannelId, {
        title: `🧨 **انكسار سلاح ${trackedWeapon.label}**`,
        description: "**انتهت صلاحية السلاح وتمت إزالة رتبته من العضو.**",
        fields: [
          { name: "👤 **العضو**", value: `**<@${account.discordUserId}>**`, inline: true },
          { name: "🎮 **يوزر روبلوكس**", value: `**${account.robloxUsername || "غير مسجل"}**`, inline: true }
        ]
      });
    }
  }
}

async function pollKillLogs() {
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) {
    return;
  }

  const logs = await fetchKillLogs();
  const serverPlayers = await fetchServerPlayers().catch(() => []);
  if (config.debugKillLogs) {
    console.log(`[KILLLOG POLL] Received ${logs.length} entries`);
  }

  for (const entry of logs) {
    const parsed = extractKillLogEntry(entry);
    if (config.debugKillLogs) {
      console.log("[KILLLOG PARSED]", JSON.stringify(parsed));
    }

    if (!parsed.id || processedKillLogIds.has(parsed.id)) {
      if (config.debugKillLogs) {
        console.log("[KILLLOG SKIP] Duplicate or missing id:", parsed.id);
      }
      continue;
    }

    rememberProcessedKillLog(parsed.id);

    if (!hasKillLogWarmupCompleted) {
      if (config.debugKillLogs) {
        console.log("[KILLLOG WARMUP] Skipping old entry:", parsed.id);
      }
      continue;
    }

    if (!parsed.killerUsername) {
      if (config.debugKillLogs) {
        console.log("[KILLLOG SKIP] Killer missing:", JSON.stringify(parsed));
      }
      continue;
    }

    const killerTeam = getPlayerTeamByUsername(serverPlayers, parsed.killerUsername);
    if (isPoliceTeam(killerTeam)) {
      const result = {
        allowed: true,
        reason: "police_team_exempt",
        killerTeam
      };

      await sendWeaponEnforcementAudit({
        sourceLabel: "kill_logs",
        robloxUsername: parsed.killerUsername,
        weaponCode: parsed.weapon,
        victimUsername: parsed.victimUsername,
        result
      });
      continue;
    }

    const result = await verifyWeaponOwnership({
      guild,
      robloxUsername: parsed.killerUsername,
      weaponRoleId: config.m9RoleId,
      memberPrefix: config.guildMemberPrefix
    });

    if (config.debugKillLogs) {
      console.log("[KILLLOG RESULT]", JSON.stringify({
        killerUsername: parsed.killerUsername,
        victimUsername: parsed.victimUsername,
        weapon: parsed.weapon,
        result
      }));
    }

    await sendWeaponEnforcementAudit({
      sourceLabel: "kill_logs",
      robloxUsername: parsed.killerUsername,
      weaponCode: parsed.weapon,
      victimUsername: parsed.victimUsername,
      result
    });
  }

  hasKillLogWarmupCompleted = true;
}

async function sendVehicleEnforcementAudit({ ownerUsername, vehicleName, allowed, reason }) {
  await sendAuditLog(client, config.auditChannelId, {
    title: allowed ? "🚘 **مركبة مسموح بها**" : "🚓 **تم تنفيذ عقوبة مركبة**",
    description: allowed
      ? "**تم فحص المركبة وصاحبها وتأكد النظام أنها مسجلة أو مجانية.**"
      : "**تم العثور على مركبة غير مملوكة لصاحبها، وتم تنفيذ السجن والتنبيه الخاص.**",
    color: allowed ? 0x1f6b45 : 0x8d1111,
    fields: [
      { name: "🎮 **صاحب المركبة**", value: `**${ownerUsername || "غير معروف"}**`, inline: true },
      { name: "🚗 **اسم المركبة**", value: `**${vehicleName || "غير معروف"}**`, inline: true },
      { name: "🧾 **النتيجة**", value: `**${reason}**`, inline: false }
    ]
  });
}

async function pollActiveVehicles() {
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) {
    return;
  }

  const activeVehicles = await fetchActiveVehicles();
  const serverPlayers = await fetchServerPlayers().catch((error) => {
    console.error("Failed to fetch ER:LC players:", error);
    return [];
  });

  for (const entry of activeVehicles) {
    const parsed = extractActiveVehicleEntry(entry);
    const ownerUsername = parsed.ownerUsername;
    const ownerTeam = getPlayerTeamByUsername(serverPlayers, ownerUsername) || parsed.department;

    if (!parsed.vehicleName || !ownerUsername) {
      continue;
    }

    if (shouldSkipVehiclePunishment(parsed.vehicleName, ownerTeam)) {
      continue;
    }

    if (!isCitizenTeam(ownerTeam)) {
      continue;
    }

    registerVehicleName(parsed.vehicleName);

    const uniqueKey = `${parsed.id}|${normalizeVehicleName(parsed.vehicleName)}|${normalizeVehicleName(ownerUsername)}`;
    const lastHandledAt = processedVehicleIds.get(uniqueKey) || 0;
    if (Date.now() - lastHandledAt < 30 * 1000) {
      continue;
    }

    if (isFreeVehicleName(parsed.vehicleName, ownerTeam)) {
      processedVehicleIds.set(uniqueKey, Date.now());
      continue;
    }

    const linkedAccount = findAccountByRobloxUsername(ownerUsername);
    const ownsVehicle = linkedAccount?.discordUserId
      ? userOwnsVehicle(linkedAccount.discordUserId, parsed.vehicleName)
      : false;

    if (ownsVehicle) {
      processedVehicleIds.set(uniqueKey, Date.now());
      continue;
    }

    await punishUnauthorizedVehicleUse(ownerUsername);
    processedVehicleIds.set(uniqueKey, Date.now());
    await sendVehicleEnforcementAudit({
      ownerUsername,
      vehicleName: parsed.vehicleName,
      allowed: false,
      reason: linkedAccount ? "المركبة غير موجودة ضمن ممتلكاته" : "لا يوجد حساب بنكي أو ملكية مسجلة"
    });
  }

  if (processedVehicleIds.size > 1000) {
    const now = Date.now();
    for (const [key, timestamp] of processedVehicleIds.entries()) {
      if (now - timestamp > 10 * 60 * 1000) {
        processedVehicleIds.delete(key);
      }
    }
  }
}

function createAccountModal() {
  return new ModalBuilder()
    .setCustomId("modal_create_bank_account")
    .setTitle("إنشاء حساب بنكي")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_name")
          .setLabel("اسمك الكامل")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_age")
          .setLabel("عمرك")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_country")
          .setLabel("بلدك")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_roblox_username")
          .setLabel("اسمك في روبلوكس")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_info")
          .setLabel("معلوماتك الشخصية")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
      )
    );
}

function createPinModal() {
  return new ModalBuilder()
    .setCustomId("modal_confirm_bank_pin")
    .setTitle("إدخال الرقم السري")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("bank_pin")
          .setLabel("اكتب الرقم السري الذي وصلك بالخاص")
          .setStyle(TextInputStyle.Short)
          .setMinLength(4)
          .setMaxLength(4)
          .setRequired(true)
      )
    );
}

function createTransferModal() {
  return new ModalBuilder()
    .setCustomId("modal_bank_transfer")
    .setTitle("تحويل رصيد")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("target_user")
          .setLabel("ايديه دسكورد أو منشن الشخص")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("transfer_amount")
          .setLabel("المبلغ")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

function createLoanModal(accountNumber = "") {
  return new ModalBuilder()
    .setCustomId("modal_bank_loan")
    .setTitle("طلب قرض")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("loan_name")
          .setLabel("اسمك")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("loan_account_number")
          .setLabel("رقم الحساب البنكي")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setValue(accountNumber)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("loan_amount")
          .setLabel("مبلغ القرض")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

function createResourceModal(resourceKey) {
  return new ModalBuilder()
    .setCustomId(`modal_buy_resource:${resourceKey}`)
    .setTitle(`شراء ${RESOURCE_CATALOG[resourceKey].label}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("resource_quantity")
          .setLabel("الكمية المطلوبة")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

function createLoanReasonModal(loanId) {
  return new ModalBuilder()
    .setCustomId(`modal_loan_reason:${loanId}`)
    .setTitle("سبب رفض القرض")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("loan_reject_reason")
          .setLabel("اكتب سبب الرفض")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
      )
    );
}

async function sendBankHome(interaction) {
  await interaction.reply({
    embeds: [buildBankEmbedPolished()],
    components: [buildBankMenuPolished()],
    ephemeral: false
  });
}

async function sendPoliceBankHome(interaction) {
  await interaction.reply({
    embeds: [buildPoliceBankEmbedPolished()],
    components: buildPoliceBankButtonsPolished(),
    ephemeral: false
  });
}

async function sendGunHome(interaction) {
  await interaction.reply({
    embeds: [buildGunEmbedPolished()],
    components: [buildGunButtonPolished()],
    ephemeral: false
  });
}

async function sendGun2Home(interaction) {
  await interaction.reply({
    embeds: [buildGun2EmbedPolished()],
    components: buildGun2ButtonsPolished(),
    ephemeral: false
  });
}

async function sendResourcesHome(interaction) {
  const account = requireAccount(interaction.user.id);
  if (!account) {
    await interaction.reply({ content: "لا يوجد لديك حساب بنكي لاستخدام مركز الموارد.", ephemeral: true });
    return;
  }

  await interaction.reply({
    embeds: [buildResourcesHomeEmbed(account)],
    components: [createResourcesMainMenu()],
    ephemeral: false
  });
}

async function sendMdtHome(interaction) {
  await interaction.reply({
    embeds: [buildMdtEmbedPolished()],
    components: [buildMdtButtonsPolished()],
    ephemeral: false
  });
}

function createFineModal() {
  return new ModalBuilder()
    .setCustomId("modal_mdt_add_fine")
    .setTitle("إضافة مخالفة")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("officer_name").setLabel("اسم العسكري").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("اسم أو ايدي دسكورد للمخالف").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("fine_reason").setLabel("سبب المخالفة").setStyle(TextInputStyle.Paragraph).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("fine_type").setLabel("نوع المخالفة").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("fine_amount").setLabel("مبلغ المخالفة (أرقام فقط)").setStyle(TextInputStyle.Short).setRequired(true))
    );
}

function createResourceTransferModal() {
  return new ModalBuilder()
    .setCustomId("modal_transfer_resource")
    .setTitle("تحويل موارد")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("target_user")
          .setLabel("ايدي أو منشن أو الاسم البنكي")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("resource_key")
          .setLabel("اسم المورد أو الكود")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("resource_quantity")
          .setLabel("الكمية")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

function createPayFineModal() {
  return new ModalBuilder()
    .setCustomId("modal_bank_pay_fine")
    .setTitle("سداد المخالفات")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId("fine_id").setLabel("رقم المخالفة").setStyle(TextInputStyle.Short).setRequired(true)
      )
    );
}

function createRemoveHoldRequestModal() {
  return new ModalBuilder()
    .setCustomId("modal_remove_hold_request")
    .setTitle("رفع إيقاف الخدمات")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("request_name").setLabel("اسمك").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("request_fine_count").setLabel("عدد مخالفاتك").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("request_paid_status").setLabel("هل سددتها؟").setStyle(TextInputStyle.Short).setRequired(true))
    );
}

function createApplyHoldModal() {
  return new ModalBuilder()
    .setCustomId("modal_apply_hold")
    .setTitle("إيقاف خدمات")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("hold_target").setLabel("اسم الشخص أو ايدي الدسكورد").setStyle(TextInputStyle.Short).setRequired(true))
    );
}

function createAdminRemoveHoldModal() {
  return new ModalBuilder()
    .setCustomId("modal_admin_remove_hold")
    .setTitle("رفع إيقاف الخدمات")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("hold_target").setLabel("اسم الشخص أو ايدي الدسكورد").setStyle(TextInputStyle.Short).setRequired(true))
    );
}

function createPoliceBankWithdrawModal() {
  return new ModalBuilder()
    .setCustomId("modal_police_bank_withdraw")
    .setTitle("سحب مال شخص")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("ايدي الشخص أو اسمه البنكي").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("amount").setLabel("المبلغ").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("السبب").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function createPoliceBankFreezeModal() {
  return new ModalBuilder()
    .setCustomId("modal_police_bank_freeze")
    .setTitle("تجميد حساب بنكي")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("ايدي الشخص أو اسمه البنكي").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("سبب التجميد").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function createPoliceBankUnfreezeModal() {
  return new ModalBuilder()
    .setCustomId("modal_police_bank_unfreeze")
    .setTitle("رفع تجميد حساب")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("ايدي الشخص أو اسمه البنكي").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("ملاحظة الرفع").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function createPoliceBankSeizeAssetsModal() {
  return new ModalBuilder()
    .setCustomId("modal_police_bank_seize_assets")
    .setTitle("حجز ممتلكات")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("ايدي الشخص أو اسمه البنكي").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("سبب الحجز").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function createPoliceBankReleaseAssetsModal() {
  return new ModalBuilder()
    .setCustomId("modal_police_bank_release_assets")
    .setTitle("رفع حجز ممتلكات")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target_user").setLabel("ايدي الشخص أو اسمه البنكي").setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("ملاحظة الرفع").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function createRemoveFineLookupModal() {
  return new ModalBuilder()
    .setCustomId("modal_remove_fine_lookup")
    .setTitle("إزالة مخالفة")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("fine_lookup_target").setLabel("اسم الشخص أو ايدي الدسكورد").setStyle(TextInputStyle.Short).setRequired(true))
    );
}

function createHoldReasonModal(requestId) {
  return new ModalBuilder()
    .setCustomId(`modal_hold_reason:${requestId}`)
    .setTitle("سبب رفض رفع الإيقاف")
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("hold_reject_reason").setLabel("اكتب سبب الرفض").setStyle(TextInputStyle.Paragraph).setRequired(true))
    );
}

function parseUserInput(raw) {
  return String(raw || "").replace(/[<@!>]/g, "").trim();
}

function normalizeLooseName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function removeGuildMemberPrefix(value, prefix = config.guildMemberPrefix) {
  const normalizedValue = normalizeLooseName(value);
  const normalizedPrefix = normalizeLooseName(prefix);

  if (normalizedPrefix && normalizedValue.startsWith(normalizedPrefix)) {
    return normalizeLooseName(normalizedValue.slice(normalizedPrefix.length));
  }

  return normalizedValue;
}

function parseWholeNumberInput(raw) {
  const arabicDigits = {
    "٠": "0",
    "١": "1",
    "٢": "2",
    "٣": "3",
    "٤": "4",
    "٥": "5",
    "٦": "6",
    "٧": "7",
    "٨": "8",
    "٩": "9"
  };

  const normalized = String(raw || "")
    .trim()
    .replace(/[٠-٩]/g, (digit) => arabicDigits[digit] || digit)
    .replace(/[,\s]/g, "");

  if (!/^\d+$/.test(normalized)) {
    return Number.NaN;
  }

  return Number(normalized);
}

async function resolveUser(raw) {
  const userId = parseUserInput(raw);
  const direct = await client.users.fetch(userId).catch(() => null);
  if (direct) {
    return direct;
  }

  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) {
    return null;
  }

  await guild.members.fetch().catch(() => null);
  const normalized = normalizeLooseName(raw);
  const member = guild.members.cache.find((candidate) => {
    const username = normalizeLooseName(candidate.user.username);
    const globalName = normalizeLooseName(candidate.user.globalName);
    const displayName = normalizeLooseName(candidate.displayName);
    return username === normalized || globalName === normalized || displayName === normalized;
  });

  if (member?.user) {
    return member.user;
  }

  const account = findAccountByName(raw);
  if (!account?.discordUserId) {
    return null;
  }

  return client.users.fetch(account.discordUserId).catch(() => null);
}

async function findGuildMemberByRobloxUsername(guild, robloxUsername) {
  const normalizedRoblox = normalizeLooseName(robloxUsername);
  if (!guild || !normalizedRoblox) {
    return null;
  }

  const linkedAccount = findAccountByRobloxUsername(robloxUsername);
  if (linkedAccount?.discordUserId) {
    const linkedMember = await guild.members.fetch(linkedAccount.discordUserId).catch(() => null);
    if (linkedMember) {
      return linkedMember;
    }
  }

  await guild.members.fetch().catch(() => null);
  return guild.members.cache.find((candidate) => {
    const displayName = normalizeLooseName(candidate.displayName);
    const username = normalizeLooseName(candidate.user.username);
    const globalName = normalizeLooseName(candidate.user.globalName);

    const displayWithoutPrefix = removeGuildMemberPrefix(candidate.displayName);
    const usernameWithoutPrefix = removeGuildMemberPrefix(candidate.user.username);
    const globalWithoutPrefix = removeGuildMemberPrefix(candidate.user.globalName);

    return [
      displayName,
      username,
      globalName,
      displayWithoutPrefix,
      usernameWithoutPrefix,
      globalWithoutPrefix
    ].some((value) => value === normalizedRoblox);
  }) ?? null;
}

function memberHasServiceHold(member) {
  return member?.roles?.cache?.has(config.serviceHoldRoleId);
}

async function ensureNoServiceHold(interaction) {
  if (memberHasServiceHold(interaction.member)) {
    await interaction.reply({
      embeds: [
        buildPrivateNoticeEmbed({
          title: "⛔ لا تستطيع الشراء",
          description: "**عليك إيقاف خدمات حاليًا، لذلك لا يمكنك شراء الأسلحة أو الموارد حتى تتم المعالجة.**"
        })
      ],
      ephemeral: true
    });
    return false;
  }
  return true;
}

async function adjustBalance({ targetUserId, amount, operationType, actorId, reason }) {
  const account = getAccount(targetUserId);
  if (!account) {
    return { ok: false, error: "account_not_found" };
  }

  const isCredit = operationType === "manual_add";
  if (!isCredit && account.balance < amount) {
    return { ok: false, error: "insufficient_balance" };
  }

  const updated = updateAccount(targetUserId, (current) => {
    current.balance += isCredit ? amount : -amount;
    return current;
  });

  appendTransaction({
    discordUserId: targetUserId,
    robloxUsername: updated.robloxUsername,
    type: operationType,
    amount,
    direction: isCredit ? "credit" : "debit",
    balanceAfter: updated.balance,
    metadata: {
      actorId,
      reason
    }
  });

  return { ok: true, account: updated };
}

function getSalarySchedule(amount) {
  return { key: "weekly", label: "أسبوعي", intervalMs: 7 * 24 * 60 * 60 * 1000 };
}

function getHighestSalaryRole(member) {
  if (!member?.roles?.cache) {
    return null;
  }

  const matched = SALARY_ROLE_DEFINITIONS.filter((entry) => member.roles.cache.has(entry.roleId));
  if (!matched.length) {
    return null;
  }

  return matched.sort((left, right) => right.amount - left.amount)[0];
}

function getNextSalaryClaimText(account, roleId, amount) {
  const schedule = getSalarySchedule(amount);
  const lastClaim = account?.salaryClaims?.[roleId];
  if (!lastClaim) {
    return "";
  }

  const nextAt = new Date(lastClaim).getTime() + schedule.intervalMs;
  if (Number.isNaN(nextAt) || nextAt <= Date.now()) {
    return "";
  }

  return `<t:${Math.floor(nextAt / 1000)}:R>`;
}

function memberHasRoleById(member, roleId) {
  return Boolean(roleId) && member?.roles?.cache?.has(roleId);
}

function memberHasAnyRoleId(member, roleIds = []) {
  return Array.isArray(roleIds) && roleIds.some((roleId) => memberHasRoleById(member, roleId));
}

function canUseSlashCommands(member) {
  return memberHasRoleById(member, config.slashAccessRoleId);
}

function canManagePoliceBank(member) {
  return memberHasRoleById(member, POLICE_BANK_ROLE_ID);
}

function isAccountBankFrozen(account) {
  return Boolean(account?.bankFrozen);
}

async function sendPoliceBankLog(payload) {
  await sendAuditLog(client, POLICE_BANK_LOG_CHANNEL_ID, payload);
}

const FINE_PAYMENTS_LOG_CHANNEL_ID = "1498637248701403207";

async function sendFinePaymentLog(payload) {
  await sendAuditLog(client, FINE_PAYMENTS_LOG_CHANNEL_ID, payload);
}

async function sendRobberyAttemptLogs({
  robloxUsername,
  robberyType,
  success,
  reward = 0,
  account = null,
  updatedAccount = null,
  reason = "",
  location = "",
  sourceLabel = "robbery_webhook"
}) {
  const normalizedLabel = robberyType || "unknown";
  const baseFields = [
    { name: "🎮 **يوزر روبلوكس**", value: `**${robloxUsername || "غير معروف"}**`, inline: true },
    { name: "🧾 **نوع السرقة**", value: `**${getRobberyDisplayLabel(normalizedLabel)}**`, inline: true },
    { name: "📌 **النتيجة**", value: success ? "**ناجحة**" : "**فاشلة**", inline: true },
    { name: "📡 **المصدر**", value: `**${sourceLabel}**`, inline: true }
  ];

  if (account?.discordUserId) {
    baseFields.push({ name: "👤 **صاحب الحساب**", value: `**<@${account.discordUserId}>**`, inline: true });
    baseFields.push(buildBankAccountAuditField(updatedAccount || account));
  }

  if (reward > 0) {
    baseFields.push({ name: "💵 **المبلغ**", value: `**${formatCurrency(reward)}**`, inline: true });
  }

  if (updatedAccount) {
    baseFields.push({ name: "💳 **الرصيد الحالي**", value: `**${formatCurrency(updatedAccount.balance)}**`, inline: true });
  }

  if (reason) {
    baseFields.push({ name: "📝 **ملاحظة**", value: `**${reason}**`, inline: false });
  }

  if (location) {
    baseFields.push({ name: "📍 **الموقع**", value: `**${location}**`, inline: false });
  }

  const payload = {
    title: success ? "💰 **سرقة ناجحة داخل الماب**" : "🚨 **سرقة فاشلة داخل الماب**",
    description: success
      ? "**تم تسجيل سرقة ناجحة وتحويل مكافأتها إن كان الحساب مربوطًا.**"
      : "**تم تسجيل محاولة سرقة فاشلة داخل الماب.**",
    color: success ? 0x1f6b45 : 0x8d1111,
    fields: baseFields
  };

  await sendAuditLog(client, config.auditChannelId, payload);
}

async function ensurePoliceBankPermission(interaction) {
  if (canManagePoliceBank(interaction.member)) {
    return true;
  }

  await interaction.reply({
    embeds: [
      buildPrivateNoticeEmbed({
        title: "⛔ لا تملك الصلاحية",
        description: `**هذه الواجهة متاحة فقط لمن يملك الرتبة <@&${POLICE_BANK_ROLE_ID}>.**`
      })
    ],
    ephemeral: true
  });
  return false;
}

async function ensureBankServicesAvailable(interaction, account, actionLabel = "هذه الخدمة") {
  if (!isAccountBankFrozen(account)) {
    return true;
  }

  await interaction.reply({
    embeds: [
      buildPrivateNoticeEmbed({
        title: "❄️ الحساب البنكي مجمّد",
        description: [
          `**لا يمكنك استخدام ${actionLabel} لأن حسابك البنكي مجمّد من قبل الحكومة.**`,
          account.bankFrozenReason ? `**السبب:** ${account.bankFrozenReason}` : "",
          "**للاستفسار توجه إلى مركز الشرطة.**"
        ].filter(Boolean).join("\n")
      })
    ],
    ephemeral: true
  });
  return false;
}

function canManageMdtHold(member) {
  return memberHasRoleById(member, config.mdtHoldAccessRoleId);
}

function canManageBudget(member, budgetKey, action = "manage") {
  const definition = getBudgetDefinition(budgetKey);
  if (!definition) {
    return false;
  }

  if (action === "deposit" && definition.allowPublicDeposit) {
    return true;
  }

  return memberHasRoleById(member, definition.managerRoleId);
}

function getBudgetLabel(budgetKey) {
  return getBudgetDefinition(budgetKey)?.title || budgetKey;
}

async function ensureBudgetPermission(interaction, budgetKey, action = "manage") {
  if (canManageBudget(interaction.member, budgetKey, action)) {
    return true;
  }

  const definition = getBudgetDefinition(budgetKey);
  await interaction.reply({
    embeds: [
      buildPrivateNoticeEmbed({
        title: "⛔ لا تملك الصلاحية",
        description: `**هذه العملية متاحة فقط لمن يملك الرتبة <@&${definition?.managerRoleId}>.**`
      })
    ],
    ephemeral: true
  });
  return false;
}

function createBudgetAmountModal(budgetKey, action) {
  const titles = {
    deposit: "إضافة مال للميزانية",
    withdraw: "سحب مال من الميزانية"
  };

  return new ModalBuilder()
    .setCustomId(`modal_budget_amount:${budgetKey}:${action}`)
    .setTitle(titles[action] || "عملية على الميزانية")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("budget_amount")
          .setLabel("المبلغ")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

function createBudgetTransferModal(budgetKey) {
  return new ModalBuilder()
    .setCustomId(`modal_budget_transfer:${budgetKey}`)
    .setTitle("تحويل من الميزانية")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("target_user")
          .setLabel("ايدي أو منشن أو الاسم البنكي")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("transfer_amount")
          .setLabel("المبلغ")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

const pendingBudgetDrafts = new Map();
const pendingBudgetSourceMessages = new Map();
const pendingCraftingApprovals = new Map();
const activeCraftingChallenges = new Map();
const craftingChallengeTimeouts = new Map();
const CRAFTING_LEVEL1_ACCESS_ROLE_ID = "1499385728939987065";
const activeResourceMiniGames = new Map();
const resourceMiniGameCooldowns = new Map();
const resourceQuestionLastServedAt = new Map();
let resourceMiniGameStartCounter = 0;

const CRAFTING_CONFIRM_WORDS = new Set(["موافق", "ايوه", "اي", "yes", "ok", "okay"]);
const CRAFTING_DECLINE_WORDS = new Set(["غير موافق", "لا", "cancel", "رفض"]);
const recentCraftingQuestionIds = [];

const RESOURCE_DROP_RULES = {
  coal: { min: 4, max: 35, chance: 1, softCap: 20, highRollChance: 0.3 },
  copper: { min: 4, max: 35, chance: 1, softCap: 24, highRollChance: 0.2 },
  iron: { min: 3, max: 24, chance: 0.82, softCap: 18, highRollChance: 0.14 },
  plastic: { min: 3, max: 24, chance: 1, softCap: 18, highRollChance: 0.16 },
  aluminum: { min: 2, max: 18, chance: 0.3, softCap: 12, highRollChance: 0.16 },
  sulfur: { min: 1, max: 18, chance: 0.16, softCap: 11, highRollChance: 0.12 }
};
const RESOURCE_MINI_GAME_ROUNDS = 3;
const RESOURCE_MINI_GAME_COOLDOWN_MS = 5 * 60 * 1000;
const RESOURCE_QUESTION_USER_GAP = 5;

function shuffleArray(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildChoicesText(choices) {
  return choices.map((choice, index) => `${index + 1}. ${choice}`).join("\n");
}

function buildMcqQuestion({
  id,
  difficulty,
  prompt,
  correct,
  wrongs,
  timeLimitSec = 40,
  tutorial = "",
  category = "عام"
}) {
  const choices = shuffleArray([correct, ...wrongs]).slice(0, 4);
  return {
    id,
    category,
    type: "mcq",
    difficulty,
    timeLimitSec,
    tutorial,
    prompt: `${prompt}\n\n${buildChoicesText(choices)}`,
    choices,
    answers: [correct]
  };
}

function normalizeArabicKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[ً-ٟ]/g, "")
    .replace(/[اأإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, "");
}

function resolveResourceKeyInput(raw) {
  const normalized = normalizeArabicKey(raw);
  if (!normalized) {
    return "";
  }

  const aliases = {
    coal: "coal",
    فحم: "coal",
    الفحم: "coal",
    فح: "coal",
    copper: "copper",
    نحاس: "copper",
    النحاس: "copper",
    نح: "copper",
    iron: "iron",
    حديد: "iron",
    الحديد: "iron",
    حديدي: "iron",
    aluminum: "aluminum",
    aluminium: "aluminum",
    الومنيوم: "aluminum",
    الالمنيوم: "aluminum",
    ألمنيوم: "aluminum",
    المنيوم: "aluminum",
    الالومنيوم: "aluminum",
    الومنيوم: "aluminum",
    المني: "aluminum",
    sulfur: "sulfur",
    sulphur: "sulfur",
    كبريت: "sulfur",
    الكبريت: "sulfur",
    كبر: "sulfur",
    plastic: "plastic",
    بلاستيك: "plastic",
    البلاستيك: "plastic",
    بلاستك: "plastic",
    بلاست: "plastic"
  };

  if (aliases[normalized]) {
    return aliases[normalized];
  }

  const entries = Object.entries(aliases);
  const partialMatch = entries.find(([alias]) => normalized.includes(normalizeArabicKey(alias)) || normalizeArabicKey(alias).includes(normalized));
  return partialMatch?.[1] || "";
}

function buildButtonGame({
  id,
  category = "أزرار",
  difficulty = "سهل",
  instruction,
  buttons,
  timeLimitSec = 40,
  tutorial = "اقرأ المطلوب واضغط الزر المطابق فقط."
}) {
  const shuffledButtons = shuffleArray(buttons).map((button, index) => ({
    ...button,
    value: button.value || `btn_${index}`
  }));

  const correctButton = shuffledButtons.find((button) => button.correct);
  return {
    id,
    category,
    type: "button_game",
    difficulty,
    timeLimitSec,
    tutorial,
    instruction,
    buttons: shuffledButtons,
    correctValue: correctButton?.value || ""
  };
}

function buildResourceGamePool() {
  const pool = [];
  let counter = 0;
  const addGame = (category, instruction, buttons, options = {}) => {
    pool.push(buildButtonGame({
      id: `rg-${counter++}`,
      category,
      instruction,
      buttons,
      ...options
    }));
  };

  const colorButtons = [
    { label: "أخضر", emoji: "🟢", style: ButtonStyle.Success, value: "green" },
    { label: "أحمر", emoji: "🔴", style: ButtonStyle.Danger, value: "red" },
    { label: "أزرق", emoji: "🔵", style: ButtonStyle.Primary, value: "blue" },
    { label: "رمادي", emoji: "⚪", style: ButtonStyle.Secondary, value: "gray" }
  ];

  const symbolButtons = [
    { label: "نجمة", emoji: "⭐", style: ButtonStyle.Primary, value: "star" },
    { label: "درع", emoji: "🛡️", style: ButtonStyle.Secondary, value: "shield" },
    { label: "مفتاح", emoji: "🗝️", style: ButtonStyle.Success, value: "key" },
    { label: "جرس", emoji: "🔔", style: ButtonStyle.Danger, value: "bell" }
  ];

  const directionButtons = [
    { label: "يمين", emoji: "➡️", style: ButtonStyle.Primary, value: "right" },
    { label: "يسار", emoji: "⬅️", style: ButtonStyle.Secondary, value: "left" },
    { label: "أعلى", emoji: "⬆️", style: ButtonStyle.Success, value: "up" },
    { label: "أسفل", emoji: "⬇️", style: ButtonStyle.Danger, value: "down" }
  ];

  const actionButtons = [
    { label: "قفل", emoji: "🔒", style: ButtonStyle.Secondary, value: "lock" },
    { label: "فتح", emoji: "🔓", style: ButtonStyle.Success, value: "unlock" },
    { label: "إنذار", emoji: "🚨", style: ButtonStyle.Danger, value: "alarm" },
    { label: "مراقبة", emoji: "👁️", style: ButtonStyle.Primary, value: "watch" }
  ];

  const pairButtons = [
    { label: "حقيبة", emoji: "💼", style: ButtonStyle.Primary, value: "bag" },
    { label: "ملف", emoji: "📁", style: ButtonStyle.Secondary, value: "file" },
    { label: "صندوق", emoji: "📦", style: ButtonStyle.Success, value: "box" },
    { label: "بطاقة", emoji: "🪪", style: ButtonStyle.Danger, value: "card" }
  ];

  const colorTargets = [
    ["الزر الأخضر", "green"],
    ["الزر الأحمر", "red"],
    ["الزر الأزرق", "blue"],
    ["الزر الرمادي", "gray"]
  ];

  const symbolTargets = [
    ["النجمة", "star"],
    ["الدرع", "shield"],
    ["المفتاح", "key"],
    ["الجرس", "bell"]
  ];

  const directionTargets = [
    ["السهم اليمين", "right"],
    ["السهم اليسار", "left"],
    ["السهم الأعلى", "up"],
    ["السهم الأسفل", "down"]
  ];

  const actionTargets = [
    ["زر الفتح", "unlock"],
    ["زر القفل", "lock"],
    ["زر الإنذار", "alarm"],
    ["زر المراقبة", "watch"]
  ];

  const pairPrompts = [
    ["العنصر الذي يحفظ الأوراق", "file"],
    ["العنصر الذي يحمل الأغراض", "bag"],
    ["العنصر الذي يحفظ الأشياء المغلقة", "box"],
    ["العنصر الذي يعرّف الهوية", "card"]
  ];

  const colorTemplates = [
    "اضغط {target} الآن.",
    "اختر {target} بسرعة قبل انتهاء الوقت.",
    "في هذه الجولة المطلوب هو {target}.",
    "لا تضغط إلا {target}.",
    "اضغط اللون المطابق: {target}.",
    "حدد {target} فقط.",
    "اختر الزر الذي يحمل معنى {target}.",
    "هذه جولة ألوان: اضغط {target}.",
    "نفّذ التعليمات التالية: {target}.",
    "الزر الصحيح في هذه الجولة هو {target}.",
    "تحرك إلى {target} بالضغط عليه.",
    "حدد {target} من بين الألوان.",
    "اضغط {target} بدون تردد.",
    "اختر اللون المطلوب: {target}.",
    "ركز جيدًا ثم اضغط {target}.",
    "اضغط {target} فقط وتجنب البقية."
  ];

  const symbolTemplates = [
    "اضغط زر {target} فقط.",
    "حدد {target} من بين الأزرار التالية.",
    "هذه جولة رموز: اختر {target}.",
    "اضغط الرمز الصحيح وهو {target}.",
    "لا تضغط إلا {target}.",
    "اختر {target} مباشرة.",
    "الرمز المطلوب الآن هو {target}.",
    "حدد أيقونة {target}.",
    "اضغط {target} قبل انتهاء الوقت.",
    "ابحث عن {target} واضغطه.",
    "هذه الجولة تطلب {target}.",
    "اختر الزر الذي يمثل {target}.",
    "اضغط {target} فقط واترك الباقي.",
    "الجواب هنا هو {target}.",
    "نفّذ الجولة بالضغط على {target}.",
    "حدد الرمز الآتي: {target}."
  ];

  const directionTemplates = [
    "اختر {target}.",
    "اضغط {target} مباشرة.",
    "هذه جولة اتجاهات: اختر {target}.",
    "حدد {target} الآن.",
    "لا تضغط إلا {target}.",
    "السهم الصحيح هو {target}.",
    "اتجه إلى {target} بالضغط عليه.",
    "هذه التعليمات تطلب {target}.",
    "اضغط السهم الذي يمثل {target}.",
    "اختر {target} بسرعة.",
    "الجواب في هذه الجولة هو {target}.",
    "اضغط {target} فقط وتابع.",
    "حرك الاختيار نحو {target}.",
    "هذه مرحلة تحتاج {target}.",
    "حدد {target} من بين الاتجاهات.",
    "اختر السهم المطلوب: {target}."
  ];

  const actionTemplates = [
    "في هذه الجولة المطلوب هو {target}.",
    "نفّذ أمر {target} بالضغط على الزر الصحيح.",
    "حدد {target} الآن.",
    "اضغط الزر الذي يمثل {target}.",
    "هذه مرحلة إجراءات: اختر {target}.",
    "لا تضغط إلا {target}.",
    "المطلوب الفوري هو {target}.",
    "حدد إجراء {target}.",
    "اختر {target} مباشرة.",
    "الجولة الحالية تطلب {target}.",
    "اضغط {target} فقط ثم تابع.",
    "الزر الصحيح هنا هو {target}.",
    "نفّذ التعليمات التالية: {target}.",
    "حدد {target} من بين الأوامر.",
    "اختر إجراء {target}.",
    "لا تنس: المطلوب الآن {target}."
  ];

  const pairTemplates = [
    "اختر {target}.",
    "ما الزر الذي يمثل {target}؟",
    "هذه جولة مطابقة: اختر {target}.",
    "حدد {target} الآن.",
    "لا تضغط إلا الزر الذي يعني {target}.",
    "اختر العنصر المطابق لعبارة: {target}.",
    "ابحث عن الزر الذي يساوي {target}.",
    "الجواب الصحيح هو {target}.",
    "حدد {target} من بين العناصر.",
    "اختر {target} بسرعة.",
    "العنصر المطلوب في هذه الجولة هو {target}.",
    "اضغط الزر الذي يشير إلى {target}.",
    "ركز على العبارة التالية: {target}.",
    "المطابقة الصحيحة هنا هي {target}.",
    "اختر الزر المرتبط بـ {target}.",
    "حدد المقصود بهذه العبارة: {target}."
  ];

  const addTargetGames = (category, targets, buttons, templates) => {
    for (const [label, target] of targets) {
      for (const template of templates) {
        addGame(
          category,
          template.replaceAll("{target}", label),
          buttons.map((button) => ({ ...button, correct: button.value === target }))
        );
      }
    }
  };

  addTargetGames("ألوان", colorTargets, colorButtons, colorTemplates);
  addTargetGames("رموز", symbolTargets, symbolButtons, symbolTemplates);
  addTargetGames("اتجاهات", directionTargets, directionButtons, directionTemplates);
  addTargetGames("إجراءات", actionTargets, actionButtons, actionTemplates);
  addTargetGames("مطابقة", pairPrompts, pairButtons, pairTemplates);

  const mixedStages = [
    {
      category: "ألوان",
      instruction: "اضغط الزر الوحيد بلون الخطر.",
      buttons: colorButtons.map((button) => ({ ...button, correct: button.value === "red" }))
    },
    {
      category: "ألوان",
      instruction: "اضغط اللون الذي يدل غالبًا على السماح بالمرور.",
      buttons: colorButtons.map((button) => ({ ...button, correct: button.value === "green" }))
    },
    {
      category: "اتجاهات",
      instruction: "اضغط السهم الذي يشير للعودة.",
      buttons: directionButtons.map((button) => ({ ...button, correct: button.value === "left" }))
    },
    {
      category: "إجراءات",
      instruction: "إذا كان المطلوب فتح الطريق، فأي زر تختار؟",
      buttons: actionButtons.map((button) => ({ ...button, correct: button.value === "unlock" }))
    },
    {
      category: "رموز",
      instruction: "اضغط الرمز الذي يفيد الحماية.",
      buttons: symbolButtons.map((button) => ({ ...button, correct: button.value === "shield" }))
    },
    {
      category: "مطابقة",
      instruction: "اختر العنصر الأكثر شبهًا بالحافظة الشخصية.",
      buttons: pairButtons.map((button) => ({ ...button, correct: button.value === "card" }))
    }
  ];

  for (const stage of mixedStages) {
    addGame(stage.category, stage.instruction, stage.buttons);
  }

  return pool;
}

const RESOURCE_GAME_POOL = buildResourceGamePool();

function buildResourceMiniGameSession(userId) {
  const pickedIds = new Set();
  const questions = [];
  const pickedCategories = new Set();
  const sessionOrder = ++resourceMiniGameStartCounter;

  const eligibleQuestions = shuffleArray(
    RESOURCE_GAME_POOL.filter((question) => {
      const lastServedAt = resourceQuestionLastServedAt.get(question.id);
      if (typeof lastServedAt !== "number") {
        return true;
      }

      return sessionOrder - lastServedAt > RESOURCE_QUESTION_USER_GAP;
    })
  );

  for (const question of eligibleQuestions) {
    if (questions.length >= RESOURCE_MINI_GAME_ROUNDS) {
      break;
    }

    if (pickedIds.has(question.id) || pickedCategories.has(question.category)) {
      continue;
    }

    pickedIds.add(question.id);
    pickedCategories.add(question.category);
    questions.push(question);
  }

  if (questions.length < RESOURCE_MINI_GAME_ROUNDS) {
    const fallbackQuestions = shuffleArray(RESOURCE_GAME_POOL);

    for (const question of fallbackQuestions) {
      if (questions.length >= RESOURCE_MINI_GAME_ROUNDS) {
        break;
      }

      if (pickedIds.has(question.id)) {
        continue;
      }

      pickedIds.add(question.id);
      questions.push(question);
    }
  }

  for (const question of questions) {
    resourceQuestionLastServedAt.set(question.id, sessionOrder);
  }

  return {
    userId,
    round: 0,
    totalRounds: RESOURCE_MINI_GAME_ROUNDS,
    questions
  };
}

function createCraftingLevelMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("crafting_level_select")
      .setPlaceholder("اختر مستوى طاولة التصنيع")
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(CRAFTING_TABLE_LEVELS.level1.label)
          .setDescription("سعرها 15,000 ريال وتفتح تصنيع الأسلحة الأساسية")
          .setValue(CRAFTING_TABLE_LEVELS.level1.key),
        new StringSelectMenuOptionBuilder()
          .setLabel(CRAFTING_TABLE_LEVELS.level2.label)
          .setDescription("القيمة مجهولة وغير متاحة للبيع الآن")
          .setValue(CRAFTING_TABLE_LEVELS.level2.key),
        new StringSelectMenuOptionBuilder()
          .setLabel(CRAFTING_TABLE_LEVELS.level3.label)
          .setDescription("القيمة مجهولة وغير متاحة للبيع الآن")
          .setValue(CRAFTING_TABLE_LEVELS.level3.key),
        new StringSelectMenuOptionBuilder()
          .setLabel("🔄 ريفريش")
          .setDescription("تحديث واجهة طاولة التصنيع")
          .setValue("refresh")
      )
  );
}

function createCraftingWeaponMenu(levelKey = "level1") {
  const weapons = getCraftingWeaponsForLevel(levelKey);
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("crafting_weapon_select")
      .setPlaceholder("اختر السلاح الذي تريد تصنيعه")
      .addOptions(
        weapons.map((weapon) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(weapon.label)
            .setDescription(`${weapon.cash.toLocaleString("en-US")} ريال + موارد`)
            .setValue(weapon.key)
        )
      )
  );
}

function buildCraftingHomeEmbed(account) {
  const currentLevel = Number(account?.crafting?.tableLevel || 0);
  return applyCraftingImage(new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle("🛠️ طاولة التصنيع")
    .setDescription([
      "**هذه الواجهة مخصصة لشراء طاولات التصنيع وصناعة الأسلحة من المستوى المسموح لك.**",
      "",
      "**📋 التعليمات:**",
      "• المستوى الأول فقط متاح حاليًا للشراء",
      "• المستويات الأعلى قيمتها مجهولة وغير متاحة",
      "• الشراء لا يمكن استرداده بعد الموافقة النهائية",
      "• اختبار الشراء يتم في الخاص ويعاد بعد 10 دقائق عند الرسوب",
      "",
      `**📈 مستواك الحالي:** ${currentLevel > 0 ? `المستوى ${currentLevel}` : "لا تملك أي طاولة حتى الآن"}`
    ].join("\n"))
    .setFooter({ text: "Arab World • طاولة التصنيع" })
    .setTimestamp());
}

function buildCraftingLevelEmbed(levelKey, account) {
  const level = CRAFTING_TABLE_LEVELS[levelKey];
  const currentLevel = Number(account?.crafting?.tableLevel || 0);

  if (!level.purchasable) {
    return new EmbedBuilder()
      .setColor(0x0c1f3f)
      .setTitle(`🔒 ${level.label}`)
      .setDescription([
        "**هذا المستوى غير متاح للبيع حاليًا.**",
        "**القيمة ما زالت مجهولة ولم يتم فتحه داخل النظام.**"
      ].join("\n"))
      .setFooter({ text: "Arab World • طاولة التصنيع" })
      .setTimestamp();
  }

  if (currentLevel >= 1) {
    const availableWeapons = getCraftingWeaponsForLevel(levelKey);
    return applyCraftingImage(new EmbedBuilder()
      .setColor(0x0c1f3f)
      .setTitle(`🧰 أهلاً بك في ${level.label}`)
      .setDescription([
        "**أنت تملك هذا المستوى بالفعل، ويمكنك الآن استخدام طاولة التصنيع الخاصة بك.**",
        "",
        "**✨ مميزات هذا المستوى:**",
        "• السلاح المتاح في هذا المستوى: **M9 فقط**",
        "• السلاح المصنوع من هذا المستوى **لا ينكسر ولا تنتهي صلاحيته**",
        "• لا يظهر فيه **Colt** نهائيًا",
        "",
        "**📦 متطلبات التصنيع الحالية لـ M9:**",
        ...availableWeapons.map((weapon) => `• ${weapon.label}: ${weapon.cash.toLocaleString("en-US")} ريال + الموارد المطلوبة`),
        "",
        "**📋 التعليمات:**",
        "• تأكد من توفر الموارد والرصيد الكافي",
        "• اختر السلاح من القائمة أدناه",
        "• راجع المتطلبات ثم أكد التصنيع"
      ].join("\n"))
      .setFooter({ text: "Arab World • تصنيع المستوى الأول" })
      .setTimestamp());
  }

  return applyCraftingImage(new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle(`🛠️ ${level.label}`)
    .setDescription([
      `**القيمة:** ${level.price.toLocaleString("en-US")} ريال`,
      "",
      "**📌 تنبيهات:**",
      "• لا يوجد استرداد بعد الشراء",
      "• يجب اجتياز اختبار في الخاص قبل إتمام الشراء",
      "• الإعادة بعد عشر دقائق عند الرسوب أو انتهاء الوقت",
      "",
      "**إذا وافقت على بدء العملية، راقب رسائلك الخاصة من البوت.**"
    ].join("\n"))
    .setFooter({ text: "Arab World • شراء طاولة تصنيع" })
    .setTimestamp());
}

function buildCraftingStartButtons(levelKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`crafting_begin_purchase:${levelKey}`)
      .setLabel("🛒 بدء الشراء")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`crafting_cancel_purchase:${levelKey}`)
      .setLabel("✖️ إلغاء")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildCraftingPurchaseConfirmButtons(levelKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`crafting_confirm_purchase:${levelKey}`)
      .setLabel("✅ موافق")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`crafting_cancel_purchase:${levelKey}`)
      .setLabel("✖️ غير موافق")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildCraftingApprovalButtons(levelKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`crafting_dm_approve:${levelKey}`)
      .setLabel("✅ موافق")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`crafting_dm_decline:${levelKey}`)
      .setLabel("✖️ غير موافق")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildCraftingWeaponEmbed(weaponKey) {
  const weapon = CRAFTABLE_WEAPONS[weaponKey];
  const resourcesText = Object.entries(weapon.resources)
    .filter(([, amount]) => Number(amount) > 0)
    .map(([key, amount]) => `• ${RESOURCE_CATALOG[key].label}: ${amount}`)
    .join("\n");

  return applyCraftingImage(new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle(`🔧 تصنيع ${weapon.label}`)
    .setDescription([
      `**💰 السعر النقدي:** ${weapon.cash.toLocaleString("en-US")} ريال`,
      "",
      "**📦 الموارد المطلوبة:**",
      resourcesText,
      "",
      "**✅ يجب الضغط على زر التأكيد قبل تنفيذ التصنيع.**",
      "",
      "**تنبيه:** لا يوجد استرداد بعد تأكيد التصنيع.**"
    ].join("\n"))
    .setFooter({ text: "Arab World • تصنيع الأسلحة" })
    .setTimestamp());
}

function buildCraftingWeaponButtons(weaponKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`crafting_confirm_weapon:${weaponKey}`)
      .setLabel("🔨 تصنيع")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`crafting_cancel_weapon:${weaponKey}`)
      .setLabel("✖️ إلغاء")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildResourcesHomeEmbed(account) {
  return new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle("⛏️ مركز الموارد")
    .setDescription([
      "**واجهة الموارد الميدانية داخل Arab World.**",
      "",
      "**من هنا يمكنك إدارة مخزونك والدخول إلى تحديات الجمع وتحويل الموارد بشكل مرتب وسريع.**",
      "",
      "**الخدمات المتاحة:**",
      "• تجميع الموارد عبر ميني قيم متعددة المراحل",
      "• شراء الموارد من متجر منظم",
      "• عرض المخزون الحالي بالتفصيل",
      "• تحويل الموارد إلى لاعب آخر مباشرة"
    ].join("\n"))
    .addFields(
      {
        name: "📦 مسار الاستخدام",
        value: "ابدأ من القائمة بالأسفل ثم اختر بين الجمع أو الشراء أو التحويل أو عرض الممتلكات.",
        inline: false
      },
      {
        name: "🧭 ملاحظة",
        value: "المكافآت والخيارات داخل المركز تظهر بشكل منظم خطوة بخطوة لسهولة المتابعة.",
        inline: false
      }
    )
    .setImage(RESOURCE_EMBED_IMAGE_URL)
    .setFooter({ text: "Arab World • مركز الموارد" })
    .setTimestamp();
}

function createResourcesMainMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("resources_main_menu")
      .setPlaceholder("اختر خدمة الموارد")
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel("تجميع الموارد")
          .setDescription("ميني قيم عشوائية بأزرار وجوائز حسب الندرة")
          .setValue("gather"),
        new StringSelectMenuOptionBuilder()
          .setLabel("شراء الموارد")
          .setDescription("افتح متجر الموارد المنظم للشراء")
          .setValue("shop"),
        new StringSelectMenuOptionBuilder()
          .setLabel("ممتلكاتي")
          .setDescription("عرض مخزونك الحالي من الموارد")
          .setValue("inventory"),
        new StringSelectMenuOptionBuilder()
          .setLabel("تحويل موارد")
          .setDescription("أرسل موردًا إلى لاعب آخر من مخزونك")
          .setValue("transfer")
      )
  );
}

function createResourceShopMenu() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("resource_shop_menu")
      .setPlaceholder("اختر المورد الذي تريد شراءه")
      .addOptions(
        ...Object.values(RESOURCE_CATALOG).map((resource) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(`${resource.label}`)
            .setDescription(`${resource.price.toLocaleString("en-US")} ريال للوحدة`)
            .setValue(resource.key)
        ),
        new StringSelectMenuOptionBuilder()
          .setLabel("عرض ممتلكاتي")
          .setDescription("عرض الكميات الحالية من جميع الموارد")
          .setValue("inventory")
      )
  );
}

function buildResourceGatherEmbed(question, round = 1, totalRounds = RESOURCE_MINI_GAME_ROUNDS) {
  const seconds = Number(question.timeLimitSec || 40);
  return new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle(`🎯 ميني قيم الموارد • ${question.difficulty}`)
    .setDescription([
      `**المرحلة:** ${round}/${totalRounds}`,
      `**⏱️ وقت الإجابة:** ${seconds} ثانية`,
      "**أمامك ثلاث ألعاب متتالية، ويجب الفوز فيها كلها حتى تستلم المكافأة النهائية.**",
      question.tutorial ? `**🧩 طريقة الحل:** ${question.tutorial}` : "",
      "",
      `**اللعبة الحالية:** ${question.instruction}`
    ].filter(Boolean).join("\n"))
    .setImage(RESOURCE_EMBED_IMAGE_URL)
    .setFooter({ text: "Arab World • تجميع الموارد" })
    .setTimestamp();
}

function createResourceGatherButtons(questionId, question) {
  const buttons = question.buttons.map((button) => {
    const builtButton = new ButtonBuilder()
      .setCustomId(`resource_gather_answer:${questionId}:${button.value}`)
      .setLabel(String(button.label || "زر").slice(0, 80))
      .setStyle(button.style || ButtonStyle.Primary);

    if (button.emoji) {
      builtButton.setEmoji(button.emoji);
    }

    return builtButton;
  });

  const rows = [];
  for (let i = 0; i < buttons.length; i += 4) {
    rows.push(new ActionRowBuilder().addComponents(...buttons.slice(i, i + 4)));
  }
  return rows;
}

function rollResourceRewards() {
  const rewards = {};

  for (const [resourceKey, rule] of Object.entries(RESOURCE_DROP_RULES)) {
    if (Math.random() > rule.chance) {
      continue;
    }

    const softCap = Number(rule.softCap || rule.max);
    const canHighRoll = softCap < rule.max;
    const useHighRange = canHighRoll && Math.random() < Number(rule.highRollChance || 0);
    const rangeMin = useHighRange ? softCap + 1 : rule.min;
    const rangeMax = useHighRange ? rule.max : softCap;
    const amount = rangeMin + Math.floor(Math.random() * (rangeMax - rangeMin + 1));

    if (amount > 0) {
      rewards[resourceKey] = amount;
    }
  }

  if (!Object.keys(rewards).length) {
    rewards.coal = 1 + Math.floor(Math.random() * 6);
  }

  return rewards;
}

function buildResourceRewardDmEmbed(rewards) {
  const lines = Object.entries(rewards)
    .sort((left, right) => right[1] - left[1])
    .map(([key, amount]) => `• ${RESOURCE_CATALOG[key].emoji} ${RESOURCE_CATALOG[key].label}: **${amount}**`);

  return new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle("🎁 غنائم ميني قيم الموارد")
    .setDescription([
      "**أحسنت، تم اجتياز الميني قيم بنجاح.**",
      "",
      "**الموارد التي حصلت عليها:**",
      ...lines
    ].join("\n"))
    .setImage(RESOURCE_EMBED_IMAGE_URL)
    .setFooter({ text: "Arab World • مكافآت الموارد" })
    .setTimestamp();
}

function buildResourceRoundPassedEmbed(round, totalRounds) {
  return new EmbedBuilder()
    .setColor(0x0c1f3f)
    .setTitle("✅ تم اجتياز الجولة")
    .setDescription([
      `**أحسنت، أنهيت الجولة ${round} من ${totalRounds} بنجاح.**`,
      round < totalRounds
        ? "**استعد للجولة التالية الآن، والخسارة في أي جولة تنهي التحدي كاملًا.**"
        : "**أكملت جميع الجولات المطلوبة بنجاح.**"
    ].join("\n"))
    .setImage(RESOURCE_EMBED_IMAGE_URL)
    .setFooter({ text: "Arab World • تقدم التحدي" })
    .setTimestamp();
}

function normalizeCraftingAnswer(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[ً-ٟ]/g, "")
    .replace(/[اأإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

function pickRandom(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function buildCrimeQuestionPools() {
  const easy = [];
  const medium = [];
  const hard = [];
  const evidenceItems = [
    ["البصمات", "بودرة البصمات", ["السماعات", "حزام الأمان", "طفاية الحريق"]],
    ["الحمض النووي", "عينة بيولوجية", ["موقف السيارات", "اسم الحي", "طلاء الجدار"]],
    ["أثر الحذاء", "القالب الجبسي", ["الممحاة", "الولاعة", "الدرج"]],
    ["بقايا الطلقات", "مختبر المقذوفات", ["طاولة الاستقبال", "كابل الشحن", "النافورة"]],
    ["ألياف القماش", "الميكروسكوب الجنائي", ["مصباح السقف", "حارس البوابة", "لوحة الكهرباء"]],
    ["الكاميرات", "غرفة المراقبة", ["باب السطح", "اسم السائق", "لون الجدار"]]
  ];

  let counter = 0;
  for (let round = 0; round < 10; round += 1) {
    for (const [evidence, method, wrongs] of evidenceItems) {
      easy.push(buildMcqQuestion({
        id: `craft-easy-${counter++}`,
        difficulty: "سهل",
        prompt: `في تحقيق جنائي، ما الوسيلة الأنسب للتعامل مع ${evidence}؟`,
        correct: method,
        wrongs,
        timeLimitSec: 60
      }));
    }
  }

  const locations = ["المستودع", "الميناء", "المعمَل", "المزرعة", "الفيلا", "الموقف السفلي"];
  const times = ["بعد منتصف الليل", "قبل الفجر", "وقت المناوبة", "أثناء تبديل الحراس", "بعد انقطاع الكهرباء", "قبل فتح البوابة"];
  const clues = ["الكاميرات", "السجل الحراري", "البصمات", "الهاتف المحترق", "أثر الإطارات", "شهادة الحارس"];
  for (let i = 0; i < 72; i += 1) {
    const location = locations[i % locations.length];
    const time = times[i % times.length];
    const clue = clues[i % clues.length];
    medium.push(buildMcqQuestion({
      id: `craft-medium-${counter++}`,
      difficulty: "متوسط",
      prompt: `في قضية وقعت داخل ${location} ${time}، ما الدليل الأقوى لربط المشتبه بالموقع؟`,
      correct: clue,
      wrongs: shuffleArray(clues.filter((entry) => entry !== clue)).slice(0, 3),
      timeLimitSec: 55
    }));
  }

  const suspects = ["السائق", "الحارس", "المحاسب", "عامل المستودع", "المرافق", "المخبر"];
  const motives = ["الديون", "الابتزاز", "إخفاء سجل", "تهريب الأدلة", "سرقة الشحنة", "تصفية الشريك"];
  const triggerClues = ["رسائل الهاتف", "خط السير", "سجل البوابة", "تحليل البصمات", "الكاميرات", "تطابق الألياف"];
  for (let i = 0; i < 90; i += 1) {
    const suspect = suspects[i % suspects.length];
    const motive = motives[i % motives.length];
    const clue = triggerClues[i % triggerClues.length];
    hard.push(buildMcqQuestion({
      id: `craft-hard-${counter++}`,
      difficulty: "صعب",
      prompt: `إذا كان ${suspect} يملك دافعًا مرتبطًا بـ ${motive}، فأي قرينة تحسم الشك بشكل أقوى؟`,
      correct: clue,
      wrongs: shuffleArray(triggerClues.filter((entry) => entry !== clue)).slice(0, 3),
      timeLimitSec: 40
    }));
  }

  return { easy, medium, hard };
}

const CRAFTING_QUESTION_POOLS = buildCrimeQuestionPools();

function rememberCraftingQuestionUsage(questionId) {
  recentCraftingQuestionIds.push(questionId);
  while (recentCraftingQuestionIds.length > 5) {
    recentCraftingQuestionIds.shift();
  }
}

function pickCraftingQuestions(pool, count) {
  const candidates = shuffleArray(pool.filter((question) => !recentCraftingQuestionIds.includes(question.id)));
  const selected = candidates.slice(0, count);

  if (selected.length < count) {
    selected.push(...shuffleArray(pool).slice(0, count - selected.length));
  }

  for (const question of selected) {
    rememberCraftingQuestionUsage(question.id);
  }

  return selected;
}

function createCraftingChallengeSet() {
  return [
    ...pickCraftingQuestions(CRAFTING_QUESTION_POOLS.easy, 2),
    ...pickCraftingQuestions(CRAFTING_QUESTION_POOLS.medium, 2),
    ...pickCraftingQuestions(CRAFTING_QUESTION_POOLS.hard, 2)
  ];
}

function clearCraftingTimeout(userId) {
  const currentTimeout = craftingChallengeTimeouts.get(userId);
  if (currentTimeout) {
    clearTimeout(currentTimeout);
    craftingChallengeTimeouts.delete(userId);
  }
}

async function failCraftingChallenge(userId, reason) {
  clearCraftingTimeout(userId);
  activeCraftingChallenges.delete(userId);
  pendingCraftingApprovals.delete(userId);

  const cooldownEndsAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  updateAccount(userId, (current) => {
    current.crafting.cooldownEndsAt = cooldownEndsAt;
    current.crafting.lastChallengeAt = new Date().toISOString();
    return current;
  });

  const user = await client.users.fetch(userId).catch(() => null);
  if (user) {
    await user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0x0c1f3f)
          .setTitle("❌ فشل اختبار طاولة التصنيع")
          .setDescription([
            `**السبب:** ${reason}`,
            `**يمكنك إعادة المحاولة بعد:** <t:${Math.floor(new Date(cooldownEndsAt).getTime() / 1000)}:R>`
          ].join("\n"))
          .setFooter({ text: "Arab World • طاولة تصنيع" })
          .setTimestamp()
      ]
    }).catch(() => null);
  }
}

async function sendCraftingQuestion(userId) {
  const session = activeCraftingChallenges.get(userId);
  if (!session) {
    return;
  }

  const question = session.questions[session.stage];
  if (!question) {
    return;
  }

  const expiresAt = Date.now() + question.timeLimitSec * 1000;
  session.expiresAt = expiresAt;
  activeCraftingChallenges.set(userId, session);
  clearCraftingTimeout(userId);

  const user = await client.users.fetch(userId).catch(() => null);
  if (!user) {
    return;
  }

  await user.send({
    embeds: [
      new EmbedBuilder()
        .setColor(0x0c1f3f)
        .setTitle(`🧠 اختبار التصنيع • ${question.difficulty}`)
        .setDescription([
          `**السؤال ${session.stage + 1} من ${session.questions.length}**`,
          "",
          question.prompt,
          "",
          "أرسل اسم الإجابة الصحيح كما هو مكتوب ضمن الخيارات.",
          `**الوقت المتبقي:** <t:${Math.floor(expiresAt / 1000)}:R>`
        ].join("\n"))
        .setFooter({ text: "Arab World • أجب داخل الخاص" })
        .setTimestamp()
    ]
  }).catch(() => null);

  const timeout = setTimeout(() => {
    failCraftingChallenge(userId, "انتهى الوقت قبل إرسال الإجابة").catch(() => null);
  }, question.timeLimitSec * 1000);
  craftingChallengeTimeouts.set(userId, timeout);
}

async function beginCraftingChallenge(userId, levelKey) {
  const account = requireAccount(userId);
  if (!account) {
    return { ok: false, error: "account_not_found" };
  }

  if (account.crafting?.cooldownEndsAt && new Date(account.crafting.cooldownEndsAt).getTime() > Date.now()) {
    return { ok: false, error: "cooldown", cooldownEndsAt: account.crafting.cooldownEndsAt };
  }

  const session = {
    levelKey,
    questions: createCraftingChallengeSet(),
    stage: 0,
    startedAt: Date.now()
  };
  activeCraftingChallenges.set(userId, session);
  updateAccount(userId, (current) => {
    current.crafting.lastChallengeAt = new Date().toISOString();
    current.crafting.cooldownEndsAt = null;
    return current;
  });

  const user = await client.users.fetch(userId).catch(() => null);
  if (user) {
    await user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0x0c1f3f)
          .setTitle("🧩 بدأ اختبار طاولة التصنيع")
          .setDescription([
            "**سيتم الآن إرسال 6 أسئلة إجرامية عشوائية متدرجة الصعوبة.**",
            "• كل سؤال مدته دقيقة واحدة",
            "• أي خطأ يعني إعادة بعد 10 دقائق",
            "• أرسل اسم الإجابة الصحيح كما هو ظاهر في الخيارات",
            "• الأسئلة لا تتكرر بسرعة داخل النظام"
          ].join("\n"))
          .setImage(CRAFTING_TABLE_IMAGE_URL)
          .setFooter({ text: "Arab World • اختبار التصنيع" })
          .setTimestamp()
      ],
      files: getCraftingImageFiles()
    }).catch(() => null);
  }

  await sendCraftingQuestion(userId);
  return { ok: true };
}

async function handleCraftingDmMessage(message) {
  if (message.author.bot || message.guild) {
    return;
  }

  const userId = message.author.id;
  const normalized = normalizeCraftingAnswer(message.content);
  const account = requireAccount(userId);

  if (pendingCraftingApprovals.has(userId)) {
    if (CRAFTING_DECLINE_WORDS.has(normalized)) {
      pendingCraftingApprovals.delete(userId);
      await message.reply("تم إلغاء طلب شراء طاولة التصنيع.");
      return;
    }

    if (!CRAFTING_CONFIRM_WORDS.has(normalized)) {
      await message.reply("اكتب `موافق` للمتابعة أو `غير موافق` للإلغاء.");
      return;
    }

    const approval = pendingCraftingApprovals.get(userId);
    const result = await beginCraftingChallenge(userId, approval.levelKey);
    if (!result.ok) {
      if (result.error === "cooldown") {
        await message.reply(`يمكنك إعادة المحاولة بعد <t:${Math.floor(new Date(result.cooldownEndsAt).getTime() / 1000)}:R>.`);
        return;
      }

      await message.reply("تعذر بدء اختبار التصنيع الآن.");
      return;
    }

    pendingCraftingApprovals.delete(userId);
    return;
  }

  const session = activeCraftingChallenges.get(userId);
  if (!session) {
    return;
  }

  const question = session.questions[session.stage];
  if (!question) {
    return;
  }

  if (Date.now() > session.expiresAt) {
    await failCraftingChallenge(userId, "وصلت الإجابة بعد انتهاء الوقت");
    return;
  }

  const matched = question.answers.some((answer) => normalizeCraftingAnswer(answer) === normalized);
  if (!matched) {
    await failCraftingChallenge(userId, "إجابة غير صحيحة");
    return;
  }

  clearCraftingTimeout(userId);
  session.stage += 1;
  activeCraftingChallenges.set(userId, session);

  if (session.stage >= session.questions.length) {
    activeCraftingChallenges.delete(userId);
    const user = await client.users.fetch(userId).catch(() => null);
    if (!user) {
      return;
    }

    await user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0x0c1f3f)
          .setTitle("✅ تم اجتياز اختبار طاولة التصنيع")
          .setDescription([
            "**أحسنت، تم اجتياز جميع الأسئلة الستة بنجاح.**",
            `**السعر النهائي:** ${CRAFTING_TABLE_LEVELS.level1.price.toLocaleString("en-US")} ريال`,
            "",
            "**تنبيه:** لا يوجد استرداد بعد الموافقة النهائية.**"
          ].join("\n"))
          .setImage(CRAFTING_TABLE_IMAGE_URL)
          .setFooter({ text: "Arab World • طاولة تصنيع" })
          .setTimestamp()
      ],
      files: getCraftingImageFiles(),
      components: [buildCraftingPurchaseConfirmButtons(session.levelKey)]
    }).catch(() => null);
    return;
  }

  await message.reply("إجابة صحيحة، تم الانتقال إلى السؤال التالي.");
  await sendCraftingQuestion(userId);
}

function getCraftingCooldownText(account) {
  const cooldownEndsAt = account?.crafting?.cooldownEndsAt;
  if (!cooldownEndsAt) {
    return "";
  }

  const cooldownTime = new Date(cooldownEndsAt).getTime();
  if (Number.isNaN(cooldownTime) || cooldownTime <= Date.now()) {
    return "";
  }

  return `<t:${Math.floor(cooldownTime / 1000)}:R>`;
}

function hasCraftingTable(account, level = 1) {
  return Number(account?.crafting?.tableLevel || 0) >= level;
}

function normalizeVehicleName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function formatCurrency(amount) {
  return `${Number(amount || 0).toLocaleString("en-US")} ريال`;
}

function isFreeVehicleName(vehicleName = "", department = "") {
  if (isEmergencyVehicleName(vehicleName, department)) {
    return false;
  }

  const normalizedVehicle = normalizeVehicleName(vehicleName);

  return DEFAULT_FREE_VEHICLE_NAMES.some((name) => normalizeVehicleName(name) === normalizedVehicle);
}

function isEmergencyVehicleName(vehicleName = "", department = "") {
  const normalizedVehicle = normalizeVehicleName(vehicleName);
  const normalizedDepartment = normalizeVehicleName(department);

  if (EMERGENCY_VEHICLE_DEPARTMENTS.some((entry) => {
    const normalizedEntry = normalizeVehicleName(entry);
    return normalizedDepartment === normalizedEntry || normalizedDepartment.includes(normalizedEntry);
  })) {
    return true;
  }

  return EMERGENCY_VEHICLE_KEYWORDS.some((keyword) => {
    const normalizedKeyword = normalizeVehicleName(keyword);
    return normalizedVehicle.includes(normalizedKeyword) || normalizedDepartment.includes(normalizedKeyword);
  });
}

function isCitizenTeam(department = "") {
  const normalizedDepartment = normalizeVehicleName(department);
  if (!normalizedDepartment) {
    return false;
  }

  return [
    "CIVILIAN",
    "CITIZEN",
    "CIV",
    "PUBLIC",
    "CIVILIAN TEAM",
    "CITIZEN TEAM",
    "CITIZENS",
    "CIV TEAM",
    "CIVILIAN OPERATIONS",
    "PUBLIC TEAM",
    "REGULAR CIVILIAN",
    "المواطن",
    "مواطن",
    "مدني",
    "CIVILIAN ROLEPLAY"
  ].some((entry) => normalizedDepartment.includes(normalizeVehicleName(entry)));
}

function isPoliceTeam(department = "") {
  const normalizedDepartment = normalizeVehicleName(department);
  if (!normalizedDepartment) {
    return false;
  }

  return [
    "POLICE",
    "POLICE TEAM",
    "POLICE DEPARTMENT",
    "LSPD",
    "LEO",
    "STATE POLICE",
    "HIGHWAY PATROL",
    "STATE TROOPER",
    "TROOPER",
    "SHERIFF",
    "SHERIFF OFFICE",
    "SHERIFF DEPARTMENT",
    "BCSO",
    "SCSO"
  ].some((entry) => normalizedDepartment.includes(normalizeVehicleName(entry)));
}

function shouldSkipVehiclePunishment(vehicleName = "", department = "") {
  return isEmergencyVehicleName(vehicleName, department);
}

function getVehicleOffer(vehicleName, department = "") {
  const priceRecord = getVehiclePriceRecord(vehicleName);
  const freeByRule = isFreeVehicleName(vehicleName, department);
  const explicitPrice = priceRecord ? Number(priceRecord.price) : DEFAULT_CITIZEN_VEHICLE_PRICE;
  const isFree = freeByRule || explicitPrice === 0;

  return {
    name: String(vehicleName || "").trim(),
    price: isFree ? 0 : Number(explicitPrice ?? 0),
    isFree
  };
}

function getSortedVehicleCatalog() {
  return listVehicleCatalog()
    .map((vehicleName) => getVehicleOffer(vehicleName))
    .filter((vehicle) => vehicle.name && !isEmergencyVehicleName(vehicle.name) && (vehicle.isFree || vehicle.price > 0))
    .sort((left, right) => {
      if (left.isFree !== right.isFree) {
        return left.isFree ? -1 : 1;
      }
      if (left.price !== right.price) {
        return left.price - right.price;
      }
      return left.name.localeCompare(right.name);
    });
}

function paginateVehicles(page = 0) {
  const vehicles = getSortedVehicleCatalog();
  const totalPages = Math.max(1, Math.ceil(vehicles.length / CAR_SHOWROOM_PAGE_SIZE));
  const safePage = Math.min(Math.max(Number(page) || 0, 0), totalPages - 1);
  const startIndex = safePage * CAR_SHOWROOM_PAGE_SIZE;

  return {
    page: safePage,
    totalPages,
    vehicles: vehicles.slice(startIndex, startIndex + CAR_SHOWROOM_PAGE_SIZE)
  };
}

function createCarSaleModal() {
  return new ModalBuilder()
    .setCustomId("modal_car_sell")
    .setTitle("بيع سيارة")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("vehicle_name")
          .setLabel("اسم السيارة")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("confirm_word")
          .setLabel("اكتب كلمة موافق")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

async function sendCarHome(interaction, page = 0, replyMethod = "reply") {
  const paged = paginateVehicles(page);
  const components = [];

  if (paged.vehicles.length) {
    components.push(buildCarSelectMenu(paged));
  }
  components.push(buildCarShowroomButtons(paged));

  const payload = {
    embeds: [buildCarShowroomEmbed(paged)],
    components
  };

  if (replyMethod !== "update") {
    payload.ephemeral = false;
  }

  await interaction[replyMethod](payload);
}

async function sendBudgetHome(interaction, budgetKey, replyMethod = "reply") {
  const definition = getBudgetDefinition(budgetKey);
  const budget = getBudget(budgetKey);
  const payload = {
    embeds: [buildBudgetHomeEmbed(definition, budget)],
    components: [buildBudgetMenu(definition), buildBudgetLogsButtonRow(budgetKey)],
    ephemeral: false
  };

  await interaction[replyMethod](payload);
}

function buildBudgetStatusPayload(budgetKey, content = "", ephemeral = true) {
  const definition = getBudgetDefinition(budgetKey);
  const budget = getBudget(budgetKey);
  const payload = {
    embeds: [buildBudgetHomeEmbed(definition, budget)],
    components: [buildBudgetMenu(definition), buildBudgetLogsButtonRow(budgetKey)],
    ephemeral
  };

  if (content) {
    payload.content = content;
  }

  return payload;
}

function rememberBudgetSourceMessage(interaction, budgetKey) {
  if (!interaction?.message?.id || !interaction.channelId) {
    return;
  }

  pendingBudgetSourceMessages.set(interaction.user.id, {
    budgetKey,
    channelId: interaction.channelId,
    messageId: interaction.message.id
  });
}

async function refreshBudgetSourceMessage(userId, budgetKey, content = "") {
  const source = pendingBudgetSourceMessages.get(userId);
  if (!source || source.budgetKey !== budgetKey) {
    return false;
  }

  const channel = await client.channels.fetch(source.channelId).catch(() => null);
  if (!channel?.messages?.fetch) {
    return false;
  }

  const message = await channel.messages.fetch(source.messageId).catch(() => null);
  if (!message?.editable) {
    return false;
  }

  const payload = buildBudgetStatusPayload(budgetKey, "", false);
  payload.content = null;
  delete payload.ephemeral;
  await message.edit(payload).catch(() => null);
  return true;
}

async function finalizeBudgetMutationResponse(interaction, budgetKey, content = "") {
  const refreshed = await refreshBudgetSourceMessage(interaction.user.id, budgetKey, content);
  if (refreshed) {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true }).catch(() => null);
    }
    await interaction.deleteReply().catch(() => null);
    return;
  }

  await interaction.reply(buildBudgetStatusPayload(budgetKey));
}

function buildPoliceSectorDraft(userId, fallbackBudgetKey = BUDGET_KEYS.police) {
  const draft = pendingBudgetDrafts.get(userId) ?? {
    budgetKey: fallbackBudgetKey,
    type: "police_sector",
    addons: []
  };

  const selectedAddons = draft.addons.map((key) => POLICE_SECTOR_ADDONS[key]).filter(Boolean);
  const totalPrice = 5_000_000 + selectedAddons.reduce((sum, addon) => sum + addon.price, 0);
  const budgetKey = draft.budgetKey || fallbackBudgetKey;

  return {
    ...draft,
    budgetKey,
    addons: selectedAddons.map((addon) => addon.key),
    totalPrice,
    embed: buildBudgetPurchaseDraftEmbed({
      definition: getBudgetDefinition(budgetKey),
      title: "🛡️ شراء عتاد قطاع",
      description: "**السعر الأساسي لعتاد القطاع هو 5,000,000 ريال ويمكنك إضافة ملحقات قبل الاعتماد.**",
      totalPrice,
      lines: [
        "• العتاد الأساسي: 5,000,000 ريال",
        ...(selectedAddons.length
          ? selectedAddons.map((addon) => `• ${addon.label}: ${formatBudgetCurrency(addon.price)}`)
          : ["• لا توجد إضافات محددة حاليًا"])
      ]
    }),
    components: [
      buildBudgetConfirmButtons(`budget_confirm_sector:${budgetKey}`, `budget_cancel_sector:${budgetKey}`),
      buildPoliceSectorAddonMenu(draft.addons || []),
      buildPoliceSectorAddonRemoveMenu(draft.addons || [])
    ]
  };
}

function buildSingleBudgetPurchaseDraft({ budgetKey, purchaseType, itemKey }) {
  const definition = getBudgetDefinition(budgetKey);
  const catalog = purchaseType === "police_military" ? POLICE_MILITARY_ITEMS : JUS_PURCHASE_ITEMS;
  const item = catalog[itemKey];
  if (!item) {
    return null;
  }

  return {
    budgetKey,
    type: purchaseType,
    itemKey,
    totalPrice: item.price,
    embed: buildBudgetPurchaseDraftEmbed({
      definition,
      title: purchaseType === "police_military" ? "🪖 شراء عتاد عسكري" : "⚖️ شراء للعدل",
      description: "**راجع الطلب جيدًا قبل اعتماده النهائي.**",
      totalPrice: item.price,
      lines: [`• ${item.label}: ${formatBudgetCurrency(item.price)}`]
    }),
    components: [
      buildBudgetConfirmButtons(
        `budget_confirm:${budgetKey}:${purchaseType}`,
        `budget_cancel:${budgetKey}:${purchaseType}`
      )
    ]
  };
}

async function respondWithOwnedCars(interaction, userId) {
  const ownedCars = listOwnedVehicles(userId);

  try {
    const ownedCarsCard = await buildOwnedCarsCardAttachment(ownedCars);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x12345d)
          .setTitle("🚘 ممتلكاتك من السيارات")
          .setDescription("**هذه بطاقتك الحالية لمعرض السيارات المملوكة.**")
          .setImage("attachment://owned-cars-card.png")
      ],
      files: [ownedCarsCard],
      ephemeral: true
    });
    return;
  } catch (error) {
    console.error("[OWNED CARS CARD ERROR]", error);
    await interaction.reply({
      embeds: [
        buildOwnedCarsEmbed({ ownedCars }),
        buildPrivateNoticeEmbed({
          title: "⚠️ تعذر إنشاء بطاقة السيارات",
          description: "**تأكد من رفع صورة `owned-cars-template.png` أو `357_20260426160027.png` داخل مجلد `assets` أو في جذر السيرفر نفسه.**"
        })
      ],
      ephemeral: true
    });
  }
}

function buildPoliceBankTargetAuditFields(account, memberId) {
  return [
    { name: "👤 **المستهدف**", value: `**<@${memberId}>**`, inline: true },
    buildBankAccountAuditField(account, "🏦 **اسم الحساب**"),
    { name: "💰 **الرصيد الحالي**", value: `**${formatCurrency(account?.balance || 0)}**`, inline: true }
  ];
}

function buildVehicleAutocompleteChoices(focusedValue) {
  const normalized = String(focusedValue || "").trim().toLowerCase();
  const vehicles = getSortedVehicleCatalog();
  const filtered = normalized
    ? vehicles.filter((vehicle) => vehicle.name.toLowerCase().includes(normalized))
    : vehicles;

  return filtered.slice(0, 25).map((vehicle) => ({
    name: vehicle.isFree ? `${vehicle.name} • مجاني` : `${vehicle.name} • ${formatCurrency(vehicle.price)}`,
    value: vehicle.name
  }));
}

const pendingCarPurchases = new Map();
const processedVehicleIds = new Map();

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isAutocomplete()) {
      const supportedCommands = new Set(["add-car", "remove-car", "car-price"]);
      if (!supportedCommands.has(interaction.commandName)) {
        return;
      }

      const focused = interaction.options.getFocused(true);
      if (focused.name !== "vehicle") {
        await interaction.respond([]).catch((error) => {
          if (error?.code !== 10062) {
            throw error;
          }
        });
        return;
      }

      await interaction.respond(buildVehicleAutocompleteChoices(focused.value)).catch((error) => {
        if (error?.code !== 10062) {
          throw error;
        }
      });
      return;
    }

    if (interaction.isChatInputCommand()) {
      const budgetCommandNames = new Set(["police", "guard", "gang", "jus", "ميزانيه-الدوله"]);
      const policeBankCommandNames = new Set(["bank-police", "سحب-ممتلكات", "سحب-موارد", "اضافه-سلاح"]);
      if (!canUseSlashCommands(interaction.member) && !budgetCommandNames.has(interaction.commandName) && !(policeBankCommandNames.has(interaction.commandName) && canManagePoliceBank(interaction.member))) {
        await interaction.reply({ content: `هذا الأمر متاح فقط لمن يملك الرتبة <@&${config.slashAccessRoleId}>.`, ephemeral: true });
        return;
      }

      if (interaction.commandName === "bank") {
        await sendBankHome(interaction);
        return;
      }

      if (interaction.commandName === "bank-police") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }

        await sendPoliceBankHome(interaction);
        return;
      }

      if (interaction.commandName === "gun") {
        await sendGunHome(interaction);
        return;
      }

      if (interaction.commandName === "gun2") {
        await sendGun2Home(interaction);
        return;
      }

      if (interaction.commandName === "موارد") {
        await sendResourcesHome(interaction);
        return;
      }

      if (interaction.commandName === "mdt") {
        await sendMdtHome(interaction);
        return;
      }

      if (interaction.commandName === "car") {
        await sendCarHome(interaction);
        return;
      }

      if (interaction.commandName === "police") {
        if (!(await ensureBudgetPermission(interaction, BUDGET_KEYS.police))) {
          return;
        }

        await sendBudgetHome(interaction, BUDGET_KEYS.police);
        return;
      }

      if (interaction.commandName === "guard") {
        if (!(await ensureBudgetPermission(interaction, BUDGET_KEYS.guard))) {
          return;
        }

        await sendBudgetHome(interaction, BUDGET_KEYS.guard);
        return;
      }

      if (interaction.commandName === "gang") {
        await sendBudgetHome(interaction, BUDGET_KEYS.gang);
        return;
      }

      if (interaction.commandName === "jus") {
        if (!(await ensureBudgetPermission(interaction, BUDGET_KEYS.jus))) {
          return;
        }

        await sendBudgetHome(interaction, BUDGET_KEYS.jus);
        return;
      }

      if (interaction.commandName === "ميزانيه-الدوله") {
        if (!(await ensureBudgetPermission(interaction, BUDGET_KEYS.state))) {
          return;
        }

        await sendBudgetHome(interaction, BUDGET_KEYS.state);
        return;
      }

      if (interaction.commandName === "طاولة-تصنيع") {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي لفتح طاولة التصنيع.", ephemeral: true });
          return;
        }

        await interaction.reply({
          embeds: [buildCraftingHomeEmbed(account)],
          components: [createCraftingLevelMenu()],
          files: getCraftingImageFiles(),
          ephemeral: false
        });
        return;
      }

      if (interaction.commandName === "استخراج-طاولة-تصنيع") {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي لعرض طاولة التصنيع.", ephemeral: true });
          return;
        }

        const levelKey = interaction.options.getString("level", true);
        const level = CRAFTING_TABLE_LEVELS[levelKey];
        if (!level) {
          await interaction.reply({ content: "المستوى المطلوب غير موجود.", ephemeral: true });
          return;
        }

        const components = [];
        if (levelKey === CRAFTING_TABLE_LEVELS.level1.key) {
          components.push(createCraftingWeaponMenu(levelKey));
        }

        await interaction.reply({
          embeds: [buildCraftingLevelEmbed(levelKey, account)],
          components,
          files: getCraftingImageFiles(),
          ephemeral: false
        });
        return;
      }

      if (interaction.commandName === "اضافه-مال-ميزانيه" || interaction.commandName === "خصم-مال-ميزانيه") {
        const budgetKey = interaction.options.getString("budget", true);
        const amount = interaction.options.getInteger("amount", true);
        const type = interaction.commandName === "اضافه-مال-ميزانيه" ? "manual_add" : "manual_remove";

        if (!canUseSlashCommands(interaction.member)) {
          await interaction.reply({ content: `هذا الأمر متاح فقط لمن يملك الرتبة <@&${config.slashAccessRoleId}>.`, ephemeral: true });
          return;
        }

        const result = applyBudgetTransaction({
          budgetKey,
          type,
          amount,
          actorUserId: interaction.user.id,
          label: type === "manual_add" ? "إضافة يدوية" : "خصم يدوي",
          note: `أمر إداري بواسطة ${interaction.user.id}`
        });

        if (!result.ok) {
          await interaction.reply({
            content: result.error === "insufficient_budget_balance" ? "رصيد الميزانية أقل من المبلغ المطلوب." : "تعذر تنفيذ العملية على الميزانية.",
            ephemeral: true
          });
          return;
        }

        await interaction.reply(buildBudgetStatusPayload(budgetKey));
        return;
      }

      if (interaction.commandName === "account-bank") {
        await interaction.deferReply({ ephemeral: true });

        const bankName = interaction.options.getString("bank_name", true);
        const removedAccount = removeAccountByName(bankName);

        if (!removedAccount) {
          await interaction.editReply({ content: "لم يتم العثور على حساب بنكي بهذا الاسم." });
          return;
        }

        await sendAuditLog(client, config.auditChannelId, {
          title: "🏦 **حذف حساب بنكي نهائيًا**",
          description: "**تم حذف الحساب البنكي نهائيًا من النظام ويمكن لصاحبه إنشاء حساب جديد لاحقًا.**",
          fields: [
            { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **صاحب الحساب**", value: `**<@${removedAccount.discordUserId}>**`, inline: true },
            { name: "🪪 **الاسم البنكي**", value: `**${removedAccount.name}**`, inline: true },
            { name: "🆔 **رقم الحساب**", value: `**${removedAccount.accountNumber}**`, inline: true }
          ]
        });

        await interaction.editReply({
          content: `تم حذف الحساب البنكي الخاص بـ **${removedAccount.name}** نهائيًا، ويمكنه فتح حساب جديد الآن.`
        });
        return;
      }

      if (interaction.commandName === "add-car") {
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const vehicleName = interaction.options.getString("vehicle", true).trim();
        const account = getAccount(member.id);
        if (!account) {
          await interaction.editReply({ content: "لا يوجد لهذا الشخص حساب بنكي." });
          return;
        }

        registerVehicleName(vehicleName);
        addOwnedVehicle(member.id, vehicleName, {
          purchasePrice: getVehicleOffer(vehicleName).price,
          grantedBy: interaction.user.id,
          source: "admin_add"
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🚗 **إضافة مركبة يدويًا**",
          description: "**تمت إضافة مركبة إلى ممتلكات أحد الأعضاء يدويًا.**",
          fields: [
            { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **المستهدف**", value: `**<@${member.id}>**`, inline: true },
            { name: "🚘 **المركبة**", value: `**${vehicleName}**`, inline: true }
          ]
        });

        await interaction.editReply({ content: `تمت إضافة المركبة **${vehicleName}** إلى ${member}.` });
        return;
      }

      if (interaction.commandName === "remove-car") {
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const vehicleName = interaction.options.getString("vehicle", true).trim();
        const removedVehicle = removeOwnedVehicle(member.id, vehicleName);

        if (!removedVehicle) {
          await interaction.editReply({ content: "هذا الشخص لا يملك هذه المركبة." });
          return;
        }

        await sendAuditLog(client, config.auditChannelId, {
          title: "🧾 **سحب مركبة يدويًا**",
          description: "**تم سحب مركبة من ممتلكات أحد الأعضاء.**",
          fields: [
            { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **المستهدف**", value: `**<@${member.id}>**`, inline: true },
            { name: "🚘 **المركبة**", value: `**${removedVehicle.name}**`, inline: true }
          ]
        });

        await interaction.editReply({ content: `تم سحب المركبة **${removedVehicle.name}** من ${member}.` });
        return;
      }

      if (interaction.commandName === "car-price") {
        await interaction.deferReply({ ephemeral: true });

        const vehicleName = interaction.options.getString("vehicle", true).trim();
        const price = interaction.options.getInteger("price", true);

        registerVehicleName(vehicleName);
        setVehiclePrice(vehicleName, price);

        await sendAuditLog(client, config.auditChannelId, {
          title: "💵 **تحديث سعر مركبة**",
          description: "**تم تحديث سعر مركبة داخل المعرض.**",
          fields: [
            { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "🚘 **المركبة**", value: `**${vehicleName}**`, inline: true },
            { name: "💰 **السعر الجديد**", value: `**${price === 0 ? "مجاني" : formatCurrency(price)}**`, inline: true }
          ]
        });

        await interaction.editReply({
          content: price === 0
            ? `تم جعل المركبة **${vehicleName}** مجانية.`
            : `تم تحديد سعر المركبة **${vehicleName}** إلى **${formatCurrency(price)}**.`
        });
        return;
      }

      if (interaction.commandName === "check-weapon") {
        const robloxUsername = interaction.options.getString("roblox_username", true);
        const weaponCode = String(interaction.options.getString("weapon") || "M9").trim().toUpperCase();

        if (weaponCode !== "M9") {
          await interaction.reply({ content: "التحقق اليدوي الحالي يدعم سلاح M9 فقط.", ephemeral: true });
          return;
        }

        const guild = await client.guilds.fetch(config.guildId);
        const result = await verifyWeaponOwnership({
          guild,
          robloxUsername,
          weaponRoleId: config.m9RoleId,
          memberPrefix: config.guildMemberPrefix
        });

        await sendWeaponEnforcementAudit({
          sourceLabel: `manual_check_by_${interaction.user.id}`,
          robloxUsername,
          weaponCode,
          result
        });

        await interaction.reply({
          embeds: [
            buildPrivateNoticeEmbed({
              title: result.allowed ? "🛡️ تحقق ناجح" : "🚨 تم تنفيذ الفحص",
              description: result.allowed
                ? `**اللاعب \`${robloxUsername}\` معه صلاحية السلاح ولم تُطبق أي عقوبة.**`
                : `**اللاعب \`${robloxUsername}\` لا يملك صلاحية السلاح، وتم تنفيذ مسار العقوبة.**`
            })
          ],
          ephemeral: true
        });
        return;
      }

      if (interaction.commandName === "add-money" || interaction.commandName === "remove-money") {
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const amount = interaction.options.getInteger("amount", true);
        const result = await adjustBalance({
          targetUserId: member.id,
          amount,
          operationType: interaction.commandName === "add-money" ? "manual_add" : "manual_remove",
          actorId: interaction.user.id,
          reason: interaction.commandName === "add-money" ? "Admin add money command" : "Admin remove money command"
        });

        if (!result.ok) {
          await interaction.editReply({
            content: result.error === "insufficient_balance" ? "رصيد الشخص أقل من المبلغ المطلوب." : "لا يوجد لهذا الشخص حساب بنكي.",
          });
          return;
        }

        await sendAuditLog(client, config.auditChannelId, {
          title: interaction.commandName === "add-money" ? "💰 **إضافة فلوس يدويًا**" : "🏦 **خصم فلوس يدويًا**",
          description: "**تم تنفيذ عملية إدارية على الرصيد البنكي وتوثيقها بنجاح.**",
          fields: [
            { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **المستهدف**", value: `**<@${member.id}>**`, inline: true },
            buildBankAccountAuditField(result.account),
            { name: "💵 **المبلغ**", value: `**${amount.toLocaleString("en-US")} ريال**`, inline: true },
            { name: "💳 **الرصيد الحالي**", value: `**${result.account.balance.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await sendPoliceBankLog({
          title: interaction.commandName === "add-money" ? "💰 **إضافة إدارية إلى حساب مواطن**" : "🏦 **خصم إداري من حساب مواطن**",
          description: "**تم تسجيل عملية إدارية على حساب مواطن ضمن لوق الداخلية.**",
          fields: [
            { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            ...buildPoliceBankTargetAuditFields(result.account, member.id),
            { name: "💵 **المبلغ**", value: `**${formatCurrency(amount)}**`, inline: true },
            { name: "📌 **نوع العملية**", value: interaction.commandName === "add-money" ? "**إضافة**" : "**خصم**", inline: true }
          ]
        });

        await interaction.editReply({
          content: interaction.commandName === "add-money"
            ? `تمت إضافة ${amount.toLocaleString("en-US")} ريال إلى ${member}.`
            : `تم خصم ${amount.toLocaleString("en-US")} ريال من ${member}.`
        });
        return;
      }

      if (interaction.commandName === "معلومات") {
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const account = requireAccount(member.id);

        if (!account) {
          await interaction.editReply({
            content: "لا يوجد لهذا الشخص حساب بنكي مسجل."
          });
          return;
        }

        const ownedVehicles = listOwnedVehicles(member.id);
        const recentTransactions = listTransactionsForUser(member.id, 8);

        await interaction.editReply({
          embeds: [buildAccountInfoEmbedPolished({
            ...account,
            ownedVehicles,
            recentTransactions
          }, `<@${member.id}>`)]
        });
        return;
      }

      if (interaction.commandName === "رؤيه-مخالفات") {
        await interaction.deferReply({ ephemeral: false });

        const member = interaction.options.getUser("member");
        try {
          const payload = await buildFinesViewReplyPayload(member?.id || null);
          await interaction.editReply(payload);
          const reply = await interaction.fetchReply().catch(() => null);
          if (reply?.id && interaction.channelId) {
            activeFinesViewMessages.set(reply.id, {
              channelId: interaction.channelId,
              targetUserId: member?.id || null
            });
          }
        } catch (error) {
          console.error("Fines card failed:", error);
          await interaction.editReply({
            content: "تعذر إنشاء بطاقة المخالفات. تأكد من رفع صورة `360_20260428151402.png` أو `fines-view-template.png`."
          });
        }
        return;
      }

      if (interaction.commandName === "سحب-ممتلكات") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const reason = interaction.options.getString("reason", true);
        const account = getAccount(member.id);

        if (!account) {
          await interaction.editReply({ content: "هذا الشخص لا يملك حسابًا بنكيًا." });
          return;
        }

        if (account.assetsSeized) {
          await interaction.editReply({ content: "ممتلكات هذا الشخص محجوزة بالفعل." });
          return;
        }

        const snapshot = {
          cars: structuredClone(account.cars ?? {}),
          resources: structuredClone(account.resources ?? {}),
          weapons: structuredClone(account.weapons ?? {})
        };

        const updated = updateAccount(member.id, (current) => {
          current.assetsSeized = true;
          current.assetsSeizedReason = reason;
          current.assetsSeizedBy = interaction.user.id;
          current.assetsSeizedAt = new Date().toISOString();
          current.seizedAssetsSnapshot = snapshot;
          current.cars = {};
          current.resources = { coal: 0, copper: 0, iron: 0, aluminum: 0, sulfur: 0, plastic: 0 };
          current.weapons = {};
          return current;
        });

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        const memberTarget = guild ? await guild.members.fetch(member.id).catch(() => null) : null;
        await memberTarget?.roles.remove(config.m9RoleId).catch(() => null);
        await memberTarget?.roles.remove(COLT_ROLE_ID).catch(() => null);

        await sendPoliceBankLog({
          title: "📦 **سحب ممتلكات مواطن**",
          description: "**تم سحب ممتلكات مواطن بالكامل بأمر مباشر من الداخلية.**",
          fields: [
            { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            ...buildPoliceBankTargetAuditFields(updated, member.id),
            { name: "🚗 **عدد المركبات المسحوبة**", value: `**${Object.keys(snapshot.cars || {}).length}**`, inline: true },
            { name: "📝 **السبب**", value: `**${reason}**`, inline: false }
          ]
        });

        await client.users.fetch(member.id).then((user) => user.send({ embeds: [buildAssetsSeizedDmEmbedPolished({ executorLabel: `<@${interaction.user.id}>`, reason })] }).catch(() => null)).catch(() => null);
        await interaction.editReply({ content: `تم سحب ممتلكات <@${member.id}> بالكامل.` });
        return;
      }

      if (interaction.commandName === "سحب-موارد") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.options.getUser("member", true);
        const resourceKey = interaction.options.getString("resource", true);
        const amount = interaction.options.getInteger("amount");
        const zero = interaction.options.getBoolean("zero") || false;
        const account = getAccount(member.id);

        if (!account) {
          await interaction.editReply({ content: "هذا الشخص لا يملك حسابًا بنكيًا." });
          return;
        }

        if (!RESOURCE_CATALOG[resourceKey]) {
          await interaction.editReply({ content: "المورد المطلوب غير صحيح." });
          return;
        }

        if (!zero && (!Number.isFinite(amount) || amount <= 0)) {
          await interaction.editReply({ content: "حدد كمية صحيحة أو استخدم خيار التصفير." });
          return;
        }

        const beforeAmount = Number(account.resources?.[resourceKey] || 0);
        const removedAmount = zero ? beforeAmount : Math.min(beforeAmount, Number(amount));

        const updated = updateAccount(member.id, (current) => {
          current.resources ??= {};
          current.resources[resourceKey] = zero ? 0 : Math.max(0, Number(current.resources?.[resourceKey] || 0) - Number(amount));
          return current;
        });

        await sendPoliceBankLog({
          title: zero ? "🧹 **تصفير مورد لمواطن**" : "📦 **سحب مورد من مواطن**",
          description: "**تم تنفيذ إجراء مباشر على موارد مواطن.**",
          fields: [
            { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            ...buildPoliceBankTargetAuditFields(updated, member.id),
            { name: "⛏️ **المورد**", value: `**${RESOURCE_CATALOG[resourceKey].label}**`, inline: true },
            { name: "📉 **قبل**", value: `**${beforeAmount}**`, inline: true },
            { name: "📥 **المسحوب**", value: `**${removedAmount}**`, inline: true },
            { name: "📦 **بعد**", value: `**${updated.resources?.[resourceKey] ?? 0}**`, inline: true }
          ]
        });

        await interaction.reply({
          content: zero
            ? `تم تصفير مورد **${RESOURCE_CATALOG[resourceKey].label}** لدى ${member}.`
            : `تم سحب **${removedAmount}** من **${RESOURCE_CATALOG[resourceKey].label}** لدى ${member}.`,
          ephemeral: true
        });
        return;
      }

      if (interaction.commandName === "اضافه-سلاح") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }

        const member = interaction.options.getUser("member", true);
        const weaponKey = interaction.options.getString("weapon", true);
        const mode = interaction.options.getString("mode", true);
        const permanent = mode === "permanent";
        const account = getAccount(member.id);
        if (!account) {
          await interaction.reply({ content: "هذا الشخص لا يملك حسابًا بنكيًا.", ephemeral: true });
          return;
        }

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        const memberTarget = guild ? await guild.members.fetch(member.id).catch(() => null) : null;
        if (!memberTarget) {
          await interaction.reply({ content: "تعذر العثور على العضو داخل السيرفر.", ephemeral: true });
          return;
        }

        const roleId = weaponKey === "m9" ? config.m9RoleId : COLT_ROLE_ID;
        const weaponLabel = weaponKey === "m9" ? "M9" : "Colt";
        const expiresAt = permanent ? null : getRandomWeaponExpiryDate();

        if (roleId) {
          await memberTarget.roles.add(roleId).catch(() => null);
        }

        const updated = updateAccount(member.id, (current) => {
          current.weapons ??= {};
          current.weapons[weaponKey] = {
            purchasedAt: new Date().toISOString(),
            craftedAt: new Date().toISOString(),
            expiresAt,
            active: true,
            brokenAt: null,
            permanent
          };
          return current;
        });

        appendTransaction({
          discordUserId: member.id,
          robloxUsername: updated?.robloxUsername,
          type: "weapon_admin_grant",
          amount: 0,
          direction: "credit",
          balanceAfter: updated?.balance ?? 0,
          metadata: {
            weaponKey,
            grantedBy: interaction.user.id,
            grantMode: permanent ? "permanent" : "temporary"
          }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🔫 **إضافة سلاح يدويًا**",
          description: "**تمت إضافة سلاح يدويًا مع الرتبة الخاصة به.**",
          fields: [
            { name: "👤 **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **المستهدف**", value: `**<@${member.id}>**`, inline: true },
            { name: "🔫 **السلاح**", value: `**${weaponLabel}**`, inline: true },
            { name: "⏱️ **المدة**", value: permanent ? "**لا نهائي**" : "**مؤقت**", inline: true }
          ]
        });

        await memberTarget.send({
          embeds: [buildWeaponPurchasedDmEmbed({ expiresAt, permanent, weaponLabel })]
        }).catch(() => null);

        await interaction.reply({
          content: `تمت إضافة سلاح **${weaponLabel}** إلى ${member} بنوع **${permanent ? "لا نهائي" : "مؤقت"}**.`,
          ephemeral: true
        });
        return;
      }

      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith("car_select:")) {
      const vehicleName = interaction.values[0];
      const offer = getVehicleOffer(vehicleName);

      if (!offer.name) {
        await interaction.reply({ content: "تعذر تحديد المركبة المطلوبة.", ephemeral: true });
        return;
      }

      pendingCarPurchases.set(interaction.user.id, offer.name);
      await interaction.reply({
        embeds: [buildCarPurchaseConfirmEmbed(offer)],
        components: [buildCarPurchaseButtons()],
        ephemeral: true
      });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "fine_remove_select") {
      const fineId = interaction.values[0];
      const removed = removeFine(fineId);
      if (!removed) {
        await interaction.reply({ content: "المخالفة غير موجودة.", ephemeral: true });
        return;
      }

      await sendAuditLog(client, config.auditChannelId, {
        title: "🗑️ **إزالة مخالفة**",
        description: "**تمت إزالة مخالفة من النظام وتسجيل العملية بنجاح.**",
        fields: [
          { name: "👤 **المسؤول**", value: `**<@${interaction.user.id}>**`, inline: true },
          { name: "📨 **المخالف**", value: `**<@${removed.targetUserId}>**`, inline: true },
          { name: "🪪 **رقم المخالفة**", value: `**#${removed.fineId}**`, inline: true },
          { name: "📝 **السبب**", value: `**${removed.reason}**`, inline: false }
        ]
      });

      await refreshActiveFinesViews(removed.targetUserId);

      await interaction.update({
        content: `تمت إزالة المخالفة #${removed.fineId} بنجاح.`,
        embeds: [],
        components: []
      });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "crafting_level_select") {
      const account = requireAccount(interaction.user.id);
      if (!account) {
        await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
        return;
      }

      const levelKey = interaction.values[0];
      if (levelKey === "refresh") {
        await interaction.reply({
          embeds: [buildCraftingHomeEmbed(account)],
          components: [createCraftingLevelMenu()],
          files: getCraftingImageFiles(),
          ephemeral: true
        });
        return;
      }
      const level = CRAFTING_TABLE_LEVELS[levelKey];
      if (!level) {
        await interaction.reply({ content: "مستوى الطاولة غير صالح.", ephemeral: true });
        return;
      }

      if (hasCraftingTable(account, 1) && levelKey === CRAFTING_TABLE_LEVELS.level1.key) {
        await interaction.reply({
          embeds: [buildCraftingLevelEmbed(levelKey, account)],
          components: [createCraftingWeaponMenu(levelKey)],
          files: getCraftingImageFiles(),
          ephemeral: true
        });
        return;
      }

      const levelComponents = [];
      if (level.purchasable) {
        levelComponents.push(buildCraftingStartButtons(levelKey));
      }

      await interaction.reply({
        embeds: [buildCraftingLevelEmbed(levelKey, account)],
        components: levelComponents,
        files: level.purchasable ? getCraftingImageFiles() : [],
        ephemeral: true
      });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "crafting_weapon_select") {
      const account = requireAccount(interaction.user.id);
      const availableWeaponKeys = new Set(getCraftingWeaponsForLevel("level1").map((weapon) => weapon.key));
      if (!account || !hasCraftingTable(account, 1)) {
        await interaction.reply({ content: "أنت لا تملك طاولة تصنيع مستوى أول حتى الآن.", ephemeral: true });
        return;
      }

      const weaponKey = interaction.values[0];
      if (!CRAFTABLE_WEAPONS[weaponKey] || !availableWeaponKeys.has(weaponKey)) {
        await interaction.reply({ content: "السلاح المطلوب غير صالح.", ephemeral: true });
        return;
      }

      await interaction.reply({
        embeds: [buildCraftingWeaponEmbed(weaponKey)],
        components: [buildCraftingWeaponButtons(weaponKey)],
        files: getCraftingImageFiles(),
        ephemeral: true
      });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "resources_main_menu") {
      const account = requireAccount(interaction.user.id);
      if (!account) {
        await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
        return;
      }

      const action = interaction.values[0];
      if (action === "inventory") {
        try {
          const inventoryCard = await buildResourceInventoryCardAttachment(
            account,
            account.name || interaction.member?.displayName || interaction.user.displayName || interaction.user.username
          );
          await interaction.reply({
            files: [inventoryCard],
            ephemeral: true
          });
        } catch (error) {
          console.error("Resource inventory card failed:", error);
          await interaction.reply({
            content: "تعذر إنشاء بطاقة الموارد. تأكد من رفع صورة `resource-inventory-template-vertical.png` داخل مجلد assets.",
            ephemeral: true
          });
        }
        return;
      }

      if (action === "shop") {
        await interaction.reply({
          embeds: [buildGun2EmbedPolished()],
          components: [createResourceShopMenu()],
          ephemeral: true
        });
        return;
      }

      if (action === "transfer") {
        await interaction.showModal(createResourceTransferModal());
        return;
      }

      if (action === "gather") {
        const cooldownEndsAt = resourceMiniGameCooldowns.get(interaction.user.id) || 0;
        if (cooldownEndsAt > Date.now()) {
          await interaction.reply({
            content: `لا يمكنك بدء ميني قيم الموارد الآن. الموعد القادم <t:${Math.floor(cooldownEndsAt / 1000)}:R>.`,
            ephemeral: true
          });
          return;
        }

        const questionId = `${interaction.user.id}_${Date.now()}`;
        const session = buildResourceMiniGameSession(interaction.user.id);
        const question = session.questions[0];
        resourceMiniGameCooldowns.set(interaction.user.id, Date.now() + RESOURCE_MINI_GAME_COOLDOWN_MS);
        activeResourceMiniGames.set(questionId, {
          ...session,
          correctValue: question.correctValue,
          expiresAt: Date.now() + question.timeLimitSec * 1000
        });

        await interaction.reply({
          embeds: [buildResourceGatherEmbed(question, 1, session.totalRounds)],
          components: createResourceGatherButtons(questionId, question),
          ephemeral: true
        });
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "resource_shop_menu") {
      const selected = interaction.values[0];
      if (selected === "inventory") {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        try {
          const inventoryCard = await buildResourceInventoryCardAttachment(
            account,
            account.name || interaction.member?.displayName || interaction.user.displayName || interaction.user.username
          );

          await interaction.reply({
            files: [inventoryCard],
            ephemeral: true
          });
        } catch (error) {
          console.error("Resource inventory card failed:", error);
          await interaction.reply({
            content: "تعذر إنشاء بطاقة الموارد. تأكد من رفع صورة `resource-inventory-template-vertical.png` داخل مجلد assets.",
            ephemeral: true
          });
        }
        return;
      }

      await interaction.showModal(createResourceModal(selected));
      return;
    }

    if (interaction.isButton() && interaction.customId.startsWith("resource_gather_answer:")) {
      const [, questionId, selectedValue] = interaction.customId.split(":");
      const session = activeResourceMiniGames.get(questionId);
      if (!session || session.userId !== interaction.user.id) {
        await interaction.reply({ content: "انتهت صلاحية هذا التحدي.", ephemeral: true });
        return;
      }

      if (Number(session.expiresAt || 0) <= Date.now()) {
        activeResourceMiniGames.delete(questionId);
        await interaction.update({
          content: "انتهى وقت الإجابة لهذه الجولة. يمكنك المحاولة من جديد بعد انتهاء فترة التهدئة.",
          embeds: [],
          components: []
        });
        return;
      }

      if (String(selectedValue) !== String(session.correctValue)) {
        activeResourceMiniGames.delete(questionId);
        await interaction.update({
          content: "لم توفق هذه المرة. يجب الفوز في الجولات الثلاث كاملة للحصول على المكافأة.",
          embeds: [],
          components: []
        });
        return;
      }

      const completedRound = session.round + 1;
      if (completedRound < session.totalRounds) {
        session.round = completedRound;
        const nextQuestion = session.questions[session.round];
        session.correctValue = nextQuestion.correctValue;
        session.expiresAt = Date.now() + nextQuestion.timeLimitSec * 1000;
        activeResourceMiniGames.set(questionId, session);

        await interaction.update({
          embeds: [
            buildResourceRoundPassedEmbed(completedRound, session.totalRounds),
            buildResourceGatherEmbed(nextQuestion, session.round + 1, session.totalRounds)
          ],
          components: createResourceGatherButtons(questionId, nextQuestion),
          content: null
        });
        return;
      }

      activeResourceMiniGames.delete(questionId);
      const rewards = rollResourceRewards();
      const updatedAccount = updateAccount(interaction.user.id, (current) => {
        for (const [resourceKey, amount] of Object.entries(rewards)) {
          current.resources[resourceKey] += amount;
        }
        return current;
      });

      const totalRewardAmount = Object.values(rewards).reduce((sum, amount) => sum + Number(amount || 0), 0);
      appendTransaction({
        discordUserId: interaction.user.id,
        robloxUsername: updatedAccount?.robloxUsername,
        type: "resource_gather_reward",
        amount: totalRewardAmount,
        direction: "credit",
        balanceAfter: updatedAccount?.balance ?? 0,
        metadata: {
          rewards
        }
      });

      await sendAuditLog(client, config.auditChannelId, {
        title: "⛏️ **إضافة موارد من الميني قيم**",
        description: "**تمت إضافة موارد جديدة إلى حساب أحد اللاعبين بعد الفوز في ميني قيم الموارد.**",
        fields: [
          { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
          { name: "📛 **الاسم البنكي**", value: `**${updatedAccount?.name || "غير مسجل"}**`, inline: true },
          { name: "🎮 **يوزر روبلوكس**", value: `**${updatedAccount?.robloxUsername || "غير مسجل"}**`, inline: true },
          {
            name: "🎁 **الموارد المضافة**",
            value: Object.entries(rewards).map(([key, amount]) => `• ${RESOURCE_CATALOG[key]?.emoji || "📦"} ${RESOURCE_CATALOG[key]?.label || key}: **${amount}**`).join("\n"),
            inline: false
          },
          {
            name: "📦 **الموارد الحالية**",
            value: [
              `• ${RESOURCE_CATALOG.coal.emoji} ${RESOURCE_CATALOG.coal.label}: **${updatedAccount?.resources?.coal ?? 0}**`,
              `• ${RESOURCE_CATALOG.copper.emoji} ${RESOURCE_CATALOG.copper.label}: **${updatedAccount?.resources?.copper ?? 0}**`,
              `• ${RESOURCE_CATALOG.iron.emoji} ${RESOURCE_CATALOG.iron.label}: **${updatedAccount?.resources?.iron ?? 0}**`,
              `• ${RESOURCE_CATALOG.aluminum.emoji} ${RESOURCE_CATALOG.aluminum.label}: **${updatedAccount?.resources?.aluminum ?? 0}**`,
              `• ${RESOURCE_CATALOG.sulfur.emoji} ${RESOURCE_CATALOG.sulfur.label}: **${updatedAccount?.resources?.sulfur ?? 0}**`,
              `• ${RESOURCE_CATALOG.plastic.emoji} ${RESOURCE_CATALOG.plastic.label}: **${updatedAccount?.resources?.plastic ?? 0}**`
            ].join("\n"),
            inline: false
          }
        ]
      });

      try {
        const rewardCard = await buildResourceRewardCardAttachment(
          { resources: rewards },
          updatedAccount?.name || interaction.member?.displayName || interaction.user.username
        );

        await interaction.user.send({
          embeds: [
            buildResourceRewardDmEmbed(rewards).setImage("attachment://resource-reward-card.png")
          ],
          files: [rewardCard]
        }).catch(() => null);
      } catch (error) {
        console.error("Resource reward card failed:", error);
        await interaction.user.send({
          embeds: [buildResourceRewardDmEmbed(rewards)]
        }).catch(() => null);
      }

      await interaction.update({
        content: "✅ فزت في الجولات الثلاث كلها. راجع الخاص لمعرفة الغنائم التي حصلت عليها.",
        embeds: [],
        components: []
      });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith("budget_menu:")) {
      const value = interaction.values[0];
      const [rawAction, budgetKey] = value.split(":");
      const action = rawAction.replace("budget_", "");
      rememberBudgetSourceMessage(interaction, budgetKey);

      if (action === "add") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "deposit"))) {
          return;
        }

        await interaction.showModal(createBudgetAmountModal(budgetKey, "deposit"));
        return;
      }

      if (action === "withdraw") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "withdraw"))) {
          return;
        }

        await interaction.showModal(createBudgetAmountModal(budgetKey, "withdraw"));
        return;
      }

      if (action === "transfer") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "transfer"))) {
          return;
        }

        await interaction.showModal(createBudgetTransferModal(budgetKey));
        return;
      }

      if (action === "logs") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, budgetKey === BUDGET_KEYS.gang ? "deposit" : "manage"))) {
          return;
        }

        await interaction.reply({
          embeds: [buildBudgetLogsEmbed(getBudgetDefinition(budgetKey), listBudgetTransactions(budgetKey))],
          ephemeral: true
        });
        return;
      }

      if (action === "purchase_sector") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "purchase"))) {
          return;
        }

        pendingBudgetDrafts.set(interaction.user.id, {
          budgetKey,
          type: "police_sector",
          addons: []
        });
        const draft = buildPoliceSectorDraft(interaction.user.id, budgetKey);
        await interaction.reply({
          embeds: [draft.embed],
          components: draft.components,
          ephemeral: true
        });
        return;
      }

      if (action === "purchase_military") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "purchase"))) {
          return;
        }

        await interaction.reply({
          embeds: [
            buildBudgetPurchaseDraftEmbed({
              definition: getBudgetDefinition(budgetKey),
              title: "🪖 شراء عتاد عسكري",
              description: "**اختر النوع الذي تريد اعتماده من الميزانية.**",
              totalPrice: 0,
              lines: [
                `• ${POLICE_MILITARY_ITEMS.heavy_weapons.label}: ${formatBudgetCurrency(POLICE_MILITARY_ITEMS.heavy_weapons.price)}`,
                `• ${POLICE_MILITARY_ITEMS.heavy_gear.label}: ${formatBudgetCurrency(POLICE_MILITARY_ITEMS.heavy_gear.price)}`
              ]
            })
          ],
          components: [
            buildSinglePurchaseMenu(
              `budget_pick_military:${budgetKey}`,
              Object.values(POLICE_MILITARY_ITEMS)
            )
          ],
          ephemeral: true
        });
        return;
      }

      if (action === "purchase_jus") {
        if (!(await ensureBudgetPermission(interaction, budgetKey, "purchase"))) {
          return;
        }

        await interaction.reply({
          embeds: [
            buildBudgetPurchaseDraftEmbed({
              definition: getBudgetDefinition(budgetKey),
              title: "⚖️ شراء للعدل",
              description: "**اختر نوع الشراء ثم أكد العملية في الخطوة التالية.**",
              totalPrice: 0,
              lines: [
                `• ${JUS_PURCHASE_ITEMS.vehicle.label}: ${formatBudgetCurrency(JUS_PURCHASE_ITEMS.vehicle.price)}`,
                `• ${JUS_PURCHASE_ITEMS.outfit.label}: ${formatBudgetCurrency(JUS_PURCHASE_ITEMS.outfit.price)}`
              ]
            })
          ],
          components: [
            buildSinglePurchaseMenu(
              "budget_pick_jus_purchase",
              Object.values(JUS_PURCHASE_ITEMS)
            )
          ],
          ephemeral: true
        });
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "budget_sector_addons") {
      const current = pendingBudgetDrafts.get(interaction.user.id) ?? {
        budgetKey: BUDGET_KEYS.police,
        type: "police_sector",
        addons: []
      };
      current.addons = [...new Set([...(current.addons || []), ...interaction.values])];
      pendingBudgetDrafts.set(interaction.user.id, current);
      const draft = buildPoliceSectorDraft(interaction.user.id, current.budgetKey);
      await interaction.update({ embeds: [draft.embed], components: draft.components });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "budget_sector_remove_addons") {
      const current = pendingBudgetDrafts.get(interaction.user.id);
      if (!current) {
        await interaction.reply({ content: "لا يوجد طلب شراء نشط.", ephemeral: true });
        return;
      }

      current.addons = (current.addons || []).filter((key) => !interaction.values.includes(key));
      pendingBudgetDrafts.set(interaction.user.id, current);
      const draft = buildPoliceSectorDraft(interaction.user.id, current.budgetKey);
      await interaction.update({ embeds: [draft.embed], components: draft.components });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith("budget_pick_military:")) {
      const budgetKey = interaction.customId.split(":")[1];
      const draft = buildSingleBudgetPurchaseDraft({
        budgetKey,
        purchaseType: "police_military",
        itemKey: interaction.values[0]
      });
      pendingBudgetDrafts.set(interaction.user.id, {
        budgetKey,
        type: "police_military",
        itemKey: interaction.values[0]
      });
      await interaction.update({ embeds: [draft.embed], components: draft.components });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "budget_pick_jus_purchase") {
      const draft = buildSingleBudgetPurchaseDraft({
        budgetKey: BUDGET_KEYS.jus,
        purchaseType: "jus_purchase",
        itemKey: interaction.values[0]
      });
      pendingBudgetDrafts.set(interaction.user.id, {
        budgetKey: BUDGET_KEYS.jus,
        type: "jus_purchase",
        itemKey: interaction.values[0]
      });
      await interaction.update({ embeds: [draft.embed], components: draft.components });
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "bank_menu") {
      const action = interaction.values[0];

      if (action === BANK_ACTIONS.create) {
        if (getAccount(interaction.user.id)) {
          await interaction.reply({ content: "حسابك البنكي موجود بالفعل.", ephemeral: true });
          return;
        }

        await interaction.showModal(createAccountModal());
        return;
      }

      if (action === BANK_ACTIONS.balance) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي بعد.", ephemeral: true });
          return;
        }

        try {
          const balanceCard = await buildBankBalanceCardAttachment(account);
          await interaction.reply({
            files: [balanceCard],
            ephemeral: true
          });
        } catch (error) {
          console.error("Bank balance card failed:", error);
          await interaction.reply({
            embeds: [buildBalanceEmbedPolished(account, interaction.member)],
            ephemeral: true
          });
        }
        return;
      }

      if (action === BANK_ACTIONS.salary) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي بعد.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "استلام الراتب"))) {
          return;
        }

        const salaryRole = getHighestSalaryRole(interaction.member);
        if (!salaryRole) {
          await interaction.reply({ content: "لا توجد لديك رتبة مستحقة للراتب حاليًا.", ephemeral: true });
          return;
        }

        const schedule = getSalarySchedule(salaryRole.amount);
        const nextClaimText = getNextSalaryClaimText(account, salaryRole.roleId, salaryRole.amount);
        if (nextClaimText) {
          await interaction.reply({
            embeds: [
              buildPrivateNoticeEmbed({
                title: "⏳ الراتب غير متاح الآن",
                description: [
                  `**الرتبة المعتمدة:** <@&${salaryRole.roleId}>`,
                  `**نوع الراتب:** ${schedule.label}`,
                  `**قيمة الراتب:** ${formatCurrency(salaryRole.amount)}`,
                  `**يمكنك الاستلام مرة أخرى:** ${nextClaimText}`
                ].join("\n")
              })
            ],
            ephemeral: true
          });
          return;
        }

        const beforeBalance = Number(account.balance || 0);
        const updatedAccount = updateAccount(interaction.user.id, (current) => {
          current.balance += salaryRole.amount;
          current.salaryClaims ??= {};
          current.salaryClaims[salaryRole.roleId] = new Date().toISOString();
          return current;
        });

        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "salary_claim",
          amount: salaryRole.amount,
          direction: "credit",
          balanceAfter: updatedAccount.balance,
          metadata: {
            roleId: salaryRole.roleId,
            schedule: schedule.key
          }
        });

        await interaction.reply({
          embeds: [
            buildPrivateNoticeEmbed({
              title: "💼 تم استلام الراتب",
              description: [
                `**الرتبة المعتمدة:** <@&${salaryRole.roleId}>`,
                `**نوع الراتب:** ${schedule.label}`,
                `**قيمة الراتب:** ${formatCurrency(salaryRole.amount)}`,
                `**الرصيد الحالي:** ${formatCurrency(updatedAccount.balance)}`
              ].join("\n"),
              color: 0x1f6b45
            })
          ],
          ephemeral: true
        });

        await interaction.user.send({
          embeds: [
            buildSalaryReceiptDmEmbed({
              amount: salaryRole.amount,
              beforeBalance,
              afterBalance: updatedAccount.balance,
              roleId: salaryRole.roleId,
              scheduleLabel: schedule.label
            })
          ]
        }).catch(() => null);

        await sendAuditLog(client, config.auditChannelId, {
          title: "💼 **استلام راتب**",
          description: "**تمت إضافة راتب العضو إلى حسابه البنكي بحسب أعلى رتبة مستحقة.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🪪 **الرتبة**", value: `**<@&${salaryRole.roleId}>**`, inline: true },
            { name: "💵 **الراتب**", value: `**${formatCurrency(salaryRole.amount)}**`, inline: true },
            { name: "🕒 **النوع**", value: `**${schedule.label}**`, inline: true }
          ]
        });

        await sendPoliceBankLog({
          title: "💼 **إيداع راتب لمواطن**",
          description: "**تم تسجيل راتب جديد دخل إلى حساب مواطن.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "💵 **المبلغ الداخل**", value: `**${formatCurrency(salaryRole.amount)}**`, inline: true },
            { name: "💳 **الرصيد الحالي**", value: `**${formatCurrency(updatedAccount.balance)}**`, inline: true },
            { name: "🪪 **الرتبة**", value: `**<@&${salaryRole.roleId}>**`, inline: true }
          ]
        });
        return;
      }

      if (action === BANK_ACTIONS.transfer) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي لإجراء التحويل.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "تحويل الرصيد"))) {
          return;
        }

        await interaction.showModal(createTransferModal());
        return;
      }

      if (action === BANK_ACTIONS.loan) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي لطلب قرض.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "طلب القرض"))) {
          return;
        }

        await interaction.showModal(createLoanModal(account.accountNumber));
        return;
      }

      if (action === BANK_ACTIONS.payFine) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "ظ„ط§ ظٹظˆط¬ط¯ ظ„ط¯ظٹظƒ ط­ط³ط§ط¨ ط¨ظ†ظƒظٹ.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "سداد المخالفات"))) {
          return;
        }

        await interaction.showModal(createPayFineModal());
        return;
      }

      if (action === BANK_ACTIONS.removeHold) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "رفع إيقاف الخدمات"))) {
          return;
        }
        await interaction.showModal(createRemoveHoldRequestModal());
        return;
      }

      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId === "police_bank_withdraw" || interaction.customId === "police_bank_freeze" || interaction.customId === "police_bank_unfreeze" || interaction.customId === "police_bank_seize_assets" || interaction.customId === "police_bank_release_assets") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }

        if (interaction.customId === "police_bank_withdraw") {
          await interaction.showModal(createPoliceBankWithdrawModal());
          return;
        }
        if (interaction.customId === "police_bank_freeze") {
          await interaction.showModal(createPoliceBankFreezeModal());
          return;
        }
        if (interaction.customId === "police_bank_unfreeze") {
          await interaction.showModal(createPoliceBankUnfreezeModal());
          return;
        }
        if (interaction.customId === "police_bank_seize_assets") {
          await interaction.showModal(createPoliceBankSeizeAssetsModal());
          return;
        }
        if (interaction.customId === "police_bank_release_assets") {
          await interaction.showModal(createPoliceBankReleaseAssetsModal());
          return;
        }
      }

      if (interaction.customId.startsWith("budget_logs_button:")) {
        const budgetKey = interaction.customId.split(":")[1];
        if (!(await ensureBudgetPermission(interaction, budgetKey, budgetKey === BUDGET_KEYS.gang ? "deposit" : "manage"))) {
          return;
        }

        await interaction.reply({
          embeds: [buildBudgetLogsEmbed(getBudgetDefinition(budgetKey), listBudgetTransactions(budgetKey))],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId.startsWith("car_page_prev:")) {
        const currentPage = Number(interaction.customId.split(":")[1] || 0);
        await sendCarHome(interaction, currentPage - 1, "update");
        return;
      }

      if (interaction.customId.startsWith("car_page_next:")) {
        const currentPage = Number(interaction.customId.split(":")[1] || 0);
        await sendCarHome(interaction, currentPage + 1, "update");
        return;
      }

      if (interaction.customId === CAR_ACTIONS.showOwned) {
        await respondWithOwnedCars(interaction, interaction.user.id);
        return;
      }

      if (interaction.customId === CAR_ACTIONS.sellOpen) {
        await interaction.showModal(createCarSaleModal());
        return;
      }

      if (interaction.customId === CAR_ACTIONS.cancelPurchase) {
        pendingCarPurchases.delete(interaction.user.id);
        await interaction.update({
          content: "تم إلغاء عملية شراء المركبة.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId === CAR_ACTIONS.confirmPurchase) {
        const vehicleName = pendingCarPurchases.get(interaction.user.id);
        if (!vehicleName) {
          await interaction.reply({ content: "انتهت صلاحية طلب الشراء. اختر المركبة من جديد.", ephemeral: true });
          return;
        }

        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        if (userOwnsVehicle(interaction.user.id, vehicleName)) {
          pendingCarPurchases.delete(interaction.user.id);
          await interaction.reply({ content: "هذه المركبة مسجلة لديك بالفعل.", ephemeral: true });
          return;
        }

        const offer = getVehicleOffer(vehicleName);
        if (!offer.isFree && account.balance < offer.price) {
          await interaction.reply({ content: "رصيدك البنكي لا يكفي لشراء هذه المركبة.", ephemeral: true });
          return;
        }

        if (!offer.isFree) {
          updateAccount(interaction.user.id, (current) => {
            current.balance -= offer.price;
            return current;
          });
        }

        addOwnedVehicle(interaction.user.id, offer.name, {
          purchasePrice: offer.price,
          grantedBy: interaction.user.id,
          source: "purchase"
        });
        pendingCarPurchases.delete(interaction.user.id);

        const updatedAccount = getAccount(interaction.user.id);

        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "vehicle_purchase",
          amount: offer.price,
          direction: offer.isFree ? "none" : "debit",
          balanceAfter: updatedAccount.balance,
          metadata: {
            vehicleName: offer.name,
            isFree: offer.isFree
          }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🚗 **شراء مركبة**",
          description: "**تم شراء مركبة وإضافتها إلى ممتلكات العضو.**",
          fields: [
            { name: "👤 **المشتري**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🚘 **المركبة**", value: `**${offer.name}**`, inline: true },
            { name: "💵 **السعر**", value: `**${offer.isFree ? "مجاني" : formatCurrency(offer.price)}**`, inline: true },
            { name: "💳 **الرصيد بعد الشراء**", value: `**${formatCurrency(updatedAccount.balance)}**`, inline: true }
          ]
        });

        await interaction.update({
          content: offer.isFree
            ? `تم تسجيل المركبة **${offer.name}** ضمن ممتلكاتك مجانًا.`
            : `تم شراء المركبة **${offer.name}** مقابل **${formatCurrency(offer.price)}**.`,
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("budget_cancel_sector:")) {
        pendingBudgetDrafts.delete(interaction.user.id);
        await interaction.update({
          content: "تم إلغاء طلب شراء عتاد القطاع.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("budget_cancel:")) {
        pendingBudgetDrafts.delete(interaction.user.id);
        await interaction.update({
          content: "تم إلغاء العملية.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("budget_confirm_sector:")) {
        const budgetKey = interaction.customId.split(":")[1];
        const draft = buildPoliceSectorDraft(interaction.user.id, budgetKey);
        const result = applyBudgetTransaction({
          budgetKey,
          type: "purchase",
          amount: draft.totalPrice,
          actorUserId: interaction.user.id,
          label: "شراء عتاد قطاع",
          note: [
            "عتاد قطاع أساسي",
            ...draft.addons.map((key) => POLICE_SECTOR_ADDONS[key]?.label).filter(Boolean)
          ].join(" + ")
        });

        if (!result.ok) {
          await interaction.reply({ content: "رصيد الميزانية لا يكفي لإتمام هذا الطلب.", ephemeral: true });
          return;
        }

        await interaction.user.send({
          embeds: [
            buildBudgetPurchaseDmEmbed({
              definition: getBudgetDefinition(budgetKey),
              title: "تمت إضافة عتاد قطاع إلى طلبك",
              items: [
                "عتاد قطاع أساسي",
                ...draft.addons.map((key) => POLICE_SECTOR_ADDONS[key]?.label).filter(Boolean)
              ],
              totalPrice: draft.totalPrice
            })
          ]
        }).catch(() => null);

        pendingBudgetDrafts.delete(interaction.user.id);
        await refreshBudgetSourceMessage(
          interaction.user.id,
          budgetKey,
          `✅ تم اعتماد الطلب وخصم **${formatBudgetCurrency(draft.totalPrice)}** من **${getBudgetLabel(budgetKey)}**.`
        );
        const payload = buildBudgetStatusPayload(budgetKey, "", false);
        payload.content = null;
        delete payload.ephemeral;
        await interaction.update(payload);
        return;
      }

      if (interaction.customId.startsWith("budget_confirm:")) {
        const [, budgetKey, purchaseType] = interaction.customId.split(":");
        const current = pendingBudgetDrafts.get(interaction.user.id);
        if (!current || current.budgetKey !== budgetKey || current.type !== purchaseType) {
          await interaction.reply({ content: "انتهت صلاحية الطلب أو لم يعد موجودًا.", ephemeral: true });
          return;
        }

        if (purchaseType === "jus_finance_action") {
          if (current.action === "deposit") {
            const senderAccount = requireAccount(interaction.user.id);
            if (!senderAccount || senderAccount.balance < current.amount) {
              await interaction.reply({ content: "رصيدك الشخصي لا يكفي.", ephemeral: true });
              return;
            }

            updateAccount(interaction.user.id, (record) => {
              record.balance -= current.amount;
              return record;
            });

            applyBudgetTransaction({
              budgetKey,
              type: "deposit",
              amount: current.amount,
              actorUserId: interaction.user.id,
              label: "إيداع في الميزانية",
              note: "إيداع مؤكد للعدل"
            });
          } else {
            const result = applyBudgetTransaction({
              budgetKey,
              type: "withdraw",
              amount: current.amount,
              actorUserId: interaction.user.id,
              label: "سحب من الميزانية",
              note: "سحب مؤكد للعدل"
            });

            if (!result.ok) {
              await interaction.reply({ content: "رصيد الميزانية لا يكفي.", ephemeral: true });
              return;
            }

            updateAccount(interaction.user.id, (record) => {
              record.balance += current.amount;
              return record;
            });
          }

          pendingBudgetDrafts.delete(interaction.user.id);
          await refreshBudgetSourceMessage(
            interaction.user.id,
            budgetKey,
            `✅ تم اعتماد العملية و${current.action === "deposit" ? "إيداع" : "سحب"} **${formatBudgetCurrency(current.amount)}** بنجاح.`
          );
          const payload = buildBudgetStatusPayload(budgetKey, "", false);
          payload.content = null;
          delete payload.ephemeral;
          await interaction.update(payload);
          return;
        }

        if (purchaseType === "jus_transfer_action") {
          const result = applyBudgetTransaction({
            budgetKey,
            type: "transfer",
            amount: current.amount,
            actorUserId: interaction.user.id,
            targetUserId: current.targetUserId,
            label: "تحويل من الميزانية",
            note: `تحويل مؤكد إلى ${current.targetUserId}`
          });

          if (!result.ok) {
            await interaction.reply({ content: "رصيد الميزانية لا يكفي.", ephemeral: true });
            return;
          }

          updateAccount(current.targetUserId, (record) => {
            record.balance += current.amount;
            return record;
          });

          pendingBudgetDrafts.delete(interaction.user.id);
          await refreshBudgetSourceMessage(
            interaction.user.id,
            budgetKey,
            `✅ تم اعتماد التحويل إلى <@${current.targetUserId}> بمبلغ **${formatBudgetCurrency(current.amount)}**.`
          );
          const payload = buildBudgetStatusPayload(budgetKey, "", false);
          payload.content = null;
          delete payload.ephemeral;
          await interaction.update(payload);
          return;
        }

        const catalog = purchaseType === "police_military" ? POLICE_MILITARY_ITEMS : JUS_PURCHASE_ITEMS;
        const item = catalog[current.itemKey];
        if (!item) {
          await interaction.reply({ content: "العنصر المحدد غير صالح.", ephemeral: true });
          return;
        }

        const result = applyBudgetTransaction({
          budgetKey,
          type: "purchase",
          amount: item.price,
          actorUserId: interaction.user.id,
          label: purchaseType === "police_military" ? "شراء عتاد عسكري" : "شراء للعدل",
          note: item.label
        });

        if (!result.ok) {
          await interaction.reply({ content: "رصيد الميزانية لا يكفي لإتمام هذا الطلب.", ephemeral: true });
          return;
        }

        await interaction.user.send({
          embeds: [
            buildBudgetPurchaseDmEmbed({
              definition: getBudgetDefinition(budgetKey),
              title: `تم اعتماد ${item.label}`,
              items: [item.label],
              totalPrice: item.price
            })
          ]
        }).catch(() => null);

        pendingBudgetDrafts.delete(interaction.user.id);
        await refreshBudgetSourceMessage(
          interaction.user.id,
          budgetKey,
          `✅ تم اعتماد الطلب وخصم **${formatBudgetCurrency(item.price)}** من **${getBudgetLabel(budgetKey)}**.`
        );
        const payload = buildBudgetStatusPayload(budgetKey, "", false);
        payload.content = null;
        delete payload.ephemeral;
        await interaction.update(payload);
        return;
      }

      if (interaction.customId.startsWith("crafting_begin_purchase:")) {
        const levelKey = interaction.customId.split(":")[1];
        const account = requireAccount(interaction.user.id);
        const level = CRAFTING_TABLE_LEVELS[levelKey];

        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        if (!level?.purchasable) {
          await interaction.reply({ content: "هذا المستوى غير متاح للبيع حاليًا.", ephemeral: true });
          return;
        }

        if (hasCraftingTable(account, 1) && levelKey === CRAFTING_TABLE_LEVELS.level1.key) {
          await interaction.reply({ content: "أنت تملك طاولة تصنيع مستوى أول بالفعل.", ephemeral: true });
          return;
        }

        const cooldownText = getCraftingCooldownText(account);
        if (cooldownText) {
          await interaction.reply({ content: `لا يمكنك إعادة المحاولة الآن. الموعد القادم ${cooldownText}.`, ephemeral: true });
          return;
        }

        pendingCraftingApprovals.set(interaction.user.id, {
          levelKey,
          createdAt: Date.now()
        });

        await interaction.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0x0c1f3f)
              .setTitle("🛠️ طلب شراء طاولة تصنيع")
              .setDescription([
                `**الطاولة المطلوبة:** ${level.label}`,
                `**السعر:** ${level.price.toLocaleString("en-US")} ريال`,
                "",
                "**التعليمات والتنبيهات:**",
                "• لا يوجد استرداد بعد الشراء النهائي",
                "• الاختبار يبدأ فقط إذا ضغطت موافق",
                "• عند الرسوب أو انتهاء الوقت تعاد المحاولة بعد 10 دقائق",
                "• الأسئلة عشوائية وتتصعب تدريجيًا",
                "• لديك دقيقة واحدة لكل سؤال"
              ].join("\n"))
              .setImage(CRAFTING_TABLE_IMAGE_URL)
              .setFooter({ text: "Arab World • طاولة تصنيع" })
              .setTimestamp()
          ],
          files: getCraftingImageFiles(),
          components: [buildCraftingApprovalButtons(levelKey)]
        }).catch(() => null);

        await interaction.reply({
          content: "تم إرسال تعليمات الشراء إلى الخاص. راجع رسائلك وأرسل موافق إذا كنت مستعدًا.",
          ephemeral: true
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_dm_decline:")) {
        pendingCraftingApprovals.delete(interaction.user.id);
        await interaction.update({
          content: "تم إلغاء طلب شراء طاولة التصنيع.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_dm_approve:")) {
        const levelKey = interaction.customId.split(":")[1];
        const result = await beginCraftingChallenge(interaction.user.id, levelKey);
        if (!result.ok) {
          if (result.error === "cooldown") {
            await interaction.reply({
              content: `لا يمكنك إعادة المحاولة الآن. الموعد القادم <t:${Math.floor(new Date(result.cooldownEndsAt).getTime() / 1000)}:R>.`,
              ephemeral: true
            });
            return;
          }

          await interaction.reply({ content: "تعذر بدء اختبار التصنيع الآن.", ephemeral: true });
          return;
        }

        pendingCraftingApprovals.delete(interaction.user.id);
        await interaction.update({
          content: "تمت الموافقة وبدأ الاختبار في الخاص الآن.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_cancel_purchase:")) {
        pendingCraftingApprovals.delete(interaction.user.id);
        activeCraftingChallenges.delete(interaction.user.id);
        clearCraftingTimeout(interaction.user.id);
        await interaction.update({
          content: "تم إلغاء عملية طاولة التصنيع.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_confirm_purchase:")) {
        const levelKey = interaction.customId.split(":")[1];
        const account = requireAccount(interaction.user.id);
        const level = CRAFTING_TABLE_LEVELS[levelKey];

        if (!account || !level) {
          await interaction.reply({ content: "تعذر إكمال شراء الطاولة.", ephemeral: true });
          return;
        }

        if (account.balance < level.price) {
          await interaction.reply({ content: "رصيدك البنكي لا يكفي لشراء الطاولة.", ephemeral: true });
          return;
        }

        updateAccount(interaction.user.id, (current) => {
          current.balance -= level.price;
          current.crafting ??= {};
          current.crafting.tableLevel = Math.max(Number(current.crafting.tableLevel || 0), 1);
          current.crafting.cooldownEndsAt = null;
          return current;
        });

        const updatedAccount = getAccount(interaction.user.id);
        if (levelKey === CRAFTING_TABLE_LEVELS.level1.key && interaction.member?.roles?.add) {
          await interaction.member.roles.add(CRAFTING_LEVEL1_ACCESS_ROLE_ID).catch(() => null);
        }
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "crafting_table_purchase",
          amount: level.price,
          direction: "debit",
          balanceAfter: updatedAccount.balance,
          metadata: { levelKey }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🛠️ **شراء طاولة تصنيع**",
          description: "**تم شراء طاولة تصنيع مستوى أول بعد اجتياز الاختبار.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "📦 **المستوى**", value: `**${level.label}**`, inline: true },
            { name: "💵 **السعر**", value: `**${level.price.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await interaction.update({
          content: "تم شراء طاولة التصنيع بنجاح. نتمنى منك فتح تذكرة لإكمال الإجراءات.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_confirm_weapon:")) {
        if (!(await ensureNoServiceHold(interaction))) {
          return;
        }

        const weaponKey = interaction.customId.split(":")[1];
        const weapon = CRAFTABLE_WEAPONS[weaponKey];
        const account = requireAccount(interaction.user.id);
        const availableWeaponKeys = new Set(getCraftingWeaponsForLevel("level1").map((item) => item.key));

        if (!weapon || !account || !availableWeaponKeys.has(weaponKey)) {
          await interaction.reply({ content: "تعذر إكمال التصنيع.", ephemeral: true });
          return;
        }

        if (!hasCraftingTable(account, 1)) {
          await interaction.reply({ content: "أنت لا تملك طاولة تصنيع مستوى أول.", ephemeral: true });
          return;
        }

        if (!interaction.member?.roles?.cache?.has(CRAFTING_LEVEL1_ACCESS_ROLE_ID)) {
          await interaction.reply({
            content: "لا يمكنك التصنيع من طاولة المستوى الأول إلا بعد الحصول على رتبة التصنيع الخاصة بها.",
            ephemeral: true
          });
          return;
        }

        if (account.balance < weapon.cash) {
          await interaction.reply({ content: "رصيدك البنكي لا يكفي للتصنيع.", ephemeral: true });
          return;
        }

        const missingResources = Object.entries(weapon.resources)
          .filter(([resourceKey, amount]) => Number(account.resources?.[resourceKey] || 0) < amount)
          .map(([resourceKey, amount]) => `${RESOURCE_CATALOG[resourceKey].label} ${amount}`);

        if (missingResources.length) {
          await interaction.reply({
            content: `الموارد غير مكتملة:\n${missingResources.map((line) => `• ${line}`).join("\n")}`,
            ephemeral: true
          });
          return;
        }

        const roleId = weaponKey === "m9" ? config.m9RoleId : COLT_ROLE_ID;
        if (roleId && interaction.member.roles.cache.has(roleId)) {
          await interaction.reply({ content: "أنت تملك رتبة هذا السلاح بالفعل.", ephemeral: true });
          return;
        }

        if (roleId) {
          await interaction.member.roles.add(roleId).catch(() => null);
        }

        updateAccount(interaction.user.id, (current) => {
          current.balance -= weapon.cash;
          current.weapons ??= {};
          current.weapons[weaponKey] = {
            craftedAt: new Date().toISOString(),
            active: true
          };
          for (const [resourceKey, amount] of Object.entries(weapon.resources)) {
            current.resources[resourceKey] -= amount;
          }
          return current;
        });

        const updatedAccount = getAccount(interaction.user.id);
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "weapon_craft",
          amount: weapon.cash,
          direction: "debit",
          balanceAfter: updatedAccount.balance,
          metadata: {
            weaponKey,
            roleId
          }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🔧 **تصنيع سلاح**",
          description: "**تم تصنيع سلاح عبر طاولة التصنيع وخصم قيمته وموارده.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🔫 **السلاح**", value: `**${weapon.label}**`, inline: true },
            { name: "💵 **السعر**", value: `**${weapon.cash.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await interaction.update({
          content: `تم تصنيع **${weapon.label}** بنجاح وإضافة الرتبة الخاصة به.`,
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("crafting_cancel_weapon:")) {
        await interaction.update({
          content: "تم إلغاء عملية التصنيع.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId === "bank_enter_pin") {
        await interaction.showModal(createPinModal());
        return;
      }

      if (interaction.customId === MDT_ACTIONS.addFine) {
        await interaction.showModal(createFineModal());
        return;
      }

      if (interaction.customId === MDT_ACTIONS.removeFine) {
        await interaction.showModal(createRemoveFineLookupModal());
        return;
      }

      if (interaction.customId === MDT_ACTIONS.applyHold) {
        if (!canManageMdtHold(interaction.member)) {
          await interaction.reply({ content: `هذا الزر متاح فقط لمن يملك الرتبة <@&${config.mdtHoldAccessRoleId}>.`, ephemeral: true });
          return;
        }

        await interaction.showModal(createApplyHoldModal());
        return;
      }

      if (interaction.customId === MDT_ACTIONS.removeHold) {
        if (!canManageMdtHold(interaction.member)) {
          await interaction.reply({ content: `هذا الزر متاح فقط لمن يملك الرتبة <@&${config.mdtHoldAccessRoleId}>.`, ephemeral: true });
          return;
        }

        await interaction.showModal(createAdminRemoveHoldModal());
        return;
      }

      if (interaction.customId === "gun_show_menu") {
        await interaction.reply({
          embeds: [buildGunPurchaseEmbedPolished()],
          components: [buildGunPurchaseButtonPolished()],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "purchase_m9") {
        if (!(await ensureNoServiceHold(interaction))) {
          return;
        }

        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        if (interaction.member.roles.cache.has(config.m9RoleId)) {
          await interaction.reply({ content: "أنت تملك رتبة السلاح بالفعل.", ephemeral: true });
          return;
        }

        const missingResources = Object.entries(M9_REQUIREMENTS.resources)
          .filter(([resourceKey, amount]) => account.resources[resourceKey] < amount)
          .map(([resourceKey, amount]) => `${RESOURCE_CATALOG[resourceKey].label} ${amount}`);

        if (account.balance < M9_REQUIREMENTS.cash) {
          await interaction.reply({ content: "رصيدك البنكي لا يكفي لشراء السلاح.", ephemeral: true });
          return;
        }

        if (missingResources.length) {
          await interaction.reply({
            content: `الموارد غير مكتملة.\n${resourceRequirementsText()}`,
            ephemeral: true
          });
          return;
        }

        try {
          await interaction.member.roles.add(config.m9RoleId);
        } catch (error) {
          console.error("Failed to add M9 role:", error);
          await interaction.reply({
            content: "تعذر إضافة رتبة السلاح. تأكد أن رتبة البوت أعلى من رتبة السلاح ثم جرّب مرة ثانية.",
            ephemeral: true
          });
          return;
        }

        updateAccount(interaction.user.id, (current) => {
          current.weapons ??= {};
          current.weapons.m9 = {
            purchasedAt: new Date().toISOString(),
            expiresAt: getRandomWeaponExpiryDate(),
            active: true,
            brokenAt: null
          };
          current.balance -= M9_REQUIREMENTS.cash;
          for (const [resourceKey, amount] of Object.entries(M9_REQUIREMENTS.resources)) {
            current.resources[resourceKey] -= amount;
          }
          return current;
        });

        const updatedAccount = getAccount(interaction.user.id);
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "weapon_purchase",
          amount: M9_REQUIREMENTS.cash,
          direction: "debit",
          balanceAfter: updatedAccount.balance,
          metadata: {
            weaponCode: "M9",
            roleId: config.m9RoleId
          }
        });
        await sendAuditLog(client, config.auditChannelId, {
          title: "🔫 **شراء سلاح M9**",
          description: "**تم شراء السلاح بنجاح وخصم قيمته وموارده من الحساب البنكي.**",
          fields: [
            { name: "👤 **المشتري**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🎮 **يوزر روبلوكس**", value: `**${updatedAccount.robloxUsername || "غير مسجل"}**`, inline: true },
            { name: "💵 **السعر**", value: `**${M9_REQUIREMENTS.cash.toLocaleString("en-US")} ريال**`, inline: true },
            { name: "💳 **الرصيد بعد الشراء**", value: `**${updatedAccount.balance.toLocaleString("en-US")} ريال**`, inline: true },
            { name: "🪪 **الرتبة المضافة**", value: `**${config.m9RoleId}**`, inline: true },
            { name: "📦 **المواد المخصومة**", value: resourceRequirementsText(), inline: false }
          ]
        });
        await interaction.reply({
          content: "تم شراء سلاح M9 بنجاح وإضافة الرتبة الخاصة بك.",
          ephemeral: true
        });
        await interaction.user.send({
          embeds: [buildWeaponPurchasedDmEmbed({ expiresAt: updatedAccount.weapons?.m9?.expiresAt })]
        }).catch(() => null);
        return;
      }

      if (interaction.customId.startsWith("transfer_confirm:")) {
        const transferId = interaction.customId.split(":")[1];
        const transfer = consumeTransfer(transferId);
        if (!transfer) {
          await interaction.reply({ content: "عملية التحويل لم تعد متاحة.", ephemeral: true });
          return;
        }

        const senderAccount = requireAccount(transfer.fromUserId);
        const targetAccount = requireAccount(transfer.toUserId);

        if (!senderAccount || !targetAccount) {
          await interaction.reply({ content: "تعذر إتمام التحويل لعدم وجود حساب.", ephemeral: true });
          return;
        }
        if (isAccountBankFrozen(senderAccount) || isAccountBankFrozen(targetAccount)) {
          await interaction.reply({ content: "تعذر تنفيذ التحويل لأن أحد الحسابين مجمّد حكوميًا.", ephemeral: true });
          return;
        }

        if (senderAccount.balance < transfer.amount) {
          await interaction.reply({ content: "رصيدك لم يعد كافيًا لإتمام التحويل.", ephemeral: true });
          return;
        }

        updateAccount(transfer.fromUserId, (current) => {
          current.balance -= transfer.amount;
          return current;
        });

        updateAccount(transfer.toUserId, (current) => {
          current.balance += transfer.amount;
          return current;
        });

        const senderAfter = getAccount(transfer.fromUserId);
        const targetAfter = getAccount(transfer.toUserId);

        appendTransaction({
          discordUserId: transfer.fromUserId,
          robloxUsername: senderAccount.robloxUsername,
          type: "transfer_sent",
          amount: transfer.amount,
          direction: "debit",
          balanceAfter: senderAfter.balance,
          metadata: {
            targetUserId: transfer.toUserId,
            targetAccountNumber: targetAccount.accountNumber
          }
        });

        appendTransaction({
          discordUserId: transfer.toUserId,
          robloxUsername: targetAccount.robloxUsername,
          type: "transfer_received",
          amount: transfer.amount,
          direction: "credit",
          balanceAfter: targetAfter.balance,
          metadata: {
            sourceUserId: transfer.fromUserId,
            sourceAccountNumber: senderAccount.accountNumber
          }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "💸 **تحويل بنكي ناجح**",
          description: "**تم تنفيذ عملية تحويل بنكي بين عضوين بنجاح.**",
          fields: [
            { name: "👤 **المحوّل**", value: `**<@${transfer.fromUserId}>**`, inline: true },
            { name: "📥 **المحوّل إليه**", value: `**<@${transfer.toUserId}>**`, inline: true },
            buildBankAccountAuditField(senderAccount, "🏦 **اسم حساب المرسل**"),
            buildBankAccountAuditField(targetAccount, "🏦 **اسم حساب المستلم**"),
            { name: "💵 **المبلغ**", value: `**${transfer.amount.toLocaleString("en-US")} ريال**`, inline: true },
            { name: "🆔 **حساب المرسل**", value: `**${senderAccount.accountNumber}**`, inline: true },
            { name: "🆔 **حساب المستلم**", value: `**${targetAccount.accountNumber}**`, inline: true },
            { name: "🎮 **روبلوكس المرسل**", value: `**${senderAccount.robloxUsername || "غير مسجل"}**`, inline: true }
          ]
        });

        await sendPoliceBankLog({
          title: "💸 **حوالة بنكية بين مواطنين**",
          description: "**تم تسجيل حوالة بنكية جديدة ضمن لوق خدمات الداخلية.**",
          fields: [
            { name: "📤 **من**", value: `**<@${transfer.fromUserId}>**`, inline: true },
            { name: "📥 **إلى**", value: `**<@${transfer.toUserId}>**`, inline: true },
            buildBankAccountAuditField(senderAccount, "🏦 **اسم حساب المرسل**"),
            buildBankAccountAuditField(targetAccount, "🏦 **اسم حساب المستلم**"),
            { name: "💵 **المبلغ**", value: `**${formatCurrency(transfer.amount)}**`, inline: true },
            { name: "💳 **رصيد المرسل بعد**", value: `**${formatCurrency(senderAfter.balance)}**`, inline: true },
            { name: "💳 **رصيد المستلم بعد**", value: `**${formatCurrency(targetAfter.balance)}**`, inline: true }
          ]
        });

        const targetUser = await client.users.fetch(transfer.toUserId).catch(() => null);
        await targetUser?.send({
          embeds: [
            buildTransferReceivedDmEmbedPolished({
              senderUser: `<@${transfer.fromUserId}>`,
              amount: transfer.amount,
              afterBalance: targetAfter.balance
            })
          ]
        }).catch(() => null);

        await interaction.update({
          content: `تم تحويل ${transfer.amount.toLocaleString("en-US")} ريال بنجاح.`,
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("transfer_cancel:")) {
        const transferId = interaction.customId.split(":")[1];
        consumeTransfer(transferId);
        await interaction.update({
          content: "تم إلغاء عملية التحويل.",
          embeds: [],
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("finepay_approve:")) {
        const fineId = interaction.customId.split(":")[1];
        const fine = getFine(fineId);
        const account = getAccount(interaction.user.id);
        if (!fine || !account || fine.targetUserId !== interaction.user.id || fine.status === "paid") {
          await interaction.reply({ content: "تعذر إتمام سداد المخالفة.", ephemeral: true });
          return;
        }

        if (account.balance < fine.amount) {
          await interaction.reply({ content: "فشلت عملية السداد، رصيدك لا يكفي.", ephemeral: true });
          return;
        }

        const updated = updateAccount(interaction.user.id, (current) => {
          current.balance -= fine.amount;
          return current;
        });

        updateFine(fineId, (current) => {
          current.status = "paid";
          current.paidAt = new Date().toISOString();
          return current;
        });

        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updated.robloxUsername,
          type: "fine_payment",
          amount: fine.amount,
          direction: "debit",
          balanceAfter: updated.balance,
          metadata: { fineId }
        });

        applyBudgetTransaction({
          budgetKey: BUDGET_KEYS.police,
          type: "fine_income",
          amount: fine.amount,
          actorUserId: interaction.user.id,
          label: "دخل مخالفة",
          note: `المخالفة #${fineId}`
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🚨 **سداد مخالفة**",
          description: "**تم سداد المخالفة بنجاح وتوثيقها.**",
          fields: [
            { name: "👤 **المخالف**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updated),
            { name: "🪪 **رقم المخالفة**", value: `**#${fineId}**`, inline: true },
            { name: "💵 **المبلغ**", value: `**${fine.amount.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await sendFinePaymentLog({
          title: "✅ **تم سداد مخالفة مواطن**",
          description: "**تم تسجيل سداد مخالفة جديدة وإزالتها من سجل المخالفات غير المسددة.**",
          color: 0x1f6b45,
          fields: [
            { name: "👤 **المواطن**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updated),
            { name: "🪪 **رقم المخالفة**", value: `**#${fineId}**`, inline: true },
            { name: "💵 **قيمة المخالفة**", value: `**${formatCurrency(fine.amount)}**`, inline: true },
            { name: "📝 **سبب المخالفة**", value: `**${fine.reason || "غير محدد"}**`, inline: false },
            { name: "📂 **نوع المخالفة**", value: `**${fine.violationType || "غير محدد"}**`, inline: true },
            { name: "👮 **العسكري المسؤول**", value: `**${fine.officerName || "غير معروف"}**`, inline: true },
            { name: "💳 **الرصيد بعد السداد**", value: `**${formatCurrency(updated.balance)}**`, inline: true }
          ]
        });

        await refreshActiveFinesViews(interaction.user.id);

        await interaction.update({ content: "تم سداد المخالفة بنجاح.", embeds: [], components: [] });
        await interaction.user.send(`تم سداد المخالفة #${fineId} بنجاح.`).catch(() => null);
        return;
      }

      if (interaction.customId.startsWith("finepay_reject:")) {
        await interaction.update({ content: "تم إلغاء عملية السداد.", embeds: [], components: [] });
        return;
      }

      if (interaction.customId.startsWith("loan_approve:")) {
        await interaction.update({
          content: "تمت الموافقة على طلب القرض.",
          embeds: interaction.message.embeds,
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("loan_reject:")) {
        await interaction.update({
          content: "تم رفض طلب القرض.",
          embeds: interaction.message.embeds,
          components: []
        });
        return;
      }

      if (interaction.customId.startsWith("loan_reason:")) {
        const loanId = interaction.customId.split(":")[1];
        await interaction.showModal(createLoanReasonModal(loanId));
        return;
      }

      if (interaction.customId.startsWith("hold_approve:")) {
        const requestId = interaction.customId.split(":")[1];
        const request = getHoldRequest(requestId);
        if (!request) {
          await interaction.reply({ content: "الطلب غير موجود.", ephemeral: true });
          return;
        }

        const member = await interaction.guild.members.fetch(request.userId).catch(() => null);
        await member?.roles.remove(config.serviceHoldRoleId).catch(() => null);
        await member?.send({
          embeds: [buildServiceHoldDecisionEmbedPolished({ approved: true })]
        }).catch(() => null);
        updateHoldRequest(requestId, (current) => ({ ...current, status: "approved", reviewedBy: interaction.user.id }));
        await sendAuditLog(client, config.auditChannelId, {
          title: "🛡️ **قبول رفع إيقاف خدمات**",
          description: "**تم قبول طلب رفع إيقاف الخدمات وتوثيق العملية.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${request.userId}>**`, inline: true },
            { name: "🧑‍⚖️ **المراجع**", value: `**<@${interaction.user.id}>**`, inline: true }
          ]
        });
        await interaction.update({ content: "تم قبول الطلب ورفع الإيقاف.", embeds: interaction.message.embeds, components: [] });
        return;
      }

      if (interaction.customId.startsWith("hold_reject:")) {
        const requestId = interaction.customId.split(":")[1];
        const request = getHoldRequest(requestId);
        if (request) {
          updateHoldRequest(requestId, (current) => ({ ...current, status: "rejected", reviewedBy: interaction.user.id }));
          const member = await interaction.guild.members.fetch(request.userId).catch(() => null);
          await member?.send({
            embeds: [buildServiceHoldDecisionEmbedPolished({ approved: false, reason: "تم الرفض من الإدارة." })]
          }).catch(() => null);
          await sendAuditLog(client, config.auditChannelId, {
            title: "🛡️ **رفض رفع إيقاف خدمات**",
            description: "**تم رفض طلب رفع إيقاف الخدمات وتوثيق العملية.**",
            fields: [
              { name: "👤 **العضو**", value: `**<@${request.userId}>**`, inline: true },
              { name: "🧑‍⚖️ **المراجع**", value: `**<@${interaction.user.id}>**`, inline: true }
            ]
          });
        }
        await interaction.update({ content: "تم رفض طلب رفع إيقاف الخدمات.", embeds: interaction.message.embeds, components: [] });
        return;
      }

      if (interaction.customId.startsWith("hold_reason:")) {
        const requestId = interaction.customId.split(":")[1];
        await interaction.showModal(createHoldReasonModal(requestId));
        return;
      }

      if (interaction.customId === GUN2_ACTIONS.inventory) {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        const inventoryCard = await buildResourceInventoryCardAttachment(
          account,
          account.name || interaction.member?.displayName || interaction.user.displayName || interaction.user.username
        );

        await interaction.reply({
          files: [inventoryCard],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId.startsWith("buy_resource_")) {
        if (!(await ensureNoServiceHold(interaction))) {
          return;
        }

        const resourceKey = interaction.customId.replace("buy_resource_", "");
        await interaction.showModal(createResourceModal(resourceKey));
        return;
      }

      return;
    }

    if (interaction.type === InteractionType.ModalSubmit) {
      if (interaction.customId.startsWith("modal_budget_amount:")) {
        const [, budgetKey, action] = interaction.customId.split(":");
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("budget_amount"));
        const account = requireAccount(interaction.user.id);

        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          await interaction.reply({ content: "المبلغ غير صالح.", ephemeral: true });
          return;
        }

        if (action === "deposit") {
          if (!canManageBudget(interaction.member, budgetKey, "deposit")) {
            await interaction.reply({ content: `هذه العملية متاحة فقط لمن يملك الرتبة <@&${getBudgetDefinition(budgetKey)?.managerRoleId}>.`, ephemeral: true });
            return;
          }

          if (account.balance < amount) {
            await interaction.reply({ content: "رصيدك الشخصي أقل من المبلغ المطلوب.", ephemeral: true });
            return;
          }

          if (budgetKey === BUDGET_KEYS.jus) {
            pendingBudgetDrafts.set(interaction.user.id, {
              budgetKey,
              type: "jus_finance_action",
              action,
              amount
            });

            await interaction.reply({
              embeds: [
                buildBudgetPurchaseDraftEmbed({
                  definition: getBudgetDefinition(budgetKey),
                  title: "⚖️ تأكيد إيداع للعدل",
                  description: "**هذه العملية حساسة وتحتاج اعتمادًا نهائيًا.**",
                  totalPrice: amount,
                  lines: [`• إيداع من رصيدك الشخصي إلى الميزانية: ${formatBudgetCurrency(amount)}`]
                })
              ],
              components: [
                buildBudgetConfirmButtons(
                  `budget_confirm:${budgetKey}:jus_finance_action`,
                  `budget_cancel:${budgetKey}:jus_finance_action`
                )
              ],
              ephemeral: true
            });
            return;
          }

          updateAccount(interaction.user.id, (current) => {
            current.balance -= amount;
            return current;
          });

          applyBudgetTransaction({
            budgetKey,
            type: "deposit",
            amount,
            actorUserId: interaction.user.id,
            label: "إيداع في الميزانية",
            note: `إيداع من الحساب الشخصي`
          });

          await finalizeBudgetMutationResponse(
            interaction,
            budgetKey,
            `✅ تم إيداع **${formatBudgetCurrency(amount)}** في **${getBudgetLabel(budgetKey)}**.`
          );
          return;
        }

        if (!canManageBudget(interaction.member, budgetKey, "withdraw")) {
          await interaction.reply({ content: `هذه العملية متاحة فقط لمن يملك الرتبة <@&${getBudgetDefinition(budgetKey)?.managerRoleId}>.`, ephemeral: true });
          return;
        }

        if (budgetKey === BUDGET_KEYS.jus) {
          pendingBudgetDrafts.set(interaction.user.id, {
            budgetKey,
            type: "jus_finance_action",
            action,
            amount
          });

          await interaction.reply({
            embeds: [
              buildBudgetPurchaseDraftEmbed({
                definition: getBudgetDefinition(budgetKey),
                title: "⚖️ تأكيد سحب من العدل",
                description: "**هذه العملية حساسة وتحتاج اعتمادًا نهائيًا.**",
                totalPrice: amount,
                lines: [`• سحب من الميزانية إلى رصيدك الشخصي: ${formatBudgetCurrency(amount)}`]
              })
            ],
            components: [
              buildBudgetConfirmButtons(
                `budget_confirm:${budgetKey}:jus_finance_action`,
                `budget_cancel:${budgetKey}:jus_finance_action`
              )
            ],
            ephemeral: true
          });
          return;
        }

        const budgetResult = applyBudgetTransaction({
          budgetKey,
          type: "withdraw",
          amount,
          actorUserId: interaction.user.id,
          label: "سحب من الميزانية",
          note: "تحويل إلى الحساب الشخصي"
        });

        if (!budgetResult.ok) {
          await interaction.reply({ content: "رصيد الميزانية لا يكفي.", ephemeral: true });
          return;
        }

        updateAccount(interaction.user.id, (current) => {
          current.balance += amount;
          return current;
        });

        await finalizeBudgetMutationResponse(
          interaction,
          budgetKey,
          `✅ تم سحب **${formatBudgetCurrency(amount)}** من **${getBudgetLabel(budgetKey)}** إلى حسابك الشخصي.`
        );
        return;
      }

      if (interaction.customId.startsWith("modal_budget_transfer:")) {
        const [, budgetKey] = interaction.customId.split(":");
        if (!canManageBudget(interaction.member, budgetKey, "transfer")) {
          await interaction.reply({ content: `هذه العملية متاحة فقط لمن يملك الرتبة <@&${getBudgetDefinition(budgetKey)?.managerRoleId}>.`, ephemeral: true });
          return;
        }

        const targetUser = await resolveUser(interaction.fields.getTextInputValue("target_user"));
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("transfer_amount"));

        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          await interaction.reply({ content: "المبلغ غير صالح.", ephemeral: true });
          return;
        }

        const targetAccount = requireAccount(targetUser.id);
        if (!targetAccount) {
          await interaction.reply({ content: "الشخص لا يملك حسابًا بنكيًا.", ephemeral: true });
          return;
        }

        if (budgetKey === BUDGET_KEYS.jus) {
          pendingBudgetDrafts.set(interaction.user.id, {
            budgetKey,
            type: "jus_transfer_action",
            targetUserId: targetUser.id,
            amount
          });

          await interaction.reply({
            embeds: [
              buildBudgetPurchaseDraftEmbed({
                definition: getBudgetDefinition(budgetKey),
                title: "⚖️ تأكيد تحويل من العدل",
                description: "**هذه العملية حساسة وتحتاج اعتمادًا نهائيًا.**",
                totalPrice: amount,
                lines: [`• تحويل إلى ${targetUser}: ${formatBudgetCurrency(amount)}`]
              })
            ],
            components: [
              buildBudgetConfirmButtons(
                `budget_confirm:${budgetKey}:jus_transfer_action`,
                `budget_cancel:${budgetKey}:jus_transfer_action`
              )
            ],
            ephemeral: true
          });
          return;
        }

        const budgetResult = applyBudgetTransaction({
          budgetKey,
          type: "transfer",
          amount,
          actorUserId: interaction.user.id,
          targetUserId: targetUser.id,
          label: "تحويل من الميزانية",
          note: `تحويل إلى ${targetUser.id}`
        });

        if (!budgetResult.ok) {
          await interaction.reply({ content: "رصيد الميزانية لا يكفي.", ephemeral: true });
          return;
        }

        updateAccount(targetUser.id, (current) => {
          current.balance += amount;
          return current;
        });

        await finalizeBudgetMutationResponse(
          interaction,
          budgetKey,
          `✅ تم تحويل **${formatBudgetCurrency(amount)}** من **${getBudgetLabel(budgetKey)}** إلى ${targetUser}.`
        );
        return;
      }

      if (interaction.customId === "modal_car_sell") {
        const vehicleName = interaction.fields.getTextInputValue("vehicle_name").trim();
        const confirmWord = interaction.fields.getTextInputValue("confirm_word").trim();

        if (confirmWord !== "موافق") {
          await interaction.reply({ content: "يجب كتابة كلمة موافق لإتمام بيع السيارة.", ephemeral: true });
          return;
        }

        const ownedCars = listOwnedVehicles(interaction.user.id);
        const carRecord = ownedCars.find((car) => normalizeVehicleName(car.name) === normalizeVehicleName(vehicleName));
        if (!carRecord) {
          await interaction.reply({ content: "هذه المركبة غير موجودة ضمن ممتلكاتك.", ephemeral: true });
          return;
        }

        removeOwnedVehicle(interaction.user.id, carRecord.name);
        const latestOffer = getVehicleOffer(carRecord.name);
        const refundAmount = Math.floor((latestOffer.price > 0 ? latestOffer.price : carRecord.purchasePrice || 0) * 0.5);

        if (refundAmount > 0) {
          updateAccount(interaction.user.id, (current) => {
            current.balance += refundAmount;
            return current;
          });
        }

        const updatedAccount = getAccount(interaction.user.id);
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount?.robloxUsername,
          type: "vehicle_sale",
          amount: refundAmount,
          direction: refundAmount > 0 ? "credit" : "none",
          balanceAfter: updatedAccount?.balance ?? 0,
          metadata: {
            vehicleName: carRecord.name
          }
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "💼 **بيع مركبة**",
          description: "**تم بيع مركبة وإرجاع 50% من قيمتها إلى الحساب البنكي.**",
          fields: [
            { name: "👤 **المالك**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🚘 **المركبة**", value: `**${carRecord.name}**`, inline: true },
            { name: "💵 **المبلغ المسترد**", value: `**${formatCurrency(refundAmount)}**`, inline: true }
          ]
        });

        await interaction.reply({
          content: refundAmount > 0
            ? `تم بيع المركبة **${carRecord.name}** وإرجاع **${formatCurrency(refundAmount)}** إلى حسابك.`
            : `تم بيع المركبة **${carRecord.name}**، لكنها لا تحمل قيمة مستردة.`,
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_mdt_add_fine") {
        const targetUser = await resolveUser(interaction.fields.getTextInputValue("target_user"));
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("fine_amount"));
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود. اكتب منشنه أو آيديه أو اسمه البنكي الكامل.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          await interaction.reply({ content: "مبلغ المخالفة يجب أن يكون أرقامًا فقط.", ephemeral: true });
          return;
        }

        const fine = createFine({
          targetUserId: targetUser.id,
          targetName: targetUser.username,
          officerName: interaction.fields.getTextInputValue("officer_name"),
          issuerUserId: interaction.user.id,
          reason: interaction.fields.getTextInputValue("fine_reason"),
          violationType: interaction.fields.getTextInputValue("fine_type"),
          amount
        });

        await targetUser.send({ embeds: [buildFineDmEmbedPolished(fine)] }).catch(() => null);
        await sendAuditLog(client, config.auditChannelId, {
          title: "🚔 **إضافة مخالفة جديدة**",
          description: "**تمت إضافة مخالفة جديدة وإشعار المخالف بها.**",
          fields: [
            { name: "👮 **العسكري**", value: `**${fine.officerName}**`, inline: true },
            { name: "📨 **المخالف**", value: `**<@${fine.targetUserId}>**`, inline: true },
            { name: "🧾 **رقم المخالفة**", value: `**#${fine.fineId}**`, inline: true },
            { name: "💵 **المبلغ**", value: `**${fine.amount.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });
        await refreshActiveFinesViews(targetUser.id);
        await interaction.reply({ content: `تمت إضافة المخالفة #${fine.fineId} بنجاح.`, ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_create_bank_account") {
        await interaction.deferReply({ ephemeral: true });

        const payload = {
          name: interaction.fields.getTextInputValue("bank_name"),
          age: interaction.fields.getTextInputValue("bank_age"),
          country: interaction.fields.getTextInputValue("bank_country"),
          robloxUsername: interaction.fields.getTextInputValue("bank_roblox_username"),
          info: interaction.fields.getTextInputValue("bank_info")
        };

        const pin = createPendingPin(interaction.user.id, payload);
        const dm = await interaction.user.createDM();
        await dm.send({ embeds: [buildPinDmEmbed(pin)] });

        await interaction.editReply({
          content: "تم إرسال الرقم السري إلى الخاص. اكتب الرقم عبر الزر أدناه لإكمال فتح الحساب.",
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("bank_enter_pin")
                .setLabel("إدخال الرقم السري")
                .setStyle(ButtonStyle.Success)
            )
          ],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_confirm_bank_pin") {
        const pending = getPendingPin(interaction.user.id);
        if (!pending) {
          await interaction.reply({ content: "لا يوجد طلب إنشاء حساب معلق.", ephemeral: true });
          return;
        }

        const enteredPin = interaction.fields.getTextInputValue("bank_pin");
        if (pending.pin !== enteredPin) {
          await interaction.reply({ content: "الرقم السري غير صحيح.", ephemeral: true });
          return;
        }

        const account = createAccount(interaction.user.id, pending);
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: account.robloxUsername,
          type: "account_created",
          amount: account.balance,
          direction: "credit",
          balanceAfter: account.balance,
          metadata: {
            accountNumber: account.accountNumber
          }
        });
        await sendAuditLog(client, config.auditChannelId, {
          title: "🏦 **إنشاء حساب بنكي**",
          description: "**تم فتح حساب بنكي جديد داخل Arab World Bank.**",
          fields: [
            { name: "👤 **صاحب الحساب**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(account),
            { name: "🎮 **يوزر روبلوكس**", value: `**${account.robloxUsername || "غير مسجل"}**`, inline: true },
            { name: "🆔 **رقم الحساب**", value: `**${account.accountNumber}**`, inline: true },
            { name: "🌍 **البلد**", value: `**${account.country}**`, inline: true },
            { name: "🎂 **العمر**", value: `**${account.age}**`, inline: true }
          ]
        });
        await sendPoliceBankLog({
          title: "🏦 **فتح حساب بنكي جديد لمواطن**",
          description: "**تم تسجيل فتح حساب بنكي جديد ضمن لوق الداخلية.**",
          fields: [
            { name: "👤 **صاحب الحساب**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(account),
            { name: "🎮 **روبلوكس**", value: `**${account.robloxUsername || "غير مسجل"}**`, inline: true }
          ]
        });
        await interaction.reply({
          content: `تم إنشاء حسابك البنكي بنجاح.\nرقم حسابك: ${account.accountNumber}`,
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_bank_transfer") {
        const senderAccount = requireAccount(interaction.user.id);
        if (!senderAccount) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, senderAccount, "تحويل الرصيد"))) {
          return;
        }

        const rawTarget = interaction.fields.getTextInputValue("target_user");
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("transfer_amount"));
        let targetUser = await resolveUser(rawTarget);

        if (!targetUser) {
          const targetAccountByName = findAccountByName(rawTarget);
          if (targetAccountByName?.discordUserId) {
            targetUser = await client.users.fetch(targetAccountByName.discordUserId).catch(() => null);
          }
        }

        if (!targetUser) {
          await interaction.reply({ content: "حساب الشخص غير موجود.", ephemeral: true });
          return;
        }

        if (interaction.user.id === targetUser.id) {
          await interaction.reply({ content: "لا يمكنك التحويل لنفسك.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0 || amount > config.transferLimit) {
          await interaction.reply({ content: "المبلغ غير صالح.", ephemeral: true });
          return;
        }

        const targetAccount = requireAccount(targetUser.id);
        if (!targetAccount) {
          await interaction.reply({ content: "حساب الشخص غير موجود.", ephemeral: true });
          return;
        }
        if (isAccountBankFrozen(targetAccount)) {
          await interaction.reply({ content: "لا يمكن التحويل إلى هذا الحساب لأنه مجمّد.", ephemeral: true });
          return;
        }

        if (senderAccount.balance < amount) {
          await interaction.reply({ content: "رصيدك أقل من المبلغ المطلوب.", ephemeral: true });
          return;
        }

        const transfer = createTransfer({
          fromUserId: interaction.user.id,
          toUserId: targetUser.id,
          amount
        });

        await interaction.reply({
          embeds: [buildTransferConfirmationEmbedPolished(`<@${targetUser.id}>`, amount)],
          components: [buildTransferButtons(transfer.transferId)],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_bank_pay_fine") {
        const account = requireAccount(interaction.user.id);
        if (account && !(await ensureBankServicesAvailable(interaction, account, "سداد المخالفات"))) {
          return;
        }
        const fine = getFine(interaction.fields.getTextInputValue("fine_id"));
        if (!fine || fine.targetUserId !== interaction.user.id) {
          await interaction.reply({ content: "المخالفة غير موجودة أو ليست لك.", ephemeral: true });
          return;
        }

        if (fine.status === "paid") {
          await interaction.reply({ content: "هذه المخالفة مسددة مسبقًا.", ephemeral: true });
          return;
        }

        await interaction.reply({
          embeds: [buildFinePaymentConfirmEmbed(fine)],
          components: [buildApproveRejectButtons("finepay", fine.fineId)],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_remove_hold_request") {
        const request = createHoldRequest({
          userId: interaction.user.id,
          name: interaction.fields.getTextInputValue("request_name"),
          fineCount: interaction.fields.getTextInputValue("request_fine_count"),
          paidStatus: interaction.fields.getTextInputValue("request_paid_status")
        });

        const channel = await client.channels.fetch(config.serviceHoldRequestChannelId);
        await channel.send({
          embeds: [buildHoldRequestEmbedPolished({ member: interaction.member, fineCount: request.fineCount, paidStatus: request.paidStatus })],
          components: [buildHoldRequestButtons(request.requestId)]
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🛡️ **طلب رفع إيقاف خدمات**",
          description: "**تم إرسال طلب جديد لرفع إيقاف الخدمات.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "🚨 **عدد المخالفات**", value: `**${request.fineCount}**`, inline: true },
            { name: "💳 **حالة السداد**", value: `**${request.paidStatus}**`, inline: true }
          ]
        });

        await interaction.reply({ content: "تم إرسال طلب رفع إيقاف الخدمات.", ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_apply_hold") {
        if (!canManageMdtHold(interaction.member)) {
          await interaction.reply({ content: `هذا الإجراء متاح فقط لمن يملك الرتبة <@&${config.mdtHoldAccessRoleId}>.`, ephemeral: true });
          return;
        }

        const targetUser = await resolveUser(interaction.fields.getTextInputValue("hold_target"));
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!member) {
          await interaction.reply({ content: "تعذر العثور على العضو داخل السيرفر.", ephemeral: true });
          return;
        }

        await member.roles.add(config.serviceHoldRoleId).catch(() => null);
        await member.send({
          embeds: [buildServiceHoldAppliedEmbed()]
        }).catch(() => null);
        await sendAuditLog(client, config.auditChannelId, {
          title: "⛔ **تطبيق إيقاف خدمات**",
          description: "**تم تطبيق إيقاف خدمات على عضو وتسجيل العملية.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${targetUser.id}>**`, inline: true },
            { name: "🧑‍⚖️ **بواسطة**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "🪪 **الرتبة**", value: `**${config.serviceHoldRoleId}**`, inline: true }
          ]
        });
        await interaction.reply({ content: `تم تطبيق إيقاف الخدمات على ${targetUser}.`, ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_admin_remove_hold") {
        if (!canManageMdtHold(interaction.member)) {
          await interaction.reply({ content: `هذا الإجراء متاح فقط لمن يملك الرتبة <@&${config.mdtHoldAccessRoleId}>.`, ephemeral: true });
          return;
        }

        const targetUser = await resolveUser(interaction.fields.getTextInputValue("hold_target"));
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!member) {
          await interaction.reply({ content: "تعذر العثور على العضو داخل السيرفر.", ephemeral: true });
          return;
        }

        await member.roles.remove(config.serviceHoldRoleId).catch(() => null);
        await member.send({
          embeds: [buildServiceHoldDecisionEmbedPolished({ approved: true })]
        }).catch(() => null);
        await sendAuditLog(client, config.auditChannelId, {
          title: "🛡️ **رفع إيقاف خدمات يدويًا**",
          description: "**تم رفع إيقاف الخدمات يدويًا من خلال لوحة MDT.**",
          fields: [
            { name: "👤 **العضو**", value: `**<@${targetUser.id}>**`, inline: true },
            { name: "🧑‍⚖️ **بواسطة**", value: `**<@${interaction.user.id}>**`, inline: true }
          ]
        });
        await interaction.reply({ content: `تم رفع إيقاف الخدمات عن ${targetUser}.`, ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_remove_fine_lookup") {
        const targetUser = await resolveUser(interaction.fields.getTextInputValue("fine_lookup_target"));
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        const fines = getFinesForUser(targetUser.id).filter((fine) => fine.status !== "paid");
        if (!fines.length) {
          await interaction.reply({ content: "لا توجد مخالفات غير مسددة لهذا الشخص.", ephemeral: true });
          return;
        }

        await interaction.reply({
          content: `مخالفات ${targetUser}:`,
          components: [buildFineSelectMenu(fines)],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_bank_loan") {
        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }
        if (!(await ensureBankServicesAvailable(interaction, account, "طلب القرض"))) {
          return;
        }

        const loanName = interaction.fields.getTextInputValue("loan_name");
        const accountNumber = interaction.fields.getTextInputValue("loan_account_number");
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("loan_amount"));

        if (account.accountNumber !== accountNumber) {
          await interaction.reply({ content: "رقم الحساب البنكي غير مطابق.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          await interaction.reply({ content: "مبلغ القرض غير صالح.", ephemeral: true });
          return;
        }

        const loanId = `${interaction.user.id}_${Date.now()}`;
        const channel = await client.channels.fetch(config.loanChannelId);
        await channel.send({
          embeds: [buildLoanEmbedPolished({ member: interaction.member, account: { ...account, name: loanName }, amount })],
          components: [buildLoanButtons(loanId)]
        });

        await sendAuditLog(client, config.auditChannelId, {
          title: "🧾 **طلب قرض جديد**",
          description: "**تم إرسال طلب قرض جديد إلى إدارة البنك للمراجعة.**",
          fields: [
            { name: "👤 **صاحب الطلب**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(account),
            { name: "🎮 **يوزر روبلوكس**", value: `**${account.robloxUsername || "غير مسجل"}**`, inline: true },
            { name: "🆔 **رقم الحساب**", value: `**${account.accountNumber}**`, inline: true },
            { name: "💵 **مبلغ القرض**", value: `**${amount.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await interaction.reply({ content: "تم إرسال طلب القرض إلى الإدارة.", ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_police_bank_withdraw") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }

        const targetUser = await resolveUser(interaction.fields.getTextInputValue("target_user"));
        const amount = parseWholeNumberInput(interaction.fields.getTextInputValue("amount"));
        const reason = interaction.fields.getTextInputValue("reason");
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }
        if (targetUser.id === interaction.user.id) {
          await interaction.reply({ content: "لا يمكنك تنفيذ السحب الحكومي على حسابك الشخصي.", ephemeral: true });
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          await interaction.reply({ content: "المبلغ غير صالح.", ephemeral: true });
          return;
        }
        const account = getAccount(targetUser.id);
        if (!account) {
          await interaction.reply({ content: "هذا الشخص لا يملك حسابًا بنكيًا.", ephemeral: true });
          return;
        }
        if (account.balance < amount) {
          await interaction.reply({ content: "رصيد الشخص أقل من المبلغ المطلوب.", ephemeral: true });
          return;
        }

        const beforeBalance = Number(account.balance || 0);
        const updated = updateAccount(targetUser.id, (current) => {
          current.balance -= amount;
          return current;
        });

        appendTransaction({
          discordUserId: targetUser.id,
          robloxUsername: updated.robloxUsername,
          type: "government_withdrawal",
          amount,
          direction: "debit",
          balanceAfter: updated.balance,
          metadata: {
            actorId: interaction.user.id,
            reason
          }
        });

        applyBudgetTransaction({
          budgetKey: BUDGET_KEYS.state,
          type: "deposit",
          amount,
          actorUserId: interaction.user.id,
          targetUserId: targetUser.id,
          label: "إيداع حكومي من سحب مواطن",
          note: reason
        });

        await sendPoliceBankLog({
          title: "💸 **سحب حكومي من حساب مواطن**",
          description: "**تم خصم مبلغ من حساب أحد المواطنين من قبل الداخلية.**",
          fields: [
            { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            ...buildPoliceBankTargetAuditFields(updated, targetUser.id),
            { name: "💵 **الرصيد قبل السحب**", value: `**${formatCurrency(beforeBalance)}**`, inline: true },
            { name: "💵 **المبلغ المسحوب**", value: `**${formatCurrency(amount)}**`, inline: true },
            { name: "💳 **الرصيد بعد السحب**", value: `**${formatCurrency(updated.balance)}**`, inline: true },
            { name: "📝 **السبب**", value: `**${reason}**`, inline: false }
          ]
        });

        await client.users.fetch(targetUser.id).then((user) => user.send({
          embeds: [buildGovernmentDebitDmEmbedPolished({
            amount,
            beforeBalance,
            afterBalance: updated.balance,
            executorLabel: `<@${interaction.user.id}>`,
            reason
          })]
        }).catch(() => null)).catch(() => null);

        await interaction.reply({
          embeds: [
            buildPrivateNoticeEmbed({
              title: "✅ تم سحب المال بنجاح",
              description: [
                `**المستهدف:** <@${targetUser.id}>`,
                `**الرصيد قبل:** ${formatCurrency(beforeBalance)}`,
                `**المبلغ المسحوب:** ${formatCurrency(amount)}`,
                `**الرصيد بعد:** ${formatCurrency(updated.balance)}`,
                `**تم تحويل المبلغ إلى:** ميزانية الدولة`
              ].join("\n"),
              color: 0x1f6b45
            })
          ],
          ephemeral: true
        });
        return;
      }

      if (interaction.customId === "modal_police_bank_freeze" || interaction.customId === "modal_police_bank_unfreeze" || interaction.customId === "modal_police_bank_seize_assets" || interaction.customId === "modal_police_bank_release_assets") {
        if (!(await ensurePoliceBankPermission(interaction))) {
          return;
        }

        const targetUser = await resolveUser(interaction.fields.getTextInputValue("target_user"));
        const reason = interaction.fields.getTextInputValue("reason");
        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        const account = getAccount(targetUser.id);
        if (!account) {
          await interaction.reply({ content: "هذا الشخص لا يملك حسابًا بنكيًا.", ephemeral: true });
          return;
        }

        if (interaction.customId === "modal_police_bank_freeze") {
          if (account.bankFrozen) {
            await interaction.reply({ content: "هذا الحساب مجمّد بالفعل.", ephemeral: true });
            return;
          }

          const updated = updateAccount(targetUser.id, (current) => {
            current.bankFrozen = true;
            current.bankFrozenReason = reason;
            current.bankFrozenBy = interaction.user.id;
            current.bankFrozenAt = new Date().toISOString();
            return current;
          });

          await sendPoliceBankLog({
            title: "❄️ **تجميد حساب بنكي**",
            description: "**تم تجميد حساب مواطن ومنع الخدمات البنكية عنه.**",
            fields: [
              { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
              ...buildPoliceBankTargetAuditFields(updated, targetUser.id),
              { name: "📝 **السبب**", value: `**${reason}**`, inline: false }
            ]
          });

          await client.users.fetch(targetUser.id).then((user) => user.send({ embeds: [buildBankFreezeDmEmbedPolished({ executorLabel: `<@${interaction.user.id}>`, reason })] }).catch(() => null)).catch(() => null);
          await interaction.reply({ content: `تم تجميد الحساب البنكي لـ <@${targetUser.id}>.`, ephemeral: true });
          return;
        }

        if (interaction.customId === "modal_police_bank_unfreeze") {
          if (!account.bankFrozen) {
            await interaction.reply({ content: "هذا الحساب غير مجمّد أصلًا.", ephemeral: true });
            return;
          }

          const updated = updateAccount(targetUser.id, (current) => {
            current.bankFrozen = false;
            current.bankFrozenReason = null;
            current.bankFrozenBy = null;
            current.bankFrozenAt = null;
            return current;
          });

          await sendPoliceBankLog({
            title: "✅ **رفع تجميد حساب بنكي**",
            description: "**تم رفع التجميد عن حساب مواطن وإعادة الخدمات البنكية له.**",
            fields: [
              { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
              ...buildPoliceBankTargetAuditFields(updated, targetUser.id),
              { name: "📝 **ملاحظة الرفع**", value: `**${reason}**`, inline: false }
            ]
          });

          await client.users.fetch(targetUser.id).then((user) => user.send({ embeds: [buildBankUnfreezeDmEmbedPolished({ executorLabel: `<@${interaction.user.id}>`, reason })] }).catch(() => null)).catch(() => null);
          await interaction.reply({ content: `تم رفع تجميد الحساب البنكي عن <@${targetUser.id}>.`, ephemeral: true });
          return;
        }

        if (interaction.customId === "modal_police_bank_seize_assets") {
          if (account.assetsSeized) {
            await interaction.reply({ content: "ممتلكات هذا الشخص محجوزة بالفعل.", ephemeral: true });
            return;
          }

          const snapshot = {
            cars: structuredClone(account.cars ?? {}),
            resources: structuredClone(account.resources ?? {}),
            weapons: structuredClone(account.weapons ?? {})
          };

          const updated = updateAccount(targetUser.id, (current) => {
            current.assetsSeized = true;
            current.assetsSeizedReason = reason;
            current.assetsSeizedBy = interaction.user.id;
            current.assetsSeizedAt = new Date().toISOString();
            current.seizedAssetsSnapshot = snapshot;
            current.cars = {};
            current.resources = { coal: 0, copper: 0, iron: 0, aluminum: 0, sulfur: 0, plastic: 0 };
            current.weapons = {};
            return current;
          });

          const guild = await client.guilds.fetch(config.guildId).catch(() => null);
          const member = guild ? await guild.members.fetch(targetUser.id).catch(() => null) : null;
          await member?.roles.remove(config.m9RoleId).catch(() => null);
          await member?.roles.remove(COLT_ROLE_ID).catch(() => null);

          await sendPoliceBankLog({
            title: "📦 **حجز ممتلكات مواطن**",
            description: "**تم حجز ممتلكات مواطن بالكامل من قبل الداخلية.**",
            fields: [
              { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
              ...buildPoliceBankTargetAuditFields(updated, targetUser.id),
              { name: "🚗 **عدد المركبات المحجوزة**", value: `**${Object.keys(snapshot.cars || {}).length}**`, inline: true },
              { name: "📝 **السبب**", value: `**${reason}**`, inline: false }
            ]
          });

          await client.users.fetch(targetUser.id).then((user) => user.send({ embeds: [buildAssetsSeizedDmEmbedPolished({ executorLabel: `<@${interaction.user.id}>`, reason })] }).catch(() => null)).catch(() => null);
          await interaction.reply({ content: `تم حجز ممتلكات <@${targetUser.id}> بالكامل.`, ephemeral: true });
          return;
        }

        if (!account.assetsSeized || !account.seizedAssetsSnapshot) {
          await interaction.reply({ content: "لا يوجد حجز ممتلكات مسجل على هذا الشخص.", ephemeral: true });
          return;
        }

        const snapshot = account.seizedAssetsSnapshot;
        const updated = updateAccount(targetUser.id, (current) => {
          current.assetsSeized = false;
          current.assetsSeizedReason = null;
          current.assetsSeizedBy = null;
          current.assetsSeizedAt = null;
          current.cars = structuredClone(snapshot.cars ?? {});
          current.resources = structuredClone(snapshot.resources ?? {});
          current.weapons = structuredClone(snapshot.weapons ?? {});
          current.seizedAssetsSnapshot = null;
          return current;
        });

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        const member = guild ? await guild.members.fetch(targetUser.id).catch(() => null) : null;
        if (updated?.weapons?.m9?.active) {
          await member?.roles.add(config.m9RoleId).catch(() => null);
        }
        if (updated?.weapons?.colt?.active) {
          await member?.roles.add(COLT_ROLE_ID).catch(() => null);
        }

        await sendPoliceBankLog({
          title: "🗝️ **رفع حجز ممتلكات**",
          description: "**تم رفع الحجز عن ممتلكات مواطن وإعادة ما كان محفوظًا له.**",
          fields: [
            { name: "🧑‍⚖️ **المنفذ**", value: `**<@${interaction.user.id}>**`, inline: true },
            ...buildPoliceBankTargetAuditFields(updated, targetUser.id),
            { name: "📝 **ملاحظة الرفع**", value: `**${reason}**`, inline: false }
          ]
        });

        await client.users.fetch(targetUser.id).then((user) => user.send({ embeds: [buildAssetsReleasedDmEmbedPolished({ executorLabel: `<@${interaction.user.id}>`, reason })] }).catch(() => null)).catch(() => null);
        await interaction.reply({ content: `تم رفع حجز الممتلكات عن <@${targetUser.id}>.`, ephemeral: true });
        return;
      }

      if (interaction.customId === "modal_transfer_resource") {
        const senderAccount = requireAccount(interaction.user.id);
        if (!senderAccount) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        const rawTarget = interaction.fields.getTextInputValue("target_user");
        const resourceKey = resolveResourceKeyInput(interaction.fields.getTextInputValue("resource_key"));
        const quantity = parseWholeNumberInput(interaction.fields.getTextInputValue("resource_quantity"));
        let targetUser = await resolveUser(rawTarget);

        if (!targetUser) {
          const targetAccountByName = findAccountByName(rawTarget);
          if (targetAccountByName?.discordUserId) {
            targetUser = await client.users.fetch(targetAccountByName.discordUserId).catch(() => null);
          }
        }

        if (!targetUser) {
          await interaction.reply({ content: "الشخص غير موجود.", ephemeral: true });
          return;
        }

        if (targetUser.id === interaction.user.id) {
          await interaction.reply({ content: "لا يمكنك تحويل الموارد لنفسك.", ephemeral: true });
          return;
        }

        if (!resourceKey || !RESOURCE_CATALOG[resourceKey]) {
          await interaction.reply({ content: "اسم المورد غير صحيح. اكتب مثلًا: فحم، نحاس، حديد، ألمنيوم، كبريت، بلاستيك.", ephemeral: true });
          return;
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
          await interaction.reply({ content: "الكمية غير صحيحة.", ephemeral: true });
          return;
        }

        const targetAccount = requireAccount(targetUser.id);
        if (!targetAccount) {
          await interaction.reply({ content: "الشخص لا يملك حسابًا بنكيًا.", ephemeral: true });
          return;
        }

        const senderAmount = Number(senderAccount.resources?.[resourceKey] || 0);
        if (senderAmount < quantity) {
          await interaction.reply({
            content: `لا تملك كمية كافية من ${RESOURCE_CATALOG[resourceKey].label}. المتوفر لديك: ${senderAmount}.`,
            ephemeral: true
          });
          return;
        }

        updateAccount(interaction.user.id, (current) => {
          current.resources[resourceKey] -= quantity;
          return current;
        });

        updateAccount(targetUser.id, (current) => {
          current.resources[resourceKey] += quantity;
          return current;
        });

        await targetUser.send({
          embeds: [
            buildResourceTransferDmEmbed({
              senderLabel: interaction.user.toString(),
              resourceKey,
              quantity
            })
          ]
        }).catch(() => null);

        await sendAuditLog(client, config.auditChannelId, {
          title: "📦 **تحويل موارد**",
          description: "**تم تحويل موارد بين حسابين بنجاح.**",
          fields: [
            { name: "👤 **المرسل**", value: `**<@${interaction.user.id}>**`, inline: true },
            { name: "📨 **المستلم**", value: `**<@${targetUser.id}>**`, inline: true },
            buildBankAccountAuditField(senderAccount, "🏦 **اسم حساب المرسل**"),
            buildBankAccountAuditField(targetAccount, "🏦 **اسم حساب المستلم**"),
            { name: "🧱 **المورد**", value: `**${RESOURCE_CATALOG[resourceKey].label}**`, inline: true },
            { name: "🔢 **الكمية**", value: `**${quantity}**`, inline: true }
          ]
        });

        await interaction.reply({
          content: `تم تحويل **${quantity}** من **${RESOURCE_CATALOG[resourceKey].label}** إلى ${targetUser}.`,
          ephemeral: true
        });
        return;
      }

      if (interaction.customId.startsWith("modal_buy_resource:")) {
        if (!(await ensureNoServiceHold(interaction))) {
          return;
        }

        const account = requireAccount(interaction.user.id);
        if (!account) {
          await interaction.reply({ content: "لا يوجد لديك حساب بنكي.", ephemeral: true });
          return;
        }

        const resourceKey = interaction.customId.split(":")[1];
        const quantity = parseWholeNumberInput(interaction.fields.getTextInputValue("resource_quantity"));
        const resource = RESOURCE_CATALOG[resourceKey];

        if (!resource || !Number.isFinite(quantity) || quantity <= 0) {
          await interaction.reply({ content: "الكمية المطلوبة غير صحيحة.", ephemeral: true });
          return;
        }

        const total = quantity * resource.price;
        if (account.balance < total) {
          await interaction.reply({ content: "رصيدك البنكي أقل من قيمة الشراء.", ephemeral: true });
          return;
        }

        updateAccount(interaction.user.id, (current) => {
          current.balance -= total;
          current.resources[resourceKey] += quantity;
          return current;
        });

        const updatedAccount = getAccount(interaction.user.id);
        appendTransaction({
          discordUserId: interaction.user.id,
          robloxUsername: updatedAccount.robloxUsername,
          type: "resource_purchase",
          amount: total,
          direction: "debit",
          balanceAfter: updatedAccount.balance,
          metadata: {
            resourceKey,
            quantity
          }
        });
        await sendAuditLog(client, config.auditChannelId, {
          title: "⛏️ **شراء مورد من المتجر**",
          description: "**تمت عملية شراء مورد وخصم قيمته من الحساب البنكي بنجاح.**",
          fields: [
            { name: "👤 **المشتري**", value: `**<@${interaction.user.id}>**`, inline: true },
            buildBankAccountAuditField(updatedAccount),
            { name: "🎮 **يوزر روبلوكس**", value: `**${updatedAccount.robloxUsername || "غير مسجل"}**`, inline: true },
            { name: "📦 **المورد**", value: `**${resource.label}**`, inline: true },
            { name: "🔢 **الكمية**", value: `**${quantity}**`, inline: true },
            { name: "💵 **القيمة**", value: `**${total.toLocaleString("en-US")} ريال**`, inline: true },
            { name: "💳 **الرصيد بعد الشراء**", value: `**${updatedAccount.balance.toLocaleString("en-US")} ريال**`, inline: true }
          ]
        });

        await interaction.reply({
          content: `تم شراء ${quantity} من ${resource.label} مقابل ${total.toLocaleString("en-US")} ريال.`,
          ephemeral: true
        });
        return;
      }

      if (interaction.customId.startsWith("modal_loan_reason:")) {
        const reason = interaction.fields.getTextInputValue("loan_reject_reason");
        await interaction.reply({ content: `تم تسجيل سبب الرفض: ${reason}`, ephemeral: true });
        return;
      }

      if (interaction.customId.startsWith("modal_hold_reason:")) {
        const requestId = interaction.customId.split(":")[1];
        const request = getHoldRequest(requestId);
        const reason = interaction.fields.getTextInputValue("hold_reject_reason");
        if (request) {
          updateHoldRequest(requestId, (current) => ({ ...current, status: "rejected_with_reason", reviewedBy: interaction.user.id, reason }));
          const member = await interaction.guild.members.fetch(request.userId).catch(() => null);
          await member?.send({
            embeds: [buildServiceHoldDecisionEmbedPolished({ approved: false, reason })]
          }).catch(() => null);
          await sendAuditLog(client, config.auditChannelId, {
            title: "🛡️ **رفض رفع إيقاف خدمات مع سبب**",
            description: "**تم رفض طلب رفع إيقاف الخدمات مع تسجيل السبب.**",
            fields: [
              { name: "👤 **العضو**", value: `**<@${request.userId}>**`, inline: true },
              { name: "🧑‍⚖️ **المراجع**", value: `**<@${interaction.user.id}>**`, inline: true },
              { name: "📝 **السبب**", value: `**${reason}**`, inline: false }
            ]
          });
        }
        await interaction.reply({ content: "تم رفض الطلب مع تسجيل السبب.", ephemeral: true });
      }
    }
  } catch (error) {
    const interactionLabel = interaction.isChatInputCommand()
      ? `/${interaction.commandName}`
      : interaction.customId || interaction.commandName || interaction.type;

    console.error(`[INTERACTION ERROR] ${interactionLabel}`, error);

    if (interaction.isAutocomplete()) {
      return;
    }

    const rawMessage = error instanceof Error ? error.message : String(error || "unknown_error");
    const safeMessage = rawMessage.length > 180 ? `${rawMessage.slice(0, 180)}...` : rawMessage;
    const fallback = {
      embeds: [
        buildPrivateNoticeEmbed({
          title: "⚠️ تعذر إكمال العملية",
          description: [
            "**حدث خطأ أثناء تنفيذ العملية.**",
            `**السبب المختصر:** \`${safeMessage}\``,
            "",
            "**جرّب مرة أخرى، وإذا استمرت المشكلة أرسل هذا السبب مع اسم الزر أو الأمر الذي ضغطته.**"
          ].join("\n")
        })
      ],
      ephemeral: true
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(fallback).catch(() => null);
    } else {
      await interaction.reply(fallback).catch(() => null);
    }
  }
});

app.get("/api/weapon-check", (req, res) => {
  return res.status(200).json({ ok: true, endpoint: "weapon-check", status: "ready" });
});
app.post("/api/weapon-check", async (req, res) => {
  try {
    const apiKey = req.headers["x-api-key"];
    if (apiKey !== config.internalApiKey) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const discordId = String(req.body?.discordId || "").trim();
    if (!discordId) {
      return res.status(400).json({ ok: false, error: "missing_discord_id" });
    }

    const result = await runWeaponCheckForDiscordId({
      discordId,
      sourceLabel: "roblox_weapon_check"
    });

    return res.status(200).json({
      ok: true,
      allowed: result.allowed,
      inServer: result.inServer,
      hasRole: result.hasRole,
      reason: result.reason
    });
  } catch (error) {
    console.error("Discord ID weapon-check failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

app.get("/web/health", (req, res) => {
  return res.status(200).json({ ok: true, service: "arab-world-bot-web-api" });
});

app.post("/web/account-login", async (req, res) => {
  try {
    if (!isAuthorizedInternalRequest(req)) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const robloxUsername = String(req.body?.robloxUsername || "").trim();
    const bankAccountId = String(req.body?.bankAccountId || req.body?.accountNumber || "").trim();

    if (!robloxUsername || !bankAccountId) {
      return res.status(400).json({ ok: false, error: "missing_credentials" });
    }

    const account = findAccountByAccountNumber(bankAccountId);
    if (!account) {
      return res.status(404).json({ ok: false, error: "account_not_found" });
    }

    if (String(account.robloxUsername || "").trim().toLowerCase() !== robloxUsername.toLowerCase()) {
      return res.status(403).json({ ok: false, error: "username_mismatch" });
    }

    return res.status(200).json({
      ok: true,
      ...buildWebsiteAccountSnapshot(account)
    });
  } catch (error) {
    console.error("Website account-login failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

app.post("/web/account-balance", async (req, res) => {
  try {
    if (!isAuthorizedInternalRequest(req)) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const bankAccountId = String(req.body?.bankAccountId || req.body?.accountNumber || "").trim();
    if (!bankAccountId) {
      return res.status(400).json({ ok: false, error: "missing_account_number" });
    }

    const account = findAccountByAccountNumber(bankAccountId);
    if (!account) {
      return res.status(404).json({ ok: false, error: "account_not_found" });
    }

    return res.status(200).json({
      ok: true,
      ...buildWebsiteAccountSnapshot(account)
    });
  } catch (error) {
    console.error("Website account-balance failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

app.post("/web/buy-car", async (req, res) => {
  try {
    if (!isAuthorizedInternalRequest(req)) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const bankAccountId = String(req.body?.bankAccountId || req.body?.accountNumber || "").trim();
    const robloxUsername = String(req.body?.robloxUsername || "").trim();
    const vehicleName = String(req.body?.vehicleName || req.body?.carName || req.body?.carId || "").trim();
    const amount = Number(req.body?.amount);

    if (!bankAccountId || !robloxUsername || !vehicleName) {
      return res.status(400).json({ ok: false, error: "missing_purchase_fields" });
    }

    const account = findAccountByAccountNumber(bankAccountId);
    if (!account) {
      return res.status(404).json({ ok: false, error: "account_not_found" });
    }

    if (String(account.robloxUsername || "").trim().toLowerCase() !== robloxUsername.toLowerCase()) {
      return res.status(403).json({ ok: false, error: "username_mismatch" });
    }

    const result = await processWebsiteCarPurchase({
      account,
      vehicleName,
      requestedPrice: Number.isFinite(amount) ? amount : null,
      sourceLabel: "website_purchase"
    });

    if (!result.ok) {
      const statusMap = {
        missing_vehicle_name: 400,
        account_frozen: 403,
        vehicle_already_owned: 409,
        invalid_price: 400,
        insufficient_balance: 400
      };

      return res.status(statusMap[result.error] || 400).json({
        ok: false,
        error: result.error,
        price: result.price || 0,
        account: result.account ? buildWebsiteAccountSnapshot(result.account) : null
      });
    }

    return res.status(200).json({
      ok: true,
      vehicleName: result.vehicleName,
      price: result.price,
      account: buildWebsiteAccountSnapshot(result.account)
    });
  } catch (error) {
    console.error("Website buy-car failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

app.post("/erlc/robbery-success", async (req, res) => {
  try {
    if (req.headers["x-webhook-key"] !== config.erlcWebhookKey) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const { robloxUsername, robberyType, success } = extractRobberyEventPayload(req.body ?? {});
    const normalizedType = normalizeRobberyTypeInput(robberyType);
    const reward = ROBBERY_REWARDS[normalizedType];

    console.log("[ROBBERY WEBHOOK RECEIVED]", JSON.stringify({
      robloxUsername,
      robberyType,
      normalizedType,
      success,
      rawBody: req.body ?? {}
    }));

    if (!robloxUsername || !normalizedType || (success !== true && success !== false)) {
      console.log("[ROBBERY WEBHOOK SKIP]", JSON.stringify({
        robloxUsername,
        robberyType,
        normalizedType,
        success,
        reward: reward ?? null
      }));
      return res.status(400).json({ ok: false, error: "invalid_payload" });
    }

    const result = await processRobberyReward({
      robloxUsername,
      robberyType: normalizedType,
      sourceLabel: "robbery_webhook",
      forceSuccess: success
    });

    if (!result.ok) {
      const status = result.error === "account_not_found" ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error });
    }

    return res.json({
      ok: true,
      robberyType: result.robberyType,
      success: result.success,
      reward: result.reward ?? 0,
      balance: result.balance ?? null
    });
  } catch (error) {
    console.error("ER:LC robbery webhook failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

app.post("/erlc/balance-change", async (req, res) => {
  try {
    if (req.headers["x-webhook-key"] !== config.erlcWebhookKey) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }

    const { robloxUsername, amount, operationType, reason } = req.body ?? {};
    const value = Number(amount);
    const normalizedType = String(operationType || "").trim().toLowerCase();

    if (!robloxUsername || !Number.isFinite(value) || value <= 0 || !normalizedType) {
      return res.status(400).json({ ok: false, error: "invalid_payload" });
    }

    const account = findAccountByRobloxUsername(robloxUsername);
    if (!account) {
      return res.status(404).json({ ok: false, error: "account_not_found" });
    }

    const creditTypes = ["deposit", "reward", "salary", "bonus"];
    const debitTypes = ["withdraw", "fine", "purchase", "penalty"];
    const isCredit = creditTypes.includes(normalizedType);
    const isDebit = debitTypes.includes(normalizedType);

    if (!isCredit && !isDebit) {
      return res.status(400).json({ ok: false, error: "unsupported_operation_type" });
    }

    if (isDebit && account.balance < value) {
      return res.status(400).json({ ok: false, error: "insufficient_balance" });
    }

    const updated = updateAccount(account.discordUserId, (current) => {
      current.balance += isCredit ? value : -value;
      return current;
    });

    appendTransaction({
      discordUserId: account.discordUserId,
      robloxUsername,
      type: normalizedType,
      amount: value,
      direction: isCredit ? "credit" : "debit",
      balanceAfter: updated.balance,
      metadata: {
        reason: reason || "No reason provided"
      }
    });

    await sendAuditLog(client, config.auditChannelId, {
      title: isCredit ? "💰 **إضافة أموال إلى الحساب**" : "🏦 **خصم أو سحب أموال من الحساب**",
      description: isCredit
        ? "**تمت إضافة مبلغ للحساب البنكي وتسجيل العملية بنجاح.**"
        : "**تم خصم أو سحب مبلغ من الحساب البنكي وتسجيل العملية بنجاح.**",
      fields: [
        { name: "👤 **صاحب الحساب**", value: `**<@${account.discordUserId}>**`, inline: true },
        buildBankAccountAuditField(account),
        { name: "🎮 **يوزر روبلوكس**", value: `**${robloxUsername}**`, inline: true },
        { name: "🧾 **نوع العملية**", value: `**${normalizedType}**`, inline: true },
        { name: "💵 **المبلغ**", value: `**${value.toLocaleString("en-US")} ريال**`, inline: true },
        { name: "💳 **الرصيد بعد العملية**", value: `**${updated.balance.toLocaleString("en-US")} ريال**`, inline: true },
        { name: "📝 **السبب**", value: `**${reason || "No reason provided"}**`, inline: false }
      ]
    });

    await sendPoliceBankLog({
      title: isCredit ? "💰 **عملية إيداع على حساب مواطن**" : "🏦 **عملية خصم على حساب مواطن**",
      description: "**تم تسجيل حركة بنكية جديدة داخل لوق الداخلية.**",
      fields: [
        { name: "👤 **صاحب الحساب**", value: `**<@${account.discordUserId}>**`, inline: true },
        buildBankAccountAuditField(updated),
        { name: "🧾 **نوع العملية**", value: `**${normalizedType}**`, inline: true },
        { name: "💵 **المبلغ**", value: `**${formatCurrency(value)}**`, inline: true },
        { name: "💳 **الرصيد الحالي**", value: `**${formatCurrency(updated.balance)}**`, inline: true },
        { name: "📝 **السبب**", value: `**${reason || "No reason provided"}**`, inline: false }
      ]
    });

    return res.json({
      ok: true,
      operationType: normalizedType,
      amount: value,
      balance: updated.balance
    });
  } catch (error) {
    console.error("ER:LC balance-change webhook failure:", error);
    return res.status(500).json({ ok: false, error: "internal_error" });
  }
});

client.on(Events.MessageCreate, async (message) => {
  try {
    await handleCraftingDmMessage(message);
  } catch (error) {
    console.error("Crafting DM handler failed:", error);
  }
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);

  applyWeeklyBudgetAllowances();
  await processExpiredWeapons().catch((error) => {
    console.error("Initial weapon expiry check failed:", error);
  });
  await pollKillLogs().catch((error) => {
    console.error("Initial kill log poll failed:", error);
  });
  await pollActiveVehicles().catch((error) => {
    console.error("Initial vehicle poll failed:", error);
  });
  await pollEmergencyCallsForRobberies().catch((error) => {
    console.error("Initial emergency calls poll failed:", error);
  });
  setInterval(() => {
    applyWeeklyBudgetAllowances();
  }, 60 * 60 * 1000);
  setInterval(() => {
    processExpiredWeapons().catch((error) => {
      console.error("Scheduled weapon expiry check failed:", error);
    });
  }, 60 * 60 * 1000);
  setInterval(() => {
    pollKillLogs().catch((error) => {
      console.error("Scheduled kill log poll failed:", error);
    });
  }, config.erlcKillLogsPollIntervalMs);
  setInterval(() => {
    pollActiveVehicles().catch((error) => {
      console.error("Scheduled vehicle poll failed:", error);
    });
  }, config.erlcVehiclesPollIntervalMs);
  setInterval(() => {
    pollEmergencyCallsForRobberies().catch((error) => {
      console.error("Scheduled emergency calls poll failed:", error);
    });
  }, config.erlcEmergencyCallsPollIntervalMs);
  app.listen(config.port, () => {
    console.log(`ER:LC webhook listening on port ${config.port}`);
  });
});

client.login(config.token);








