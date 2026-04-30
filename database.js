import fs from "fs";
import path from "path";
import { CITIZEN_VEHICLE_NAMES, DEFAULT_FREE_VEHICLE_NAMES } from "../constants.js";
import { BUDGET_DEFINITIONS } from "../budget-system.js";

const dataDir = path.resolve(process.cwd(), "data");
const dataFile = path.join(dataDir, "store.json");
const legacyDataDir = path.resolve("C:\\Users\\Dell\\Documents\\Codex\\2026-04-23-new-chat\\data");
const legacyDataFile = path.join(legacyDataDir, "store.json");

const defaultStore = {
  accounts: {},
  pendingPins: {},
  pendingTransfers: {},
  loans: {},
  transactions: [],
  budgets: {},
  budgetTransactions: [],
  fines: {},
  holdRequests: {},
  vehiclePrices: {},
  vehicleCatalog: [...new Set([...CITIZEN_VEHICLE_NAMES, ...DEFAULT_FREE_VEHICLE_NAMES])]
};

function ensureStore() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(dataFile) && fs.existsSync(legacyDataFile)) {
    fs.copyFileSync(legacyDataFile, dataFile);
  }

  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(defaultStore, null, 2), "utf8");
  }
}

function readStore() {
  ensureStore();
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeStore(store) {
  ensureStore();
  fs.writeFileSync(dataFile, JSON.stringify(store, null, 2), "utf8");
}

function makeAccountNumber() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizeVehicleName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function normalizeVehicleLookupKey(value) {
  return normalizeVehicleName(value).replace(/[^A-Z0-9]/g, "");
}

function normalizeVehicleComparableName(value) {
  return normalizeVehicleName(value)
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\b(STOCK|BASE|EDITION|SEDAN|SUV|TRUCK|CAR)\b/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getVehicleComparableTokens(value) {
  return normalizeVehicleComparableName(value)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token && token.length > 1);
}

function areVehicleNamesEquivalent(left, right) {
  const leftLookup = normalizeVehicleLookupKey(left);
  const rightLookup = normalizeVehicleLookupKey(right);
  if (!leftLookup || !rightLookup) {
    return false;
  }

  if (leftLookup === rightLookup) {
    return true;
  }

  const leftComparable = normalizeVehicleComparableName(left);
  const rightComparable = normalizeVehicleComparableName(right);
  if (leftComparable && rightComparable && leftComparable === rightComparable) {
    return true;
  }

  const compactLeft = leftComparable.replace(/\s+/g, "");
  const compactRight = rightComparable.replace(/\s+/g, "");
  if (compactLeft && compactRight && (compactLeft.includes(compactRight) || compactRight.includes(compactLeft))) {
    return true;
  }

  const leftTokens = getVehicleComparableTokens(left);
  const rightTokens = getVehicleComparableTokens(right);
  if (!leftTokens.length || !rightTokens.length) {
    return false;
  }

  const overlap = leftTokens.filter((token) => rightTokens.includes(token));
  const minTokenCount = Math.min(leftTokens.length, rightTokens.length);

  if (overlap.length >= minTokenCount && overlap.length >= 2) {
    return true;
  }

  if (minTokenCount === 1 && overlap.length === 1) {
    const [leftToken] = leftTokens;
    const [rightToken] = rightTokens;
    return leftToken.length >= 5 && rightToken.length >= 5;
  }

  return false;
}

function prettifyVehicleName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ");
}

function ensureAccountShape(account) {
  account.resources ??= {
    coal: 0,
    copper: 0,
    iron: 0,
    aluminum: 0,
    sulfur: 0,
    plastic: 0
  };
  account.weapons ??= {};
  account.cars ??= {};
  account.crafting ??= {
    tableLevel: 0,
    cooldownEndsAt: null,
    lastChallengeAt: null
  };
  account.salaryClaims ??= {};
  account.bankFrozen ??= false;
  account.bankFrozenReason ??= null;
  account.bankFrozenBy ??= null;
  account.bankFrozenAt ??= null;
  account.assetsSeized ??= false;
  account.assetsSeizedReason ??= null;
  account.assetsSeizedBy ??= null;
  account.assetsSeizedAt ??= null;
  account.seizedAssetsSnapshot ??= null;
  return account;
}

function ensureBudgetStoreShape(store) {
  store.budgets ??= {};
  store.budgetTransactions ??= [];

  for (const definition of Object.values(BUDGET_DEFINITIONS)) {
    store.budgets[definition.key] ??= {
      key: definition.key,
      balance: Number(definition.startingBalance || 0),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastWeeklyAllowanceAt: null
    };

    store.budgets[definition.key].balance = Number(store.budgets[definition.key].balance || 0);
    store.budgets[definition.key].updatedAt ??= new Date().toISOString();
    store.budgets[definition.key].createdAt ??= new Date().toISOString();
    store.budgets[definition.key].lastWeeklyAllowanceAt ??= null;
  }

  return store;
}

function ensureVehicleStoreShape(store) {
  ensureBudgetStoreShape(store);
  store.vehiclePrices ??= {};
  store.vehicleCatalog ??= [];

  for (const vehicleName of [...CITIZEN_VEHICLE_NAMES, ...DEFAULT_FREE_VEHICLE_NAMES]) {
    const normalized = normalizeVehicleName(vehicleName);
    if (!normalized) {
      continue;
    }

    const exists = store.vehicleCatalog.some((name) => normalizeVehicleName(name) === normalized);
    if (!exists) {
      store.vehicleCatalog.push(prettifyVehicleName(vehicleName));
    }
  }

  return store;
}

function ensureVehicleRegistered(store, vehicleName) {
  ensureBudgetStoreShape(store);
  store.vehiclePrices ??= {};
  store.vehicleCatalog ??= [];
  const normalized = normalizeVehicleName(vehicleName);
  if (!normalized) {
    return;
  }

  const exists = store.vehicleCatalog.some((name) => normalizeVehicleName(name) === normalized);
  if (!exists) {
    store.vehicleCatalog.push(prettifyVehicleName(vehicleName));
  }
}

export function getAccount(userId) {
  const store = readStore();
  const account = store.accounts[userId] ?? null;
  return account ? ensureAccountShape(account) : null;
}

export function createPendingPin(userId, payload) {
  const store = readStore();
  const pin = String(Math.floor(1000 + Math.random() * 9000));
  store.pendingPins[userId] = {
    ...payload,
    pin,
    createdAt: new Date().toISOString()
  };
  writeStore(store);
  return pin;
}

export function getPendingPin(userId) {
  const store = readStore();
  return store.pendingPins[userId] ?? null;
}

export function createAccount(userId, payload) {
  const store = readStore();
  const accountNumber = makeAccountNumber();

  store.accounts[userId] = {
    discordUserId: userId,
    name: payload.name,
    age: payload.age,
    country: payload.country,
    robloxUsername: payload.robloxUsername,
    info: payload.info,
    pin: payload.pin,
    accountNumber,
    balance: 0,
    resources: {
      coal: 0,
      copper: 0,
      iron: 0,
      aluminum: 0,
      sulfur: 0,
      plastic: 0
    },
    weapons: {},
    cars: {},
    crafting: {
      tableLevel: 0,
      cooldownEndsAt: null,
      lastChallengeAt: null
    },
    salaryClaims: {},
    bankFrozen: false,
    bankFrozenReason: null,
    bankFrozenBy: null,
    bankFrozenAt: null,
    assetsSeized: false,
    assetsSeizedReason: null,
    assetsSeizedBy: null,
    assetsSeizedAt: null,
    seizedAssetsSnapshot: null,
    createdAt: new Date().toISOString()
  };

  delete store.pendingPins[userId];
  writeStore(store);
  return store.accounts[userId];
}

export function updateAccount(userId, updater) {
  const store = readStore();
  const current = store.accounts[userId];
  if (!current) {
    return null;
  }

  store.accounts[userId] = ensureAccountShape(updater(structuredClone(ensureAccountShape(current))));
  writeStore(store);
  return store.accounts[userId];
}

export function removeAccountByName(name) {
  const store = readStore();
  const normalized = normalizeName(name);

  if (!normalized) {
    return null;
  }

  const entry = Object.entries(store.accounts).find(([, account]) => normalizeName(account.name) === normalized);
  if (!entry) {
    return null;
  }

  const [userId, account] = entry;
  delete store.accounts[userId];
  delete store.pendingPins[userId];

  for (const transferId of Object.keys(store.pendingTransfers)) {
    const transfer = store.pendingTransfers[transferId];
    if (transfer?.fromUserId === userId || transfer?.toUserId === userId) {
      delete store.pendingTransfers[transferId];
    }
  }

  writeStore(store);
  return account;
}

export function createTransfer(payload) {
  const store = readStore();
  const transferId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  store.pendingTransfers[transferId] = {
    ...payload,
    transferId,
    createdAt: new Date().toISOString()
  };
  writeStore(store);
  return store.pendingTransfers[transferId];
}

export function getTransfer(transferId) {
  const store = readStore();
  return store.pendingTransfers[transferId] ?? null;
}

export function consumeTransfer(transferId) {
  const store = readStore();
  const record = store.pendingTransfers[transferId] ?? null;
  delete store.pendingTransfers[transferId];
  writeStore(store);
  return record;
}

export function allAccounts() {
  const store = readStore();
  for (const userId of Object.keys(store.accounts)) {
    ensureAccountShape(store.accounts[userId]);
  }
  return store.accounts;
}

export function findAccountByRobloxUsername(robloxUsername) {
  const store = readStore();
  const normalized = String(robloxUsername || "").trim().toLowerCase();

  const account = Object.values(store.accounts).find((entry) => {
    return String(entry.robloxUsername || "").trim().toLowerCase() === normalized;
  }) ?? null;

  return account ? ensureAccountShape(account) : null;
}

export function findAccountByAccountNumber(accountNumber) {
  const store = readStore();
  const normalized = String(accountNumber || "").trim();
  if (!normalized) {
    return null;
  }

  const account = Object.values(store.accounts).find((entry) => {
    return String(entry.accountNumber || "").trim() === normalized;
  }) ?? null;

  return account ? ensureAccountShape(account) : null;
}

export function findAccountByName(name) {
  const store = readStore();
  const normalized = normalizeName(name);

  if (!normalized) {
    return null;
  }

  const accounts = Object.values(store.accounts);
  const exactMatch = accounts.find((account) => normalizeName(account.name) === normalized);
  if (exactMatch) {
    return ensureAccountShape(exactMatch);
  }

  const partialMatch = accounts.find((account) => normalizeName(account.name).includes(normalized)) ?? null;
  return partialMatch ? ensureAccountShape(partialMatch) : null;
}

export function appendTransaction(entry) {
  const store = readStore();
  const record = {
    id: `${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    createdAt: new Date().toISOString(),
    ...entry
  };
  store.transactions.push(record);
  writeStore(store);
  return record;
}

export function listTransactionsForUser(discordUserId, limit = 10) {
  const store = readStore();
  return store.transactions
    .filter((entry) => entry.discordUserId === discordUserId)
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, limit);
}

function appendBudgetTransaction(store, entry) {
  ensureBudgetStoreShape(store);
  const record = {
    id: `${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    createdAt: new Date().toISOString(),
    ...entry
  };
  store.budgetTransactions.push(record);
  return record;
}

export function getBudget(budgetKey) {
  const store = ensureBudgetStoreShape(readStore());
  return store.budgets[budgetKey] ?? null;
}

export function listBudgetTransactions(budgetKey, limit = 20) {
  const store = ensureBudgetStoreShape(readStore());
  return store.budgetTransactions
    .filter((entry) => entry.budgetKey === budgetKey)
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, limit);
}

export function updateBudget(budgetKey, updater) {
  const store = ensureBudgetStoreShape(readStore());
  const current = store.budgets[budgetKey];
  if (!current) {
    return null;
  }

  store.budgets[budgetKey] = {
    ...updater(structuredClone(current)),
    key: budgetKey,
    updatedAt: new Date().toISOString()
  };
  writeStore(store);
  return store.budgets[budgetKey];
}

export function applyBudgetTransaction({
  budgetKey,
  type,
  amount,
  actorUserId = null,
  targetUserId = null,
  note = "",
  label = ""
}) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { ok: false, error: "invalid_amount" };
  }

  const store = ensureBudgetStoreShape(readStore());
  const budget = store.budgets[budgetKey];
  if (!budget) {
    return { ok: false, error: "budget_not_found" };
  }

  const isCredit = ["deposit", "weekly_allowance", "fine_income", "manual_add"].includes(type);
  if (!isCredit && budget.balance < numericAmount) {
    return { ok: false, error: "insufficient_budget_balance" };
  }

  budget.balance += isCredit ? numericAmount : -numericAmount;
  budget.updatedAt = new Date().toISOString();

  const transaction = appendBudgetTransaction(store, {
    budgetKey,
    type,
    label: label || type,
    amount: numericAmount,
    direction: isCredit ? "credit" : "debit",
    actorUserId,
    targetUserId,
    note,
    balanceAfter: budget.balance
  });

  writeStore(store);
  return { ok: true, budget: store.budgets[budgetKey], transaction };
}

export function applyWeeklyBudgetAllowances() {
  const store = ensureBudgetStoreShape(readStore());
  const now = Date.now();
  let changed = false;
  const applied = [];

  for (const definition of Object.values(BUDGET_DEFINITIONS)) {
    const amount = Number(definition.weeklyAllowance || 0);
    if (amount <= 0) {
      continue;
    }

    const budget = store.budgets[definition.key];
    if (!budget.lastWeeklyAllowanceAt) {
      budget.lastWeeklyAllowanceAt = new Date(now).toISOString();
      changed = true;
      continue;
    }

    const lastAppliedAt = new Date(budget.lastWeeklyAllowanceAt).getTime();

    if (now - lastAppliedAt < 7 * 24 * 60 * 60 * 1000) {
      continue;
    }

    budget.balance += amount;
    budget.updatedAt = new Date().toISOString();
    budget.lastWeeklyAllowanceAt = new Date(now).toISOString();
    appendBudgetTransaction(store, {
      budgetKey: definition.key,
      type: "weekly_allowance",
      label: "إضافة أسبوعية",
      amount,
      direction: "credit",
      actorUserId: null,
      targetUserId: null,
      note: "إضافة أسبوعية تلقائية",
      balanceAfter: budget.balance
    });
    changed = true;
    applied.push({ budgetKey: definition.key, amount, balance: budget.balance });
  }

  if (changed) {
    writeStore(store);
  }

  return applied;
}

function makeFourDigitId() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function createFine(payload) {
  const store = readStore();
  const fineId = makeFourDigitId();
  store.fines[fineId] = {
    fineId,
    status: "unpaid",
    createdAt: new Date().toISOString(),
    ...payload
  };
  writeStore(store);
  return store.fines[fineId];
}

export function getFine(fineId) {
  const store = readStore();
  return store.fines[String(fineId)] ?? null;
}

export function getFinesForUser(discordUserId) {
  const store = readStore();
  return Object.values(store.fines).filter((fine) => fine.targetUserId === discordUserId);
}

export function listAllFines() {
  const store = readStore();
  return Object.values(store.fines);
}

export function updateFine(fineId, updater) {
  const store = readStore();
  const current = store.fines[String(fineId)];
  if (!current) {
    return null;
  }

  store.fines[String(fineId)] = updater(structuredClone(current));
  writeStore(store);
  return store.fines[String(fineId)];
}

export function removeFine(fineId) {
  const store = readStore();
  const record = store.fines[String(fineId)] ?? null;
  delete store.fines[String(fineId)];
  writeStore(store);
  return record;
}

export function createHoldRequest(payload) {
  const store = readStore();
  const requestId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  store.holdRequests[requestId] = {
    requestId,
    status: "pending",
    createdAt: new Date().toISOString(),
    ...payload
  };
  writeStore(store);
  return store.holdRequests[requestId];
}

export function getHoldRequest(requestId) {
  const store = readStore();
  return store.holdRequests[requestId] ?? null;
}

export function updateHoldRequest(requestId, updater) {
  const store = readStore();
  const current = store.holdRequests[requestId];
  if (!current) {
    return null;
  }

  store.holdRequests[requestId] = updater(structuredClone(current));
  writeStore(store);
  return store.holdRequests[requestId];
}

export function registerVehicleName(vehicleName) {
  const store = readStore();
  ensureVehicleRegistered(store, vehicleName);
  writeStore(store);
  return prettifyVehicleName(vehicleName);
}

export function listVehicleCatalog() {
  const store = ensureVehicleStoreShape(readStore());
  const ownedVehicles = Object.values(store.accounts).flatMap((account) => {
    const cars = ensureAccountShape(account).cars;
    return Object.values(cars).map((car) => car.name);
  });

  const merged = [...store.vehicleCatalog, ...Object.values(store.vehiclePrices).map((entry) => entry.name), ...ownedVehicles];
  const seen = new Set();
  return merged
    .map(prettifyVehicleName)
    .filter(Boolean)
    .filter((vehicleName) => {
      const normalized = normalizeVehicleName(vehicleName);
      if (seen.has(normalized)) {
        return false;
      }
      seen.add(normalized);
      return true;
    })
    .sort((left, right) => left.localeCompare(right));
}

export function setVehiclePrice(vehicleName, price) {
  const store = readStore();
  const normalized = normalizeVehicleName(vehicleName);
  if (!normalized) {
    return null;
  }

  const cleanName = prettifyVehicleName(vehicleName);
  ensureVehicleRegistered(store, cleanName);
  store.vehiclePrices[normalized] = {
    name: cleanName,
    price: Number(price),
    updatedAt: new Date().toISOString()
  };
  writeStore(store);
  return store.vehiclePrices[normalized];
}

export function getVehiclePriceRecord(vehicleName) {
  const store = ensureVehicleStoreShape(readStore());
  const normalized = normalizeVehicleName(vehicleName);
  if (!normalized) {
    return null;
  }

  const record = store.vehiclePrices[normalized];
  if (!record) {
    return null;
  }

  return {
    ...record,
    name: prettifyVehicleName(record.name)
  };
}

export function addOwnedVehicle(userId, vehicleName, metadata = {}) {
  return updateAccount(userId, (current) => {
    current.cars ??= {};
    const normalized = normalizeVehicleName(vehicleName);
    current.cars[normalized] = {
      name: prettifyVehicleName(vehicleName),
      purchasedAt: new Date().toISOString(),
      purchasePrice: Number(metadata.purchasePrice ?? 0),
      grantedBy: metadata.grantedBy ?? null,
      source: metadata.source ?? "purchase"
    };
    return current;
  });
}

export function removeOwnedVehicle(userId, vehicleName) {
  const store = readStore();
  const account = store.accounts[userId];
  if (!account) {
    return null;
  }

  ensureAccountShape(account);
  const normalized = normalizeVehicleName(vehicleName);
  const record = account.cars[normalized] ?? null;
  if (!record) {
    return null;
  }

  delete account.cars[normalized];
  writeStore(store);
  return record;
}

export function listOwnedVehicles(userId) {
  const account = getAccount(userId);
  if (!account) {
    return [];
  }

  return Object.values(account.cars ?? {}).sort((left, right) => left.name.localeCompare(right.name));
}

export function userOwnsVehicle(userId, vehicleName) {
  const account = getAccount(userId);
  if (!account) {
    return false;
  }

  const normalized = normalizeVehicleName(vehicleName);
  if (account.cars?.[normalized]) {
    return true;
  }

  const lookupKey = normalizeVehicleLookupKey(vehicleName);
  if (!lookupKey) {
    return false;
  }

  return Object.entries(account.cars ?? {}).some(([storedKey, record]) => {
    return normalizeVehicleLookupKey(storedKey) === lookupKey
      || normalizeVehicleLookupKey(record?.name) === lookupKey;
  }) || Object.values(account.cars ?? {}).some((record) => {
    return areVehicleNamesEquivalent(record?.name, vehicleName);
  });
}
