// ---------- Configuration ----------
const CONFIG = {
  // Бесплатный эндпоинт без ключа API. Для платного провайдера замените, например на:
  // "https://v6.exchangerate-api.com/v6/YOUR_API_KEY/latest/USD"
  API_URL: "https://open.er-api.com/v6/latest/USD",
  CACHE_MS: 60 * 60 * 1000, // кэш курсов на один час
  TIMEOUT_MS: 8000,
  DEFAULT_FROM: "USD",
  DEFAULT_TO: "EUR"
};

// Приблизительные резервные курсы за 1 USD. Используются только если API недоступен.
const FALLBACK_RATES = {
  USD: 1, EUR: 0.92, GBP: 0.79, JPY: 150, CAD: 1.36, AUD: 1.52,
  CHF: 0.88, CNY: 7.2, INR: 83, KGS: 87.5, RUB: 92, TRY: 32
};

// ---------- State ----------
let cache = null; // { rates, updated, fetchedAt }
let usingFallback = false;

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const amountEl = $("amount");
const fromEl = $("from");
const toEl = $("to");
const resultEl = $("result");
const rateEl = $("rate");
const statusEl = $("status");
const swapBtn = $("swap");
const refreshBtn = $("refresh");

// ---------- API integration ----------
async function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function loadRates(force = false) {
  const fresh = cache && Date.now() - cache.fetchedAt < CONFIG.CACHE_MS;
  if (fresh && !force) return;

  setBusy(true);
  statusEl.className = "status";
  statusEl.textContent = "Получаем актуальные курсы…";

  try {
    const data = await fetchWithTimeout(CONFIG.API_URL, CONFIG.TIMEOUT_MS);
    if (data.result !== "success" || !data.rates) {
      throw new Error(data["error-type"] || "Неожиданный ответ API");
    }
    cache = {
      rates: data.rates,
      updated: data.time_last_update_utc || "неизвестно",
      fetchedAt: Date.now()
    };
    usingFallback = false;
    statusEl.textContent = `Актуальные курсы · обновлено ${cache.updated}`;
  } catch (err) {
    // Если live-курсы уже загружались, оставляем их. Иначе берём резервные.
    if (!cache) {
      cache = { rates: FALLBACK_RATES, updated: "резервные курсы", fetchedAt: Date.now() };
      usingFallback = true;
    }
    statusEl.className = "status error";
    const source = usingFallback ? "резервные курсы" : "последние загруженные курсы";
    statusEl.textContent = `Не удалось получить курсы (${err.message}). Показаны ${source}.`;
  } finally {
    setBusy(false);
  }

  populateSelects();
  convert();
}

// ---------- UI ----------
function populateSelects() {
  const codes = Object.keys(cache.rates).sort();
  const prevFrom = fromEl.value || CONFIG.DEFAULT_FROM;
  const prevTo = toEl.value || CONFIG.DEFAULT_TO;

  [fromEl, toEl].forEach((sel) => {
    sel.innerHTML = codes.map((c) => `<option value="${c}">${c}</option>`).join("");
  });

  fromEl.value = codes.includes(prevFrom) ? prevFrom : codes[0];
  toEl.value = codes.includes(prevTo) ? prevTo : codes[0];
}

function convert() {
  if (!cache) return;

  const amount = parseFloat(amountEl.value);
  const from = fromEl.value;
  const to = toEl.value;
  const r = cache.rates;

  if (!Number.isFinite(amount) || amount < 0) {
    resultEl.textContent = "Введите корректную сумму";
    rateEl.textContent = "";
    return;
  }

  // Все курсы даны за 1 USD, поэтому конвертируем через USD.
  const rate = r[to] / r[from];
  const converted = amount * rate;

  resultEl.textContent = `${formatNumber(converted)} ${to}`;
  rateEl.textContent = `1 ${from} = ${formatNumber(rate, 6)} ${to}`;
}

function formatNumber(n, maxDigits = 2) {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: n < 1 ? 6 : maxDigits
  });
}

function setBusy(busy) {
  refreshBtn.disabled = busy;
  swapBtn.disabled = busy;
}

// ---------- Events ----------
amountEl.addEventListener("input", convert);
fromEl.addEventListener("change", convert);
toEl.addEventListener("change", convert);

swapBtn.addEventListener("click", () => {
  [fromEl.value, toEl.value] = [toEl.value, fromEl.value];
  convert();
});

refreshBtn.addEventListener("click", () => loadRates(true));

// ---------- Init ----------
loadRates();
