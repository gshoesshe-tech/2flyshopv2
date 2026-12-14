
/* 2FLY Wholesale System (Fixed)
   PATCH: NOVEMBER_SALE - November 10–13, 2026 category deals (Asia/Manila), with entry popup and automatic normal-price restore
   - Handles Landing, Shop, and Admin logic
   - Uses the Cloudflare API client in config.js
*/

// Same-origin Cloudflare API. No database credentials are shipped to browsers.
function money(val) {
  return '₱' + (Number(val) || 0).toLocaleString('en-US');
}
function getBackend() { return window.TwoFlyAPI; }

function clampInt(v, min = 1) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n) || isNaN(n)) return min;
  return Math.max(min, n);
}

// Shortcut selectors
const $ = (sel, p = document) => p.querySelector(sel);
const $$ = (sel, p = document) => p.querySelectorAll(sel);


// Preserve imported/local URLs without routing images back through Supabase.
function toCDN(url) { return String(url || '').trim(); }

// ---------------- LANDING (index.html) ----------------
// 2. FIX: Added logic for the Landing page
function initLanding() {
  const enterBtn = $("#enterBtn");
  const fade = $("#enterFade");
  const video = $("#landingVideo");
  const soundBtn = $("#soundBtn");

  // Handle Enter
  enterBtn?.addEventListener("click", () => {
    // Fade out effect
    fade.classList.add("is-on");
    // Wait for transition then go to shop
    setTimeout(() => {
      window.location.href = "./shop.html";
    }, 450);
  });

  // Handle Sound Toggle
  soundBtn?.addEventListener("click", () => {
    if(!video) return;
    video.muted = !video.muted;
    // Optional: Visual feedback
    soundBtn.style.opacity = video.muted ? "0.6" : "1";
  });
}



// ---------------- SOLD OUT + DATA-DRIVEN WHOLESALE PRICING ----------------
const PRICING_GROUPS = Object.freeze({
  NONE: "NONE",
  SALE_BUNDLES: "SALE_BUNDLES",
  BRANDED_SHIRTS: "BRANDED_SHIRTS",
  BOYSHORTS: "BOYSHORTS",
  BOXERS_STANDARD: "BOXERS_STANDARD",
  BOXERS_PREMIUM: "BOXERS_PREMIUM",
  TANK_STANDARD: "TANK_STANDARD",
  NIKE_TANK: "NIKE_TANK",
  JORDAN_TANK: "JORDAN_TANK",
  PATCH_TANK: "PATCH_TANK",
  EARRINGS: "EARRINGS",
  EARRINGS_NO_CASE: "EARRINGS_NO_CASE"
});

// ---------------- TEMPORARY NOVEMBER SALE ----------------
// Sale runs by Philippine calendar date, regardless of the customer's device timezone.
// November 10–13, 2026: category sale prices apply from 1 pc.
// On November 14 (Philippine time), regular pricing resumes automatically.
const NOVEMBER_SALE = Object.freeze({
  startDatePH: "2026-11-10",
  endDatePH: "2026-11-13",
  prices: Object.freeze({ BOXERS_STANDARD: 29, NIKE_TANK: 50, JORDAN_TANK: 50, BRANDED_SHIRTS: 170, EARRINGS_NO_CASE: 12 }),
  label: "11.11 EXCLUSIVE DEALS"
});

function getPhilippineDateKey(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    // Safe fallback for older browsers.
    const ph = new Date(date.getTime() + (8 * 60 * 60 * 1000));
    return ph.toISOString().slice(0, 10);
  }
}

function isNovemberSaleActive(date = new Date()) {
  const dateKey = getPhilippineDateKey(date);
  return dateKey >= NOVEMBER_SALE.startDatePH && dateKey <= NOVEMBER_SALE.endDatePH;
}

function showDecemberSalePopup() {
  // Show on every shop page load while the sale is active. No localStorage/sessionStorage on purpose.
  if (!DECEMBER_DEALS || document.getElementById("designerBoxerSalePopup")) return;

  if (!document.getElementById("designerBoxerSalePopupStyles")) {
    const style = document.createElement("style");
    style.id = "designerBoxerSalePopupStyles";
    style.textContent = `
      .designerSalePopup{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
      .designerSalePopup__card{position:relative;box-sizing:border-box;max-height:calc(100dvh - 40px);overflow:auto;width:min(430px,100%);background:#0b0b0b;border:1px solid rgba(255,255,255,.22);box-shadow:0 24px 80px rgba(0,0,0,.55);padding:34px 28px 28px;text-align:center;color:#fff}
      .designerSalePopup__closeX{position:absolute;top:13px;right:14px;width:34px;height:34px;border:0;background:transparent;color:rgba(255,255,255,.65);font-size:24px;line-height:1;cursor:pointer}
      .designerSalePopup__eyebrow{font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.6);margin-bottom:12px}
      .designerSalePopup__title{font-size:clamp(22px,5vw,30px);font-weight:900;letter-spacing:.06em;text-transform:uppercase;margin:0 0 24px}
      .designerSalePopup__deal{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:14px;text-align:left;padding:13px 0;border-top:1px solid #333}
      .designerSalePopup__deal strong{white-space:nowrap}
      .designerSalePopup__deal small{display:block;color:#ccc;margin-top:4px}
      .designerSalePopup__deal:last-of-type{margin-bottom:12px}
      .designerSalePopup__price{font-size:clamp(42px,11vw,64px);font-weight:950;letter-spacing:-.04em;line-height:.95;margin-bottom:18px}
      .designerSalePopup__until{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.78);margin-bottom:7px}
      .designerSalePopup__sub{font-size:13px;line-height:1.55;color:rgba(255,255,255,.58);margin:0 auto 24px;max-width:310px}
      .designerSalePopup__actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .designerSalePopup__btn{min-height:46px;border:1px solid rgba(255,255,255,.24);font:inherit;font-size:12px;font-weight:850;letter-spacing:.11em;text-transform:uppercase;cursor:pointer}
      .designerSalePopup__btn--primary{background:#fff;color:#050505}
      .designerSalePopup__btn--ghost{background:transparent;color:#fff}
      @media (max-width:480px){.designerSalePopup{padding:16px}.designerSalePopup__card{padding:32px 20px 22px}.designerSalePopup__actions{grid-template-columns:1fr}.designerSalePopup__price{font-size:50px}}
    `;
    document.head.appendChild(style);
  }

  const popup = document.createElement("div");
  popup.id = "designerBoxerSalePopup";
  popup.className = "designerSalePopup";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-modal", "true");
  popup.setAttribute("aria-labelledby", "designerSaleTitle");
  popup.innerHTML = `
    <div class="designerSalePopup__card">
      <button class="designerSalePopup__closeX" type="button" data-sale-close aria-label="Close sale notice">×</button>
      <div class="designerSalePopup__eyebrow">Wholesale Madness</div>
      <h2 class="designerSalePopup__title" id="designerSaleTitle">12.12 Sale</h2>
      <div style="margin-bottom:22px">
        <div class="designerSalePopup__deal"><span>All Boxers</span><strong>₱32 each</strong></div>
        <div class="designerSalePopup__deal"><span>Boxers · 200+ pcs<small>Mix and match designs</small></span><strong>₱29 each</strong></div>
        <div class="designerSalePopup__deal"><span>Boyshorts<small>Minimum 10 pcs</small></span><strong>₱32 each</strong></div>
        <div class="designerSalePopup__deal"><span>Branded Shirts</span><strong>₱170 each</strong></div>
        <div class="designerSalePopup__deal"><span>Business Bundles</span><strong>₱1,700 each</strong></div>
      </div>
      <div class="designerSalePopup__actions">
        <button class="designerSalePopup__btn designerSalePopup__btn--primary" type="button" data-sale-shop>Shop Now</button>
        <button class="designerSalePopup__btn designerSalePopup__btn--ghost" type="button" data-sale-close>Close</button>
      </div>
    </div>
  `;

  const previousOverflow = document.body.style.overflow;
  document.body.appendChild(popup);
  document.body.style.overflow = "hidden";

  const closePopup = () => {
    popup.remove();
    document.body.style.overflow = previousOverflow;
  };

  popup.addEventListener("keydown", (e) => { if (e.key === "Escape") closePopup(); });
  popup.querySelectorAll("[data-sale-close]").forEach((btn) => btn.addEventListener("click", closePopup));
  popup.addEventListener("click", (e) => {
    if (e.target === popup) closePopup();
  });

  popup.querySelector("[data-sale-shop]")?.addEventListener("click", () => {
    closePopup();
    const boxerPill = Array.from(document.querySelectorAll(".pill")).find((pill) =>
      String(pill.dataset.filter || pill.textContent || "").toUpperCase().includes("BOXER")
    );
    boxerPill?.click();
    setTimeout(() => document.getElementById("productsGrid")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  });

  popup.querySelector("[data-sale-shop]")?.focus();
}

const REGULAR_RULES = Object.freeze({
  BOYSHORTS: {
    label: "Boyshorts",
    minimum: 1,
    orderMinimum: 10,
    unit: "pcs",
    tiers: [
      { min: 10, max: 19, price: 38, label: "10–19 total pcs" },
      { min: 20, max: 49, price: 35, label: "20–49 total pcs" },
      { min: 50, max: 99, price: 33, label: "50–99 total pcs" },
      { min: 100, max: Infinity, price: 31, label: "100+ total pcs" }
    ]
  },
  BRANDED_SHIRTS: {
    label: "Branded Shirts",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 4, price: 199, label: "1–4 total pcs" },
      { min: 5, max: 19, price: 175, label: "5–19 total pcs" },
      { min: 20, max: 149, price: 170, label: "20–149 total pcs" },
      { min: 150, max: Infinity, price: 160, label: "150+ total pcs" }
    ]
  },
  BOXERS_STANDARD: {
    label: "Designer Boxers",
    // Mixed regular boxer designs/colors count toward the bulk pricing tiers.
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 35, label: "1–99 total pcs" },
      { min: 100, max: 199, price: 30, label: "100–199 total pcs" },
      { min: 200, max: Infinity, price: 29, label: "200+ total pcs" }
    ]
  },
  BOXERS_PREMIUM: {
    label: "Premium Boxers",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 45, label: "1–99 total pcs" },
      { min: 100, max: 499, price: 40, label: "100–499 total pcs" },
      { min: 500, max: Infinity, price: 38, label: "500+ total pcs" }
    ]
  },
  TANK_STANDARD: {
    label: "Plain Tank Tops",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 45, label: "1–99 total pcs" },
      { min: 100, max: Infinity, price: 40, label: "100+ total pcs" }
    ]
  },
  NIKE_TANK: {
    label: "Nike Tank Tops",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 55, label: "1–99 total pcs" },
      { min: 100, max: Infinity, price: 50, label: "100+ total pcs" }
    ]
  },
  JORDAN_TANK: {
    label: "Jordan Tank Tops",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 55, label: "1–99 total pcs" },
      { min: 100, max: Infinity, price: 50, label: "100+ total pcs" }
    ]
  },
  PATCH_TANK: {
    label: "OG Tank Top w/ Patch",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 60, label: "1–99 total pcs" },
      { min: 100, max: Infinity, price: 52, label: "100+ total pcs" }
    ]
  },
  EARRINGS: {
    label: "Earrings with crystal case",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: 99, price: 18, label: "1–99 total pcs · With case" },
      { min: 100, max: 499, price: 16, label: "100–499 total pcs · With case" },
      { min: 500, max: Infinity, price: 15, label: "500+ total pcs · With case" }
    ]
  },
  EARRINGS_NO_CASE: {
    label: "Earrings without case",
    minimum: 1,
    unit: "pcs",
    tiers: [
      { min: 1, max: Infinity, price: 13, label: "1+ total pcs · No case" }
    ]
  }
});

// Canonical Boyshorts design codes: existing boxer prefixes plus the BS suffix.
const BOYSHORT_VARIANTS = Object.freeze([{"name":"CK – Gray","filename":"ck-gray.webp","code":"CK-OG-G-BS","legacy":"BS01"},{"name":"CK – Pink","filename":"ck-pink.webp","code":"CK-OG-P-BS","legacy":"BS02"},{"name":"CK – Royal Blue","filename":"ck-royal-blue.webp","code":"CK-OG-RB-BS","legacy":"BS03"},{"name":"Jordan – Gray","filename":"jordan-gray-white-waistband.webp","code":"JW-G-BS","legacy":"BS04"},{"name":"Jordan – Star Print Red","filename":"jordan-star-print-red-waistband.webp","code":"JR-B-STAR-BS","legacy":"BS05"},{"name":"Jordan – Star Print White","filename":"jordan-star-print-white-waistband.webp","code":"JW-B-STAR-BS","legacy":"BS06"},{"name":"Lacoste – Light Blue","filename":"lacoste-light-blue-green-waistband.webp","code":"L-LB-BS","legacy":"BS07"},{"name":"Pro Club – Navy","filename":"pro-club-navy.webp","code":"PC-NB-BS","legacy":"BS08"},{"name":"Pro Club – Pink","filename":"pro-club-pink.webp","code":"PC-P-BS","legacy":"BS09"},{"name":"Supreme – Black","filename":"supreme-black-red-waistband.webp","code":"SRG-B-BS","legacy":"BS10"},{"name":"Supreme – Light Blue","filename":"supreme-light-blue-red-waistband.webp","code":"SRG-LB-BS","legacy":"BS11"}]);
function normalizeCategoryName(category = "") {
  const raw = String(category || "").trim();
  if (!raw) return "UNCATEGORIZED";
  const c = raw.toUpperCase().replace(/\s+/g, " ");

  // SHOP CATEGORY RULE:
  // All tank-top variants live under ONE customer-facing category: TANK TOPS.
  // Pricing is still controlled independently by pricing_group, so Nike,
  // Jordan, Patch, and Plain tank tops can keep different wholesale tiers.
  if (c.includes("EARRING") && c.includes("BUNDLE")) return "EARRINGS BUNDLES";
  if (c.includes("TANK")) return "TANK TOPS";

  if (c === "BOYSHORTS") return "BOYSHORTS";
  if (c.includes("BOXER")) return "BOXERS";
  if (c.includes("EARRING") || c.includes("EAR RING") || c.includes("ICE OUT") || c.includes("ICED OUT")) return "EARRINGS";
  if (c.includes("CRYSTAL") && c.includes("CASE")) return "CRYSTAL CASE";
  if (c.includes("SKULL") && c.includes("CAP")) return "SKULL CAPS";
  if (c.includes("CLOSE") && c.includes("CAP")) return "CLOSE CAPS";
  if (c.includes("FITTED") && c.includes("TEE")) return "FITTED TEES";
  if (c.includes("JACKET")) return "JACKETS";
  if (c.includes("POD")) return "PODS";
  if (c.includes("PRO CLUB")) return "PRO CLUB";
  if (c.includes("RING")) return "RINGS";
  return c;
}

function normalizePricingGroup(value = "") {
  const group = String(value || "").trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(PRICING_GROUPS, group) ? group : PRICING_GROUPS.NONE;
}

function productSignature(prod = {}) {
  return [prod?.name, prod?.code, prod?.sku, prod?.category]
    .map((value) => String(value || "").trim().toUpperCase())
    .join(" ");
}

function getEarringCase(prod = {}) {
  const isEarring = normalizeCategoryName(prod.category) === "EARRINGS"
    || ["EARRINGS", "EARRINGS_NO_CASE"].includes(prod.pricing_group);
  if (!isEarring) return "";
  return prod.selected_case === "no_case" ? "no_case" : "with_case";
}

function earringCaseLabel(prod) {
  const option = getEarringCase(prod);
  return option ? (option === "no_case" ? "No case" : "With crystal case") : "";
}

// Manual promotion: turn off when the owner ends the sale.
const DECEMBER_DEALS = false;
const PRICING_RULES = DECEMBER_DEALS ? Object.freeze({
  ...REGULAR_RULES,
  BOXERS_STANDARD: { label: "Boxers", minimum: 1, sale: true, tiers: [
    {min: 1, max: 199, price: 32, label: "1–199 mixed boxers"},
    {min: 200, max: Infinity, price: 29, label: "200+ mixed boxers"}
  ] },
  BOYSHORTS: { ...REGULAR_RULES.BOYSHORTS, sale: true, tiers: [
    {min: 10, max: Infinity, price: 32, label: "10+ mixed boyshorts"}
  ] },
  BRANDED_SHIRTS: { label: "Branded Shirts", sale: true, minimum: 1, tiers: [
    {min: 1, max: Infinity, price: 170, label: "1+ shirts"}
  ] },
  SALE_BUNDLES: { label: "Business Bundles", sale: true, minimum: 1, tiers: [
    {min: 1, max: Infinity, price: 1700, label: "1+ bundles"}
  ] }
}) : REGULAR_RULES;

function inferPricingGroup(prod = {}) {
  if (DECEMBER_DEALS) {
    const cat = normalizeCategoryName(prod.category);
    if (cat === "BOXERS") return PRICING_GROUPS.BOXERS_STANDARD;
    if (cat === "BUSINESS BUNDLES") return PRICING_GROUPS.SALE_BUNDLES;
  }
  // Keep this category independent of boxers and compatible with existing API pricing enums.
  if (normalizeCategoryName(prod?.category) === "BOYSHORTS") return PRICING_GROUPS.BOYSHORTS;
  const caseOption = getEarringCase(prod);
  if (caseOption) return caseOption === "no_case" ? PRICING_GROUPS.EARRINGS_NO_CASE : PRICING_GROUPS.EARRINGS;
  // Apply shirt tiers to existing and new branded shirts, including stored NONE rows.
  // Bundles never contribute to the shirt count.
  if (normalizeCategoryName(prod?.category) === "BRANDED SHIRTS") return PRICING_GROUPS.BRANDED_SHIRTS;
  // When pricing_group exists in the database, respect it exactly — including NONE.
  // Fallback inference is only for older rows/files where the field is absent.
  if (Object.prototype.hasOwnProperty.call(prod || {}, "pricing_group")) {
    return normalizePricingGroup(prod?.pricing_group);
  }

  const category = normalizeCategoryName(prod?.category);
  const signature = productSignature(prod);
  const rawCategory = String(prod?.category || "").trim().toUpperCase();
  const isTankProduct = rawCategory.includes("TANK") || /\bTANK\b/.test(signature);

  if (category === "EARRINGS") return PRICING_GROUPS.EARRINGS;

  if (category === "BOXERS") {
    if (/\b(JORDAN|TRAPSTAR|CORTEIZ|HELLSTAR|STUNNA|SUCK)\b/.test(signature)) {
      return PRICING_GROUPS.BOXERS_PREMIUM;
    }
    return PRICING_GROUPS.BOXERS_STANDARD;
  }

  if (isTankProduct) {
    if (/\bNIKE\b/.test(signature)) return PRICING_GROUPS.NIKE_TANK;
    if (/\bJORDAN\b/.test(signature)) return PRICING_GROUPS.JORDAN_TANK;
    if (/PATCH|W\/\s*PATCH|WITH PATCH/.test(signature)) return PRICING_GROUPS.PATCH_TANK;
    return PRICING_GROUPS.TANK_STANDARD;
  }

  return PRICING_GROUPS.NONE;
}

function getProductCategory(prod = {}) {
  const group = inferPricingGroup(prod);

  // Customer-facing category is unified, pricing groups remain separate.
  if ([
    PRICING_GROUPS.TANK_STANDARD,
    PRICING_GROUPS.NIKE_TANK,
    PRICING_GROUPS.JORDAN_TANK,
    PRICING_GROUPS.PATCH_TANK
  ].includes(group)) return "TANK TOPS";

  return normalizeCategoryName(prod?.category);
}

function getPricingRule(prodOrGroup = {}) {
  const group = typeof prodOrGroup === "string"
    ? normalizePricingGroup(prodOrGroup)
    : inferPricingGroup(prodOrGroup);
  return PRICING_RULES[group] || null;
}

function getTotalPricingGroupQty(group, extraQty = 0, excludeCartKey = "") {
  const normalizedGroup = normalizePricingGroup(group);
  const current = cart.items
    .filter((item) => {
      const itemGroup = inferPricingGroup(item);
      const itemKey = String(item?.cart_key || getCartItemKey(item?.id, item?.selected_size || "", item.selected_color || "", getEarringCase(item)));
      return itemGroup === normalizedGroup && (!excludeCartKey || itemKey !== excludeCartKey);
    })
    .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  return current + (Number(extraQty) || 0);
}

function getTierForQty(rule, qty) {
  if (!rule?.tiers?.length) return null;
  const q = clampInt(qty, rule.minimum || 1);

  // If the cart is still below a wholesale order minimum, preview the
  // first/starting tier price instead of incorrectly falling through to
  // the highest-volume tier. Checkout validation separately enforces the
  // required group minimum (e.g. 10 total standard boxers).
  const firstTier = rule.tiers[0];
  if (q < firstTier.min) return firstTier;

  return rule.tiers.find((tier) => q >= tier.min && q <= tier.max)
    || rule.tiers[rule.tiers.length - 1];
}

function getNovemberSalePrice(group, qty, date = new Date()) {
  if (!isNovemberSaleActive(date)) return null;
  if (group === PRICING_GROUPS.TANK_STANDARD) return Number(qty) >= 100 ? 40 : 43;
  return Object.prototype.hasOwnProperty.call(NOVEMBER_SALE.prices, group) ? NOVEMBER_SALE.prices[group] : null;
}

function getPricingGroupUnitPrice(group, qty) {
  const normalizedGroup = normalizePricingGroup(group);

  const salePrice = getNovemberSalePrice(normalizedGroup, qty);
  if (salePrice !== null) return salePrice;

  const rule = getPricingRule(normalizedGroup);
  const tier = getTierForQty(rule, qty);
  return tier ? Number(tier.price) || 0 : 0;
}

function getPricingGroupOrderMinimum(prodOrGroup = {}) {
  const rule = getPricingRule(prodOrGroup);
  return Math.max(0, Number(rule?.orderMinimum) || 0);
}

function getCartPricingGroupQty(group) {
  const normalizedGroup = normalizePricingGroup(group);
  return cart.items
    .filter((item) => inferPricingGroup(item) === normalizedGroup)
    .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
}

function getWholesaleMinimumError() {
  for (const [group, rule] of Object.entries(PRICING_RULES)) {
    // Enforce a group minimum only when the pricing rule explicitly defines one.
    if (group === PRICING_GROUPS.BOXERS_STANDARD && isNovemberSaleActive()) continue;

    const required = Math.max(0, Number(rule?.orderMinimum) || 0);
    if (!required) continue;

    const current = getCartPricingGroupQty(group);
    if (current > 0 && current < required) {
      return `${rule.label} requires at least ${required} total pcs. Your cart currently has ${current} pcs.`;
    }
  }
  return "";
}

function syncCartWholesalePricing() {
  if (!cart || !Array.isArray(cart.items)) return;

  const totals = new Map();
  cart.items.forEach((item) => {
    item.category = getProductCategory(item);
    item.pricing_group = inferPricingGroup(item);
    if (item.pricing_group === PRICING_GROUPS.NONE) return;
    totals.set(item.pricing_group, (totals.get(item.pricing_group) || 0) + (Number(item.qty) || 0));
  });

  cart.items.forEach((item) => {
    const group = inferPricingGroup(item);
    const rule = getPricingRule(group);
    if (!rule) return;
    item.pricing_group = group;
    item.price = getPricingGroupUnitPrice(group, totals.get(group) || rule.minimum || 1);
  });
}

function getMinQtyForProduct(prod) {
  const rule = getPricingRule(prod);
  return rule?.minimum || 1;
}

function getUnitPriceForProduct(prod, qty) {
  const group = inferPricingGroup(prod);
  const rule = getPricingRule(group);
  if (!rule) return Number(prod?.price) || 0;

  const cleanSize = String(prod?.selected_size || "").trim();
  const key = String(prod?.cart_key || getCartItemKey(prod?.id, cleanSize, prod?.selected_color || "", getEarringCase(prod)));
  const existing = cart.items.find((item) => String(item.cart_key || getCartItemKey(item.id, item.selected_size || "", item.selected_color || "", getEarringCase(item))) === key);
  const projectedQty = getTotalPricingGroupQty(group, Number(qty) || 0, rule.sale ? "" : (existing ? key : ""));
  return getPricingGroupUnitPrice(group, projectedQty);
}

function getCartUnitPrice(item) {
  const group = inferPricingGroup(item);
  const rule = getPricingRule(group);
  if (!rule) return Number(item?.price) || 0;
  return getPricingGroupUnitPrice(group, getTotalPricingGroupQty(group));
}

// ---------------- SHOP (shop.html) ----------------
const cart = {
  items: [],
};

function loadCart() {
  try {
    const raw = JSON.parse(localStorage.getItem("cart_v1") || "[]") || [];
    cart.items = raw.filter(it => normalizeCategoryName(it.category) !== "CRYSTAL CASE").map((it) => {
      const selectedSize = String(it?.selected_size || "").trim();
      return {
        ...it,
        category: getProductCategory(it),
        pricing_group: inferPricingGroup(it),
        selected_case: getEarringCase(it),
        selected_size: selectedSize,
        selected_color: String(it?.selected_color || "").trim(),
        cart_key: getCartItemKey(it?.id, selectedSize, it?.selected_color || "", getEarringCase(it))
      };
    });
    syncCartWholesalePricing();
    localStorage.setItem("cart_v1", JSON.stringify(cart.items));
  } catch {
    cart.items = [];
  }
}

function saveCart() {
  syncCartWholesalePricing();
  localStorage.setItem("cart_v1", JSON.stringify(cart.items));
}

function cartTotalQty() {
  return cart.items.reduce((a, it) => a + (Number(it.qty) || 0), 0);
}

function cartSubtotal() {
  syncCartWholesalePricing();
  return cart.items.reduce((a, it) => a + getCartUnitPrice(it) * (Number(it.qty) || 0), 0);
}

function getCartItemKey(id, selectedSize = "", selectedColor = "", selectedCase = "") {
  const sizeKey = String(selectedSize || "").trim().toUpperCase();
  return JSON.stringify([String(id), sizeKey, String(selectedColor || "").trim().toUpperCase(), selectedCase]);
}

function findCartItem(id, selectedSize = "", selectedColor = "", selectedCase = "") {
  const key = getCartItemKey(id, selectedSize, selectedColor, selectedCase);
  return cart.items.find(x => String(x.cart_key || getCartItemKey(x.id, x.selected_size || "", x.selected_color || "", getEarringCase(x))) === key);
}

function addToCart(prod, qty, selectedSize = "", selectedColor = "") {
  if (prod?.sold_out === true) {
    alert("This item is currently sold out.");
    return;
  }

  const minQty = getMinQtyForProduct(prod);
  const q = clampInt(qty, minQty);
  const cleanSize = String(selectedSize || "").trim();
  const existing = findCartItem(prod.id, cleanSize, selectedColor, getEarringCase(prod));
  const normalizedCategory = getProductCategory(prod);
  const pricingGroup = inferPricingGroup(prod);

  if (existing) {
    existing.category = normalizedCategory;
    existing.pricing_group = pricingGroup;
    existing.qty = clampInt((existing.qty || 0) + q, minQty);
  } else {
    cart.items.push({
      id: prod.id,
      cart_key: getCartItemKey(prod.id, cleanSize, selectedColor, getEarringCase(prod)),
      name: prod.name,
      price: Number(prod.price) || 0,
      code: prod.code || "",
      sku: prod.sku || "",
      category: normalizedCategory,
      pricing_group: pricingGroup,
      image: toCDN((prod.images && prod.images[0]) || prod.image_url || ""),
      qty: q,
      selected_case: getEarringCase(prod),
      selected_size: cleanSize,
      selected_color: String(selectedColor || "").trim(),
      sold_out: prod.sold_out === true
    });
  }

  syncCartWholesalePricing();
  saveCart();
}

function initShop() {
  loadCart();
  wireCartUI();
  showDecemberSalePopup();

  const sb = getBackend(); // Use the safe getter
  const grid = $("#productsGrid");
  const empty = $("#emptyState");

  // --- HELP MODAL (supports your shop.html help modal) ---
  const helpBtn = $("#helpBtn");
  const helpModal = $("#helpModal");
  const helpCloseEls = helpModal ? $$("[data-help-close='1']", helpModal) : [];

  function openHelp() {
    if (!helpModal) return;
    helpModal.classList.add("is-open");
    helpModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeHelp() {
    if (!helpModal) return;
    helpModal.classList.remove("is-open");
    helpModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  if (helpBtn) helpBtn.addEventListener("click", openHelp);
  helpCloseEls.forEach(el => el.addEventListener("click", closeHelp));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && helpModal && helpModal.classList.contains("is-open")) {
      closeHelp();
    }
  });


  let pills = Array.from($$(".pill"));
  let activeFilter = "Earrings"; // Default category

  // --- PRODUCTS DROPDOWN (supports your shop.html dropdown) ---
  const productsToggle = $("#productsToggle");
  const productsDropdown = document.querySelector(".productsDropdown");

  function openProductsDropdown() {
    if (!productsDropdown || !productsToggle) return;
    productsDropdown.classList.add("is-open");
    productsToggle.setAttribute("aria-expanded", "true");
  }

  function closeProductsDropdown() {
    if (!productsDropdown || !productsToggle) return;
    productsDropdown.classList.remove("is-open");
    productsToggle.setAttribute("aria-expanded", "false");
  }

  function toggleProductsDropdown() {
    if (!productsDropdown) return;
    if (productsDropdown.classList.contains("is-open")) closeProductsDropdown();
    else openProductsDropdown();
  }

  if (productsToggle && productsDropdown) {
    productsToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleProductsDropdown();
    });

    // Close when clicking outside the dropdown
    document.addEventListener("click", (e) => {
      if (!productsDropdown.classList.contains("is-open")) return;
      const clickedInside = productsDropdown.contains(e.target) || productsToggle.contains(e.target);
      if (!clickedInside) closeProductsDropdown();
    });

    // Close on ESC (doesn't interfere with your other modals)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeProductsDropdown();
    });
  }


  // Filter Logic — event delegation also supports dynamically-added tank categories.
  function selectProductFilter(p) {
    if (!p) return;
    pills = Array.from($$(".pill"));
    pills.forEach(x => x.classList.remove("is-active"));
    p.classList.add("is-active");
    activeFilter = p.dataset.filter || "ALL";
    if (catalogReady) renderProducts(currentProducts, activeFilter);

    closeProductsDropdown();
    if (productsToggle) {
      const label = (p.textContent || "").trim() || "PRODUCTS";
      productsToggle.innerHTML = `${escapeHtml(label)} <span class="chev">▾</span>`;
      productsToggle.setAttribute("aria-expanded", "false");
    }
  }

  productsDropdown?.addEventListener("click", (event) => {
    const p = event.target.closest(".pill");
    if (!p || !productsDropdown.contains(p)) return;
    selectProductFilter(p);
  });

  // Tank-top category buttons are controlled by shop.html only.
  // app.js no longer creates separate Nike/Jordan/Patch category buttons.

  let currentProducts = [];
  let catalogReady = false;

  async function fetchProducts() {
    if (!sb) {
      console.warn("Website API not initialized.");
      empty.textContent = "Website API not loaded. Please refresh.";
      empty.hidden = false;
      return;
    }

    empty.hidden = false;
    empty.setAttribute("role", "status");
    empty.textContent = "Loading products…";
    const { data, error } = await sb.listProducts();

    if (error || !Array.isArray(data)) {
      console.error(error || "Invalid catalog response");
      empty.textContent = "Products are temporarily unavailable. Your cart is saved. ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Try again";
      retry.style.cssText = "padding:12px 20px;background:white;color:black;cursor:pointer;border:none;font-weight:bold";
      retry.addEventListener("click", fetchProducts, {once:true});
      empty.append(retry);
      return;
    }
    catalogReady = true;
    empty.textContent = "No products yet.";

    currentProducts = (data || [])
      .filter(p => (p.status || "active") === "active" && normalizeCategoryName(p.category) !== "CRYSTAL CASE");


    // Repair category/pricing metadata saved by older broken versions without
    // deleting the customer's cart or changing quantities.
    const productsById = new Map(currentProducts.map((prod) => [String(prod.id), prod]));
    let cartWasRepaired = false;
    cart.items.forEach((item) => {
      const source = productsById.get(String(item.id));
      if (!source) return;

      const repairedGroup = inferPricingGroup({ ...source, selected_case: item.selected_case });
      const repairedCategory = getProductCategory(source);
      if (repairedGroup === "NONE" && item.price !== Number(source.price)) {
        item.price = Number(source.price);
        cartWasRepaired = true;
      }
      if (item.pricing_group !== repairedGroup || item.category !== repairedCategory) {
        item.pricing_group = repairedGroup;
        item.category = repairedCategory;
        cartWasRepaired = true;
      }
      if (source.name && item.name !== source.name) {
        item.name = source.name;
        cartWasRepaired = true;
      }
      if (repairedCategory === "BOYSHORTS" && (item.code !== (source.code || "") || item.sku !== (source.sku || ""))) {
        item.code = source.code || "";
        item.sku = source.sku || "";
        cartWasRepaired = true;
      }
      const sourceImage = toCDN((source.images && source.images[0]) || source.image_url || "");
      if (sourceImage && item.image !== sourceImage) {
        item.image = sourceImage;
        cartWasRepaired = true;
      }
    });
    if (cartWasRepaired) saveCart();

    renderProducts(currentProducts, activeFilter);
  }

  function renderProducts(list, filter) {
    const normalizedFilter = normalizeCategoryName(filter || "ALL");
    const filtered = (normalizedFilter === "ALL")
      ? list
      : list.filter((p) => getProductCategory(p) === normalizedFilter);

    grid.innerHTML = "";
    empty.hidden = filtered.length !== 0;

    filtered.forEach(prod => {
      const img = toCDN((prod.images && prod.images[0]) || prod.image_url || "");
      const isSoldOut = prod.sold_out === true;
      const card = document.createElement("div");
      card.className = "card" + (isSoldOut ? " is-soldout" : "");
      card.innerHTML = `
        <div class="imgWrap">
          <img class="card__img" loading="lazy" decoding="async" src="${escapeHtmlAttr(img)}" alt="${escapeHtmlAttr(prod.name || "")}" onerror="this.style.opacity=.2" />
          ${isSoldOut ? `
            <div class="soldBadge">SOLD OUT</div>
            <div class="soldOverlay"><div class="soldCenter">UNAVAILABLE</div></div>
          ` : ""}
        </div>
        <div class="card__body">
          <div class="card__name">${escapeHtml(prod.name || "")}</div>
          <div class="card__price">${isSoldOut ? "Sold Out" : getEarringCase(prod) ? `From ${money(getPricingGroupUnitPrice(PRICING_GROUPS.EARRINGS_NO_CASE, 10))} each` : money(getUnitPriceForProduct(prod, getMinQtyForProduct(prod)))}</div>
          ${!isSoldOut && getEarringCase(prod) ? '<div class="muted">No case · Available from 1 pc</div>' : ""}
        </div>
      `;
      if (!isSoldOut) {
        card.addEventListener("click", () => openProductModal(prod));
      }
      grid.appendChild(card);
    });
  }

  // Product modal
  const modal = $("#productModal");
  const modalCloseEls = $$("[data-close='1']", modal);
  const pMain = $("#pMainImg");
  const pThumbs = $("#pThumbs");
  const pName = $("#pName");
  const pPrice = $("#pPrice");
  const pCategory = $("#pCategory");
  const pSku = $("#pSku");
  const pCode = $("#pCode");
  const pSizeWrap = $("#pSizeWrap");
  const pSizeOptions = $("#pSizeOptions");
  const pSizeError = $("#pSizeError");
  const pMinus = $("#pMinus");
  const pPlus = $("#pPlus");
  const pQty = $("#pQty");
  const pAddBtn = $("#pAddBtn");
  let pWholesaleBox = null;

  let currentProd = null;
  let selectedSize = "";
  let selectedColor = "";
  const pColorWrap = $("#pColorWrap");
  const pColorOptions = $("#pColorOptions");
  const pColorError = $("#pColorError");


  function ensureWholesaleBox() {
    if (pWholesaleBox) return pWholesaleBox;
    const meta = document.querySelector('.pview__meta');
    if (!meta) return null;
    pWholesaleBox = document.createElement('div');
    pWholesaleBox.className = 'wholesalePricing';
    meta.insertAdjacentElement('afterend', pWholesaleBox);
    return pWholesaleBox;
  }

  function updateWholesalePricingUI() {
    const box = ensureWholesaleBox();
    if (!box || !currentProd) return;

    const group = inferPricingGroup(currentProd);
    const rule = getPricingRule(group);
    if (!rule) {
      box.hidden = true;
      box.innerHTML = '';
      if (pPrice) pPrice.textContent = money(currentProd.base_price ?? currentProd.price);
      return;
    }

    const minQty = rule.minimum || 1;
    const q = clampInt(pQty?.value || minQty, minQty);
    const cleanSize = String(selectedSize || '').trim();
    const key = getCartItemKey(currentProd.id, cleanSize, selectedColor, getEarringCase(currentProd));
    const existing = cart.items.find((item) => String(item.cart_key || getCartItemKey(item.id, item.selected_size || '', item.selected_color || "", getEarringCase(item))) === key);
    const projectedTotal = getTotalPricingGroupQty(group, q, rule.sale ? '' : (existing ? key : ''));
    const saleActive = getNovemberSalePrice(group, projectedTotal) !== null;
    const price = getPricingGroupUnitPrice(group, projectedTotal);
    currentProd.price = price;
    if (pPrice) pPrice.textContent = `${money(price)} / pc`;

    const rows = saleActive
      ? `<div class="wholesalePricing__row is-active"><span>${group === PRICING_GROUPS.TANK_STANDARD ? "Plain tanks · 1–99 pcs ₱43 / 100+ pcs ₱40" : "November 10–13 · From 1 pc"}</span><strong>${money(price)} each</strong></div>`
      : rule.tiers.map((tier, index) => {
          const belowFirstTier = index === 0 && projectedTotal < rule.tiers[0].min;
          const active = belowFirstTier || (projectedTotal >= tier.min && projectedTotal <= tier.max);
          return `<div class="wholesalePricing__row ${active ? 'is-active' : ''}"><span>${escapeHtml(tier.label)}</span><strong>${money(tier.price)} each</strong></div>`;
        }).join('');

    box.hidden = false;
    if (group === PRICING_GROUPS.SALE_BUNDLES) {
      if (pPrice) pPrice.textContent = money(price) + " / bundle";
      box.innerHTML = '<div class="wholesalePricing__title">Sale Pricing</div><div class="wholesalePricing__note">Quantity 1 means one complete bundle.</div>';
      return;
    }
    box.innerHTML = saleActive
      ? `
        <div class="wholesalePricing__title">${escapeHtml(NOVEMBER_SALE.label)}</div>
        ${rows}
        <div class="wholesalePricing__note">Sale runs November 10–13 (Philippine time). Current group total: ${projectedTotal} pcs. Regular pricing resumes automatically on November 14.</div>
      `
      : `
        <div class="wholesalePricing__title">${rule.sale ? "Sale Pricing" : "Wholesale Pricing"}</div>
        ${rows}
        <div class="wholesalePricing__note">Tier is based on all ${escapeHtml(rule.label.toLowerCase())} in cart. Current total after adding: ${projectedTotal} pcs${rule.orderMinimum ? ` · Minimum order: ${rule.orderMinimum} total pcs` : ''}</div>
      `;
  }

  function renderCaseOptions(prod) {
    const wrap = document.getElementById("pCaseWrap");
    const options = document.getElementById("pCaseOptions");
    if (!wrap || !options) return;
    wrap.hidden = !getEarringCase(prod);
    options.innerHTML = "";
    if (wrap.hidden) return;
    prod.selected_case = getEarringCase(prod);
    const caseNote = document.getElementById("pCaseNote");
    if (caseNote) caseNote.textContent = `Mix earring designs. Available from 1 pc per option. With case: ₱18 each for 1–99, ₱16 for 100–499, ₱15 for 500+. No case: ${money(getPricingGroupUnitPrice(PRICING_GROUPS.EARRINGS_NO_CASE, 1))} each from 1 pc.`;
    for (const [value, label] of [["with_case", "With crystal case"], ["no_case", "No case"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sizeChip";
      button.textContent = label;
      button.dataset.case = value;
      button.classList.toggle("is-active", prod.selected_case === value);
      button.setAttribute("aria-pressed", String(prod.selected_case === value));
      button.addEventListener("click", () => {
        prod.selected_case = value;
        options.querySelectorAll("button").forEach(chip => {
          const active = chip.dataset.case === value;
          chip.classList.toggle("is-active", active);
          chip.setAttribute("aria-pressed", String(active));
        });
        updateWholesalePricingUI();
        syncAddBtn();
      });
      options.appendChild(button);
    }
  }

  function renderSizeOptions(prod) {
    const sizes = Array.isArray(prod?.sizes) ? prod.sizes : [];
    selectedSize = "";

    if (pSizeError) {
      pSizeError.hidden = true;
      pSizeError.textContent = "Please select a size.";
    }

    if (!pSizeWrap || !pSizeOptions) return;

    if (!sizes.length) {
      pSizeWrap.hidden = true;
      pSizeOptions.innerHTML = "";
      return;
    }

    pSizeWrap.hidden = false;
    pSizeOptions.innerHTML = "";

    sizes.forEach((size) => {
      const btn = document.createElement("button");
      btn.className = "sizeChip";
      btn.type = "button";
      btn.textContent = size;
      btn.setAttribute("data-size", size);
      btn.addEventListener("click", () => {
        selectedSize = size;
        pSizeOptions.querySelectorAll(".sizeChip").forEach((chip) => {
          chip.classList.toggle("is-active", chip.getAttribute("data-size") === size);
        });
        if (pSizeError) pSizeError.hidden = true;
      });
      pSizeOptions.appendChild(btn);
    });
  }

  function renderColorOptions(prod) {
    const colors = Array.isArray(prod?.colors) ? prod.colors : [];
    selectedColor = "";

    if (pColorError) {
      pColorError.hidden = true;
      pColorError.textContent = "Please select a color.";
    }

    if (!pColorWrap || !pColorOptions) return;

    if (!colors.length) {
      pColorWrap.hidden = true;
      pColorOptions.innerHTML = "";
      return;
    }

    pColorWrap.hidden = false;
    pColorOptions.innerHTML = "";

    colors.forEach((color) => {
      const btn = document.createElement("button");
      btn.className = "sizeChip";
      btn.type = "button";
      btn.textContent = color;
      btn.setAttribute("data-color", color);
      btn.addEventListener("click", () => {
        selectedColor = color;
        pColorOptions.querySelectorAll(".sizeChip").forEach((chip) => {
          chip.classList.toggle("is-active", chip.getAttribute("data-color") === color);
        });
        if (pColorError) pColorError.hidden = true;
      });
      pColorOptions.appendChild(btn);
    });
  }

  function openProductModal(prod) {
    currentProd = normalizeProduct(prod);

    // images
    const imgs = currentProd.images.length ? currentProd.images : [currentProd.image_url].filter(Boolean);
    const main = imgs[0] || "";
    pMain.src = toCDN(main);
    pMain.alt = currentProd.name;

    pThumbs.innerHTML = "";
    imgs.forEach((u) => {
      const b = document.createElement("button");
      b.className = "thumb";
      b.type = "button";
      b.innerHTML = `<img loading="lazy" decoding="async" src="${escapeHtmlAttr(toCDN(u))}" alt="" />`;
      b.addEventListener("click", () => {
        pMain.src = toCDN(u);
      });
      pThumbs.appendChild(b);
    });

    pName.textContent = currentProd.name;
    const description = currentProd.description || "";
    const descriptionWrap = document.getElementById("pDescriptionWrap");
    if (descriptionWrap) {
      descriptionWrap.hidden = !description.trim();
      document.getElementById("pDescription").textContent = description;
      document.getElementById("pDescriptionTitle").textContent =
        getProductCategory(currentProd) === "BUSINESS BUNDLES" ? "What's included" : "Description";
    }
    const isWholesaleProduct = Boolean(getPricingRule(currentProd));
    const openingRule = getPricingRule(currentProd);
    const openingPrice = openingRule
      ? getPricingGroupUnitPrice(inferPricingGroup(currentProd), getTotalPricingGroupQty(inferPricingGroup(currentProd), getMinQtyForProduct(currentProd)))
      : Number(currentProd.base_price ?? currentProd.price) || 0;
    pPrice.textContent = openingRule ? `${money(openingPrice)} / pc` : money(openingPrice);
    pCategory.textContent = currentProd.category || "";
    pSku.textContent = currentProd.sku || "";
    pCode.textContent = currentProd.code || "";

    renderCaseOptions(currentProd);
    renderSizeOptions(currentProd);
    renderColorOptions(currentProd);
    pQty.value = "1";
    updateWholesalePricingUI();
    syncAddBtn();

    if (currentProd.sold_out === true) {
      pAddBtn.textContent = "SOLD OUT";
      pAddBtn.disabled = true;
      pAddBtn.classList.add("is-disabled");
    } else {
      pAddBtn.disabled = false;
      pAddBtn.classList.remove("is-disabled");
    }

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeProductModal() {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    currentProd = null;
    selectedSize = "";
  }

  modalCloseEls.forEach(el => el.addEventListener("click", closeProductModal));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("is-open")) closeProductModal();
  });

  function syncAddBtn() {
    if (!currentProd) return;
    if (currentProd.sold_out === true) {
      pAddBtn.textContent = "SOLD OUT";
      pAddBtn.disabled = true;
      pAddBtn.classList.add("is-disabled");
      return;
    }
    const minQty = getMinQtyForProduct(currentProd);
    const q = clampInt(pQty.value, minQty);
    pQty.value = String(q);
    currentProd.price = getUnitPriceForProduct(currentProd, q);

    const isWholesaleProduct = Boolean(getPricingRule(currentProd));

    if (pPrice) pPrice.textContent = isWholesaleProduct ? `${money(currentProd.price)} / pc` : money(currentProd.price);
    updateWholesalePricingUI();
    pAddBtn.textContent = `ADD ${q} TO CART`;
  }

  pQty.addEventListener("input", () => {
    if (!pQty.value) return syncAddBtn();
    const minQty = getMinQtyForProduct(currentProd);
    const q = clampInt(pQty.value, minQty);
    pQty.value = String(q);
    syncAddBtn();
  });

  pMinus.addEventListener("click", () => {
    const minQty = getMinQtyForProduct(currentProd);
    const q = clampInt(pQty.value, minQty);
    pQty.value = String(Math.max(minQty, q - 1));
    syncAddBtn();
  });

  pPlus.addEventListener("click", () => {
    const minQty = getMinQtyForProduct(currentProd);
    const q = clampInt(pQty.value, minQty);
    pQty.value = String(q + 1);
    syncAddBtn();
  });

  pAddBtn.addEventListener("click", () => {
    if (!currentProd) return;

    if (currentProd.sold_out === true) {
      alert("This item is currently sold out.");
      return;
    }

    if (Array.isArray(currentProd.sizes) && currentProd.sizes.length && !selectedSize) {
      if (pSizeError) {
        pSizeError.hidden = false;
        pSizeError.textContent = "Please select a size.";
      }
      return;
    }

    const q = clampInt(pQty.value, getMinQtyForProduct(currentProd));
    currentProd.price = getUnitPriceForProduct(currentProd, q);
    if (currentProd.colors.length && !selectedColor) {
      if (pColorError) pColorError.hidden = false;
      return;
    }
    addToCart(currentProd, q, selectedSize, selectedColor);
    updateCartUI();
    closeProductModal();
    window.openCart(); // Open drawer
  });

  fetchProducts();
  updateCartUI();
}

function normalizeProduct(p) {
  return {
    id: p.id,
    name: p.name || "",
    description: typeof p.description === "string" ? p.description : "",
    price: Number(p.price) || 0,
    base_price: Number(p.price) || 0,
    pricing_group: inferPricingGroup(p),
    selected_case: getEarringCase(p),
    code: p.code || "",
    sku: p.sku || "",
    category: getProductCategory(p),
    image_url: p.image_url || "",
    images: Array.isArray(p.images) ? p.images.filter(Boolean) : [],
    colors: Array.isArray(p.colors) ? p.colors.map(c => String(c).trim()).filter(Boolean) : [],
    sizes: Array.isArray(p.sizes) ? p.sizes.map((s) => String(s || "").trim()).filter(Boolean) : [],
    sold_out: p.sold_out === true
  };
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function escapeHtmlAttr(s) {
  return escapeHtml(s || "");
}


// ---------------- CART UI + CHECKOUT ----------------
function wireCartUI() {
  const cartBtn = $("#cartBtn");
  const overlay = $("#cartOverlay");
  const drawer = $("#cartDrawer");
  const closeBtn = $("#closeCartBtn");

  cartBtn?.addEventListener("click", openCart);
  overlay?.addEventListener("click", closeCart);
  closeBtn?.addEventListener("click", closeCart);

  function openCart() {
    if(!overlay || !drawer) return;
    overlay.hidden = false;
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    updateCartUI();
  }
  function closeCart() {
    if(!overlay || !drawer) return;
    overlay.hidden = true;
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
  }

  window.openCart = openCart;
  window.closeCart = closeCart;

  // Checkout modal
  const checkoutBtn = $("#checkoutBtn");
  const checkoutModal = $("#checkoutModal");
  const checkoutCloseEls = $$("[data-close-checkout='1']", checkoutModal);
  const copyBtn = $("#copyOrderBtn");

  checkoutBtn?.addEventListener("click", async () => {
    if (!cart.items.length) return;

    syncCartWholesalePricing();

    const minimumError = getWholesaleMinimumError();
    if (minimumError) {
      alert(minimumError);
      return;
    }

    const sb = getBackend();
    if (sb) {
      const ids = cart.items.map((it) => it.id).filter(Boolean);
      if (ids.length) {
        const { data, error } = await sb.checkAvailability(ids);
        if (error || !Array.isArray(data)) {
          alert('Could not check product availability. Please try again.');
          return;
        }
        if (Array.isArray(data)) {
          const unavailable = new Set(
            data
              .filter((p) => p.sold_out === true || (p.status && p.status !== "active"))
              .map((p) => String(p.id))
          );
          const foundIds = new Set(data.map(p => String(p.id)));
          ids.forEach(id => { if (!foundIds.has(String(id))) unavailable.add(String(id)); });
          if (unavailable.size) {
            cart.items = cart.items.filter((it) => !unavailable.has(String(it.id)));
            saveCart();
            updateCartUI();
            alert("Some items are no longer available and were removed from your cart.");
            return;
          }
        }
      }
    }

    refreshOrderText();
    
    // --- FIX: Close the cart drawer so the modal is visible ---
    closeCart();
    
    checkoutModal.classList.add("is-open");
    checkoutModal.setAttribute("aria-hidden", "false");
  });

  checkoutCloseEls.forEach(el => el.addEventListener("click", () => {
    checkoutModal.classList.remove("is-open");
    checkoutModal.setAttribute("aria-hidden", "true");
  }));

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && checkoutModal?.classList.contains("is-open")) {
      checkoutModal.classList.remove("is-open");
      checkoutModal.setAttribute("aria-hidden", "true");
    }
  });

  copyBtn?.addEventListener("click", async () => {
    const t = $("#orderText")?.value || "";
    try {
      await navigator.clipboard.writeText(t);
      const oldText = copyBtn.textContent;
      copyBtn.textContent = "COPIED ✅";
      setTimeout(() => (copyBtn.textContent = oldText), 1500);
    } catch {
      const ta = $("#orderText");
      ta?.select();
      document.execCommand("copy");
    }
  });

  ["#cName", "#cPhone", "#cAddress", "#cNotes"].forEach(sel => {
    const el = $(sel);
    el?.addEventListener("input", refreshOrderText);
  });

  function refreshOrderText() {
    const name = ($("#cName")?.value || "").trim();
    const phone = ($("#cPhone")?.value || "").trim();
    const address = ($("#cAddress")?.value || "").trim();
    const notes = ($("#cNotes")?.value || "").trim();

    const lines = [];
    lines.push("🛒 ORDER FORM – 2FLY.GALLERIA");
    lines.push("");
    lines.push(`Name: ${name}`);
    lines.push(`Phone: ${phone}`);
    lines.push(`Address: ${address}`);
    if (notes) lines.push(`Notes: ${notes}`);
    lines.push("");
    lines.push("Order List:");
    lines.push("");

    syncCartWholesalePricing();

    // Group items by normalized category to prevent duplicate sections.
    const groups = new Map();
    cart.items.forEach(it => {
      const cat = getProductCategory(it);
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat).push(it);
    });

    const cats = Array.from(groups.keys()).sort((a, b) =>
      a.toUpperCase().localeCompare(b.toUpperCase())
    );

    cats.forEach(cat => {
      const items = groups.get(cat) || [];
      lines.push(`[${String(cat).toUpperCase()}]`);

      let catQty = 0;
      let catAmount = 0;

      items.forEach(it => {
        const qty = Number(it.qty) || 0;
        const baseLabel = it.sku || it.code || it.name;
        const options = [earringCaseLabel(it), it.selected_color ? `Color: ${it.selected_color}` : "", it.selected_size ? `Size: ${it.selected_size}` : ""].filter(Boolean).join(", ");
        const sizeLabel = options ? `${baseLabel} (${options})` : baseLabel;
        lines.push(`• ${sizeLabel} – x${qty}`);

        catQty += qty;
        catAmount += getCartUnitPrice(it) * qty;
      });

      lines.push(`Category Qty: ${catQty}`);
      lines.push(`Category Amount: ${money(catAmount)}`);
      lines.push("");
    });

    // Overall totals
    const grandQty = cartTotalQty();
    lines.push(`Total Amount: ${money(cartSubtotal())}`);
    lines.push(`Total Quantity: ${grandQty}`);
    lines.push(`Total Items (Grand): ${grandQty}`);

    const out = lines.join("\n");
    const ta = $("#orderText");
    if (ta) ta.value = out;
  }
}

function updateCartUI() {
  syncCartWholesalePricing();
  const count = $("#cartCount");
  const itemsWrap = $("#cartItems");
  const subtotalEl = $("#cartSubtotal");
  const totalQtyEl = $("#cartTotalQty");

  if (count) count.textContent = String(cartTotalQty());
  if (subtotalEl) subtotalEl.textContent = money(cartSubtotal());
  if (totalQtyEl) totalQtyEl.textContent = String(cartTotalQty());

  if (!itemsWrap) return;

  itemsWrap.innerHTML = "";
  if (!cart.items.length) {
    const d = document.createElement("div");
    d.style.color = "rgba(255,255,255,.55)";
    d.style.padding = "14px 0";
    d.textContent = "Your cart is empty.";
    itemsWrap.appendChild(d);
    return;
  }

  cart.items.forEach(it => {
    const row = document.createElement("div");
    row.className = "cartItem";
    row.innerHTML = `
      <img class="cartItem__img" loading="lazy" decoding="async" src="${escapeHtmlAttr(toCDN(it.image || ""))}" alt="" onerror="this.style.opacity=.2" />
      <div>
        <div class="cartItem__name">${escapeHtml(it.name || "")}</div>
        <div class="cartItem__meta">${[escapeHtml(earringCaseLabel(it)), it.selected_color ? `Color: ${escapeHtml(it.selected_color)}` : "", it.selected_size ? `Size: ${escapeHtml(it.selected_size)}` : ""].filter(Boolean).join(" • ")}</div>
        <div class="cartItem__meta">${it.code ? `Code: ${escapeHtml(it.code)}` : ""}</div>
        <div class="cartItem__row">
          <div class="cartQty">
            <button type="button" data-dec="${escapeHtmlAttr(it.cart_key || getCartItemKey(it.id, it.selected_size || '', it.selected_color || "", getEarringCase(it)))}">−</button>
            <input type="number" min="1" step="1" value="${Number(it.qty) || 1}" data-qty="${escapeHtmlAttr(it.cart_key || getCartItemKey(it.id, it.selected_size || '', it.selected_color || "", getEarringCase(it)))}" />
            <button type="button" data-inc="${escapeHtmlAttr(it.cart_key || getCartItemKey(it.id, it.selected_size || '', it.selected_color || "", getEarringCase(it)))}">+</button>
          </div>
          <div style="color:rgba(255,255,255,.75);font-weight:700;">${money(getCartUnitPrice(it) * (Number(it.qty)||0))}</div>
        </div>
      </div>
      <button class="trashBtn" type="button" data-del="${escapeHtmlAttr(it.cart_key || getCartItemKey(it.id, it.selected_size || '', it.selected_color || "", getEarringCase(it)))}" aria-label="Remove item">🗑</button>
    `;
    itemsWrap.appendChild(row);
  });

  // Attach events
  itemsWrap.querySelectorAll("[data-dec]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-dec");
      const item = cart.items.find(x => String(x.cart_key || getCartItemKey(x.id, x.selected_size || '', x.selected_color || "", getEarringCase(x))) === String(key));
      if (!item) return;
      const minQty = getMinQtyForProduct(item);
      item.qty = Math.max(minQty, clampInt(item.qty, minQty) - 1);
      syncCartWholesalePricing();
      saveCart(); updateCartUI();
    });
  });

  itemsWrap.querySelectorAll("[data-inc]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-inc");
      const item = cart.items.find(x => String(x.cart_key || getCartItemKey(x.id, x.selected_size || '', x.selected_color || "", getEarringCase(x))) === String(key));
      if (!item) return;
      const minQty = getMinQtyForProduct(item);
      item.qty = clampInt(item.qty, minQty) + 1;
      syncCartWholesalePricing();
      saveCart(); updateCartUI();
    });
  });

  itemsWrap.querySelectorAll("[data-qty]").forEach(inp => {
    inp.addEventListener("input", () => {
      const key = inp.getAttribute("data-qty");
      const item = cart.items.find(x => String(x.cart_key || getCartItemKey(x.id, x.selected_size || '', x.selected_color || "", getEarringCase(x))) === String(key));
      if (!item) return;
      const minQty = getMinQtyForProduct(item);
      item.qty = clampInt(inp.value, minQty);
      syncCartWholesalePricing();
      saveCart(); updateCartUI();
    });
  });

  itemsWrap.querySelectorAll("[data-del]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-del");
      cart.items = cart.items.filter(x => String(x.cart_key || getCartItemKey(x.id, x.selected_size || '', x.selected_color || "", getEarringCase(x))) !== String(key));
      syncCartWholesalePricing();
      saveCart(); updateCartUI();
    });
  });
}


// ---------------- ADMIN (admin.html) ----------------
function initAdmin() {
  const sb = getBackend();
  const msgEl = document.getElementById('adminMsg');
  const authMsg = document.getElementById('authMsg');
  const authCard = document.getElementById('authCard');
  const adminApp = document.getElementById('adminApp');
  const loginEmail = document.getElementById('loginEmail');
  const loginPassword = document.getElementById('loginPassword');
  const loginBtn = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const adminUser = document.getElementById('adminUser');

  const setMsg = (text, isErr = false) => {
    if (!msgEl) return;
    msgEl.textContent = text || '';
    msgEl.style.color = isErr ? 'rgba(255,90,90,.95)' : 'rgba(255,255,255,.70)';
  };

  const setAuthMsg = (text, isErr = false) => {
    if (!authMsg) return;
    authMsg.textContent = text || '';
    authMsg.style.color = isErr ? 'rgba(255,90,90,.95)' : 'rgba(255,255,255,.70)';
  };

  if (!sb) {
    setAuthMsg('Website API not loaded. Please refresh.', true);
    return;
  }

  const aName = $('#aName');
  const aDescription = $('#aDescription');
  const aPrice = $('#aPrice');
  const aCode = $('#aCode');
  const aSku = $('#aSku');
  const aCategory = $('#aCategory');
  const aPricingGroup = $('#aPricingGroup');
  const aSizes = $('#aSizes');
  const aColors = $('#aColors');
  const aStatus = $('#aStatus');
  const aSoldOut = $('#aSoldOut');
  const aImageUrl = $('#aImageUrl');
  const addUrlBtn = $('#addUrlBtn');
  const aFiles = $('#aFiles');
  const uploadFilesBtn = $('#uploadFilesBtn');
  const imgList = $('#imgList');
  const createProductBtn = $('#createProductBtn');
  const adminProducts = $('#adminProducts');

  let stagedImages = [];
  let authReady = false;
  let boyshortMigrationAttempted = false;

  // Owner-requested, bounded migration of the eleven previously imported codes.
  // Only exact matching legacy Boyshorts records are changed, never other products.
  async function migrateBoyshortCodes(list) {
    if (boyshortMigrationAttempted) return list;
    boyshortMigrationAttempted = true;
    const status = $('#boyshortImportStatus');
    let changed = 0;
    const problems = [];
    for (const {name, code, legacy} of BOYSHORT_VARIANTS) {
      const hasCode = (p, target) => [p.code, p.sku].some(v => String(v || '').trim().toUpperCase() === target);
      const candidates = list.filter(p => normalizeCategoryName(p.category) === 'BOYSHORTS' && p.name === name && hasCode(p, legacy));
      if (!candidates.length) continue;
      if (candidates.length !== 1 || list.some(p => String(p.id) !== String(candidates[0].id) && hasCode(p, code))) {
        problems.push('Code conflict: ' + code); continue;
      }
      const p = candidates[0];
      const {error} = await sb.updateProduct(p.id, {code, sku: code});
      if (error) problems.push(code + ': ' + error.message);
      else changed++;
    }
    if (!changed && !problems.length) return list;
    const {data, error} = await sb.listProducts(true);
    if (error || !Array.isArray(data)) {
      if (status) status.textContent = 'Code update attempted; reload to verify. ' + problems.join('; ');
      return list;
    }
    const remaining = BOYSHORT_VARIANTS.filter(v => data.some(p => normalizeCategoryName(p.category) === 'BOYSHORTS' && p.name === v.name && [p.code,p.sku].some(s => String(s || '').toUpperCase() === v.legacy)));
    if (status) status.textContent = remaining.length || problems.length ? 'Code migration incomplete: ' + remaining.length + ' legacy designs remain. ' + problems.join('; ') : 'Boyshort codes updated successfully (' + changed + ' designs).';
    return data;
  }

  // Hide admin panel until the server confirms an authenticated admin session.
  if (adminApp) {
    adminApp.hidden = true;
    adminApp.style.display = 'none';
  }

  function showLogin() {
    const gate = authCard || document.getElementById('adminAuthGate') || document.getElementById('adminGate') || document.querySelector('.keyGate');
    const app = adminApp || document.querySelector('.adminWrap');

    if (gate) {
      gate.hidden = false;
      gate.style.display = '';
    }
    if (app) {
      app.hidden = true;
      app.style.display = 'none';
    }
    if (adminUser) adminUser.textContent = '';
    setMsg('');
  }

  function showAdmin(email) {
    const gate = authCard || document.getElementById('adminAuthGate') || document.getElementById('adminGate') || document.querySelector('.keyGate');
    const app = adminApp || document.querySelector('.adminWrap');

    if (gate) {
      gate.hidden = true;
      gate.style.display = 'none';
      gate.classList.remove('is-open');
    }
    if (app) {
      app.hidden = false;
      app.style.display = 'block';
    }
    if (adminUser) adminUser.textContent = email ? `Logged in: ${email}` : 'Logged in';
  }

  async function requireAdminSession() {
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session) {
      showLogin();
      return null;
    }

    const user = data.session.user;

    showAdmin(user.email);
    return user;
  }

  loginBtn?.addEventListener('click', async () => {
    const email = (loginEmail?.value || '').trim();
    const password = loginPassword?.value || '';
    if (!email || !password) return setAuthMsg('Enter your admin email and password.', true);

    loginBtn.disabled = true;
    setAuthMsg('Logging in…');

    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthMsg(`Login failed: ${error.message}`, true);
      loginBtn.disabled = false;
      return;
    }

    setAuthMsg('');
    loginBtn.disabled = false;
    const user = await requireAdminSession();
    if (user) loadAdminProducts();
  });

  [loginEmail, loginPassword].forEach((el) => {
    el?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') loginBtn?.click();
    });
  });

  logoutBtn?.addEventListener('click', async () => {
    await sb.auth.signOut();
    showLogin();
  });

  sb.auth.onAuthStateChange(async (_event, session) => {
    if (!authReady) return;
    if (!session) showLogin();
  });

  function renderStaged() {
    if (!imgList) return;
    imgList.innerHTML = stagedImages.map((url, idx) => `
      <div class="imgChip">
        <img src="${escapeHtmlAttr(toCDN(url))}" alt="" loading="lazy" decoding="async" />
        <div class="imgChip__row">
          <button class="imgChip__btn" type="button" data-rm="${idx}">Remove</button>
          <span style="color:rgba(255,255,255,.45); font-size:11px;">${idx + 1}</span>
        </div>
      </div>
    `).join('');

    imgList.querySelectorAll('button[data-rm]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-rm'));
        stagedImages.splice(i, 1);
        renderStaged();
      });
    });
  }

  addUrlBtn?.addEventListener('click', () => {
    const u = (aImageUrl?.value || '').trim();
    if (!u) return;
    stagedImages.push(toCDN(u));
    if (aImageUrl) aImageUrl.value = '';
    renderStaged();
  });

  async function uploadOne(file) {
    const { data: sessionData } = await sb.auth.getSession();
    if (!sessionData?.session) throw new Error('Please log in first.');

    const { data, error } = await sb.upload(file);
    if (error) throw error;
    return data.url;
  }

  uploadFilesBtn?.addEventListener('click', async () => {
    const files = Array.from(aFiles?.files || []);
    if (!files.length) return;

    uploadFilesBtn.disabled = true;
    setMsg('Uploading images…');

    try {
      for (const f of files) {
        const url = await uploadOne(f);
        if (url) stagedImages.push(url);
      }
      if (aFiles) aFiles.value = '';
      renderStaged();
      setMsg('Images uploaded ✅');
    } catch (e) {
      console.error(e);
      setMsg(`Upload failed: ${e?.message || e}`, true);
    } finally {
      uploadFilesBtn.disabled = false;
    }
  });

  async function loadAdminProducts() {
    if (!adminProducts) return;
    setMsg('Loading products…');

    const { data, error } = await sb.listProducts(true);

    if (error) {
      console.error(error);
      setMsg(`Load failed: ${error.message}`, true);
      return;
    }

    setMsg('');
    const list = await migrateBoyshortCodes(data || []);
    if (!list.length) {
      adminProducts.innerHTML = '<p>No products yet.</p><button type="button" class="btn btn--solid" id="importCatalogBtn">Import my 232 products</button>';
      document.getElementById('importCatalogBtn').addEventListener('click', async e => {
        if (!confirm('Import your 232 existing products into this empty database?')) return;
        e.target.disabled = true;
        const result = await sb.importCatalog();
        if (result.error) { setMsg(result.error.message, true); e.target.disabled = false; }
        else { await loadAdminProducts(); }
      });
      return;
    }
    adminProducts.innerHTML = list.map((p) => {
      const img = toCDN((Array.isArray(p.images) && p.images[0]) ? p.images[0] : (p.image_url || ''));
      const sizeSummary = Array.isArray(p.sizes) && p.sizes.length ? `Sizes: ${p.sizes.join(', ')}` : null;
      const meta = [
        p.category ? `Category: ${p.category}` : null,
        `Pricing: ${inferPricingGroup(p)}`,
        p.code ? `Code: ${p.code}` : null,
        `₱${Number(p.price || 0)}`,
        sizeSummary,
        p.status ? `Status: ${p.status}` : null,
        p.sold_out ? 'SOLD OUT' : null,
      ].filter(Boolean).join(' • ');

      return `
        <div class="adminItem">
          <div class="adminItem__top">
            <div style="display:flex; gap:12px; align-items:center;">
              ${img ? `<img src="${escapeHtmlAttr(img)}" alt="" style="width:54px;height:54px;object-fit:cover;border:1px solid rgba(255,255,255,.12);" />` : ''}
              <div>
                <div class="adminItem__name">${escapeHtml(p.name || '')}</div>
                <div class="adminItem__meta">${escapeHtml(meta)}</div>
              </div>
            </div>
            <div class="adminItem__btns">
              <button class="btn btn--ghost" type="button" data-toggle-sold="${escapeHtmlAttr(p.id)}" data-sold="${p.sold_out ? '1' : '0'}">${p.sold_out ? 'Mark Available' : 'Mark Sold Out'}</button>
              <button class="btn btn--ghost" type="button" data-del="${escapeHtmlAttr(p.id)}">Delete</button>
            </div>
          </div>
          <details style="margin-top:12px;">
            <summary>Edit description and colors</summary>
            <label style="display:block;margin-top:10px;">Description / what's included
              <textarea class="input" data-description-for="${escapeHtmlAttr(p.id)}" rows="5" maxlength="5000" style="display:block;width:100%;box-sizing:border-box;resize:vertical;">${escapeHtml(p.description || '')}</textarea>
            </label>
            <label style="display:block;margin:10px 0;">Available colors (comma-separated)
              <input class="input" data-edit-colors value="${escapeHtmlAttr((p.colors || []).join(', '))}" placeholder="Black, White, Red" />
            </label>
            <button class="btn btn--ghost" type="button" data-save-description="${escapeHtmlAttr(p.id)}">Save details</button>
            <span role="status" data-description-status></span>
          </details>
        </div>
      `;
    }).join('');


    adminProducts.querySelectorAll('button[data-save-description]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const panel = btn.closest('details');
        const description = panel.querySelector('textarea').value.trim();
        const status = panel.querySelector('[data-description-status]');
        if (description.length > 5000) { status.textContent = 'Maximum 5,000 characters.'; return; }
        btn.disabled = true;
        status.textContent = 'Saving…';
        try {
          const colors = parseColors(panel.querySelector('[data-edit-colors]').value);
          const { error } = await sb.updateProduct(btn.dataset.saveDescription, { description, colors });
          status.textContent = error ? 'Save failed: ' + error.message : 'Details saved.';
        } catch { status.textContent = 'Connection failed. Please try again.'; }
        finally { btn.disabled = false; }
      });
    });

    adminProducts.querySelectorAll('button[data-toggle-sold]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-sold');
        const current = btn.getAttribute('data-sold') === '1';
        setMsg(current ? 'Marking as available…' : 'Marking as sold out…');
        const { error: updErr } = await sb.updateProduct(id, { sold_out: !current });
        if (updErr) {
          setMsg(`Update failed: ${updErr.message}`, true);
        } else {
          setMsg(!current ? 'Marked sold out ✅' : 'Marked available ✅');
          loadAdminProducts();
        }
      });
    });

    adminProducts.querySelectorAll('button[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to delete this product?')) return;
        const id = btn.getAttribute('data-del');
        setMsg('Deleting…');
        const { error: delErr } = await sb.deleteProduct(id);
        if (delErr) {
          setMsg(`Delete failed: ${delErr.message}`, true);
        } else {
          setMsg('Deleted ✅');
          loadAdminProducts();
        }
      });
    });
  }

  const importBoyshortsBtn = $('#importBoyshortsBtn');
  importBoyshortsBtn?.addEventListener('click', async () => {
    const status = $('#boyshortImportStatus');
    const sizes = String($('#boyshortImportSizes')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
    importBoyshortsBtn.disabled = true;
    status.textContent = 'Checking admin session and catalog…';
    let created = 0, skipped = 0;
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (!sessionData?.session) throw new Error('Please log in first.');
      const { data: existing, error: listError } = await sb.listProducts(true);
      if (listError || !Array.isArray(existing)) throw new Error(listError?.message || 'Could not load catalog.');
      for (const {name, filename, code, legacy} of BOYSHORT_VARIANTS) {
        const image = new URL('./images/replacements/tanks/' + filename, location.href).href;
        const matches = existing.filter(p => [p.sku, p.code].some(v => [code, legacy].includes(String(v || '').trim().toUpperCase())));
        if (matches.length) {
          if (matches.length !== 1 || normalizeCategoryName(matches[0].category) !== 'BOYSHORTS' || matches[0].name !== name) throw new Error('SKU conflict: ' + code);
          const match = matches[0];
          if (match.code !== code || match.sku !== code) {
            status.textContent = 'Updating ' + legacy + ' → ' + code + '…';
            const { error } = await sb.updateProduct(match.id, {code, sku: code});
            if (error) throw new Error(code + ': ' + error.message);
          }
          skipped++;
          continue;
        }
        const check = await fetch(image, { method: 'HEAD', cache: 'no-store' });
        if (!check.ok || !String(check.headers.get('content-type') || '').startsWith('image/')) throw new Error('Image not available: ' + filename);
        status.textContent = 'Publishing ' + code + '…';
        const { error } = await sb.createProduct({ name, code, sku: code, category: 'BOYSHORTS', price: 38, pricing_group: 'NONE', sizes, status: 'active', sold_out: false, images: [image], image_url: image });
        if (error) throw new Error(code + ': ' + error.message);
        created++;
      }
      status.textContent = 'Finished: ' + created + ' published, ' + skipped + ' already present.';
      await loadAdminProducts();
    } catch (e) {
      status.textContent = 'Stopped: ' + (e?.message || e) + '. ' + created + ' published, ' + skipped + ' skipped. You can retry safely.';
      await loadAdminProducts();
    } finally { importBoyshortsBtn.disabled = false; }
  });

  createProductBtn?.addEventListener('click', async () => {
    const { data: sessionData } = await sb.auth.getSession();
    if (!sessionData?.session) return setMsg('Please log in first.', true);

    const name = (aName?.value || '').trim();
    const price = Number((aPrice?.value || '').trim());
    const code = (aCode?.value || '').trim();
    const sku = (aSku?.value || '').trim();
    const category = (aCategory?.value || 'Earrings');
    const pricing_group = ['BUSINESS BUNDLES', 'BOYSHORTS'].includes(normalizeCategoryName(category)) ? 'NONE' : normalizePricingGroup(aPricingGroup?.value || 'NONE');
    const description = (aDescription?.value || '').trim();
    if (description.length > 5000) return setMsg('Description must be 5,000 characters or fewer.', true);
    const sizes = String(aSizes?.value || '')
      .split(',')
      .map(v => v.trim())
      .filter(Boolean);
    const status = (aStatus?.value || 'active');
    const sold_out = Boolean(aSoldOut?.checked);

    if (!name) return setMsg('Name is required.', true);
    if (!Number.isFinite(price) || price < 0) return setMsg('Valid price is required.', true);

    const payload = {
      description,
      name,
      price,
      code,
      sku,
      category,
      pricing_group,
      colors: parseColors(aColors?.value || ""),
      sizes,
      status,
      sold_out,
      images: stagedImages,
      image_url: stagedImages[0] || null
    };

    createProductBtn.disabled = true;
    setMsg('Creating…');

    if (description || payload.colors.length) {
      try {
        const response = await fetch('/api/capabilities', { cache: 'no-store' });
        const capabilities = response.ok ? await response.json() : {};
        if (!capabilities.product_descriptions || (payload.colors.length && !capabilities.product_colors)) throw new Error('not-ready');
      } catch {
        setMsg('Deploy the updated 2fly-api Worker first so descriptions and colors can be saved. Your form is still here.', true);
        createProductBtn.disabled = false;
        return;
      }
    }
    const { error } = await sb.createProduct(payload);

    if (error) {
      console.error(error);
      setMsg(`Failed: ${error.message}`, true);
    } else {
      setMsg('Created ✅');
      if (aName) aName.value = '';
      if (aDescription) aDescription.value = '';
      if (aPrice) aPrice.value = '';
      if (aCode) aCode.value = '';
      if (aSku) aSku.value = '';
      if (aSizes) aSizes.value = '';
      if (aColors) aColors.value = '';
      if (aPricingGroup) aPricingGroup.value = 'NONE';
      if (aSoldOut) aSoldOut.checked = false;
      stagedImages = [];
      renderStaged();
      loadAdminProducts();
    }
    createProductBtn.disabled = false;
  });

  (async () => {
    authReady = true;
    const user = await requireAdminSession();
    if (user) loadAdminProducts();
  })();
}


// ---------------- BOOTSTRAP ----------------
function bootstrap() {
  const page = document.body?.dataset?.page;
  if (page === 'landing') initLanding();
  if (page === 'shop') initShop();
  if (page === 'admin') initAdmin();
}

document.addEventListener('DOMContentLoaded', bootstrap);


function parseColors(value) {
  return [...new Map(String(value).split(",").map(c => c.trim()).filter(Boolean).map(c => [c.toUpperCase(), c])).values()];
}


