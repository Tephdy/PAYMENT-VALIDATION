// =========================================================================
// CONFIGURATION: Paste your deployed Google Apps Script Web App URL below
// =========================================================================
const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwACMtTPrPb05U7KBczSwrbOhkvq3lgJ-72egCmaUiMVKs-ybCpdp98CBhFYhuJWX0E/exec";

// DOM Elements
const receiptInput = document.getElementById("receiptInput");
const dropzone = document.getElementById("dropzone");
const previewContainer = document.getElementById("previewContainer");
const receiptPreview = document.getElementById("receiptPreview");
const scanOverlay = document.getElementById("scanOverlay");
const ocrStatusText = document.getElementById("ocrStatusText");
const ocrProgressText = document.getElementById("ocrProgressText");
const rawOcrBox = document.getElementById("rawOcrBox");
const rawOcrText = document.getElementById("rawOcrText");
const clearReceiptBtn = document.getElementById("clearReceiptBtn");
const ocrBadge = document.getElementById("ocrBadge");

const propertySelect = document.getElementById("propertySelect");
const unitInput = document.getElementById("unitInput");
const nameInput = document.getElementById("nameInput");
const dateInput = document.getElementById("dateInput");
const refInput = document.getElementById("refInput");
const modeInput = document.getElementById("modeInput");
const totalAmountInput = document.getElementById("totalAmountInput");
const amountPaidInput = document.getElementById("amountPaidInput");
const balanceInput = document.getElementById("balanceInput");
const purposeInput = document.getElementById("purposeInput");
const remarksInput = document.getElementById("remarksInput");
const alertBox = document.getElementById("alertBox");
const paymentForm = document.getElementById("paymentForm");
const submitBtn = document.getElementById("submitBtn");
const ledgerBody = document.getElementById("ledgerBody");
const connectionBadge = document.getElementById("connectionBadge");
const propertyTabs = document.getElementById("propertyTabs");
const ledgerSearch = document.getElementById("ledgerSearch");
const recordCount = document.getElementById("recordCount");
const cellSaveStatus = document.getElementById("cellSaveStatus");
const ledgerFooter = document.getElementById("ledgerFooter");

let currentRecords = [];

if (GAS_WEB_APP_URL.startsWith("https://script.google.com/")) {
  connectionBadge.textContent = "Connected to Google Sheets";
  connectionBadge.className = "rounded border border-emerald-300/40 bg-emerald-950/40 px-2 py-0.5 text-emerald-200";
  loadPropertyTabs();
}

function updateHeaderClock() {
  document.getElementById("headerClock").textContent = new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila"
  }).format(new Date());
}
updateHeaderClock();
setInterval(updateHeaderClock, 60000);

document.getElementById("uploadReceiptBtn").addEventListener("click", () => receiptInput.click());

function parseMoney(val) {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const cleaned = String(val).replace(/[₱,\sA-Za-z]/g, "");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatPeso(val) {
  return `₱${parseMoney(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function normalizeDateValue(val) {
  if (!val) return "";
  const str = String(val).trim();
  const isoPrefix = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoPrefix) return isoPrefix[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Manila"
    }).format(parsed);
  }
  return str;
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isHeaderOrEmptyRecord(r) {
  const orNum = String(r.orNumber || "").trim();
  const name = String(r.name || "").trim();
  const unit = String(r.unit || "").trim();
  const dateStr = String(r.dateOfPayment || "").trim();
  const mode = String(r.modeOfPayment || "").trim();
  const ref = String(r.referenceNumber || "").trim();
  const purpose = String(r.purpose || "").trim();
  const remarks = String(r.remarks || "").trim();
  const totalRaw = String(r.totalAmount ?? "").trim();
  const paidRaw = String(r.amountPaid ?? "").trim();
  const balRaw = String(r.balance ?? "").trim();

  const upperName = name.toUpperCase();
  const upperUnit = unit.toUpperCase();
  const upperTotal = totalRaw.toUpperCase();
  const upperPaid = paidRaw.toUpperCase();

  if (
    (upperName === "NAME" || upperName === "TENANT") &&
    upperUnit === "UNIT" &&
    (upperTotal.includes("TOTAL") || upperPaid.includes("AMOUNT"))
  ) {
    return true;
  }

  const hasAnyText = Boolean(orNum || name || unit || dateStr || mode || ref || purpose || remarks);
  const hasAnyAmount =
    parseMoney(totalRaw) !== 0 ||
    parseMoney(paidRaw) !== 0 ||
    parseMoney(balRaw) !== 0;

  return !hasAnyText && !hasAnyAmount;
}

function updateBalance() {
  const total = parseFloat(totalAmountInput.value) || 0;
  const paid = parseFloat(amountPaidInput.value) || 0;
  const bal = Math.max(0, total - paid);
  balanceInput.value = bal.toFixed(2);
}
totalAmountInput.addEventListener("input", updateBalance);
amountPaidInput.addEventListener("input", updateBalance);

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("border-emerald-500", "bg-emerald-50");
});
dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("border-emerald-500", "bg-emerald-50");
});
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("border-emerald-500", "bg-emerald-50");
  if (e.dataTransfer.files.length) {
    handleReceiptFile(e.dataTransfer.files[0]);
  }
});
receiptInput.addEventListener("change", (e) => {
  if (e.target.files.length) {
    handleReceiptFile(e.target.files[0]);
  }
});

clearReceiptBtn.addEventListener("click", () => {
  receiptInput.value = "";
  previewContainer.classList.add("hidden");
  rawOcrBox.classList.add("hidden");
  clearReceiptBtn.classList.add("hidden");
  ocrBadge.classList.add("hidden");
});

function clearFormFields(preserveProperty = false) {
  const savedProperty = preserveProperty ? propertySelect.value : "";
  paymentForm.reset();
  if (preserveProperty && savedProperty) {
    propertySelect.value = savedProperty;
  }
  renderPropertyTabs();
  balanceInput.value = "0.00";
  clearReceiptBtn.click();
}

async function preprocessImageForOcr(dataUrl, maxWidth = 1400) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Boost contrast so light-grey GCash "Ref No." stays legible to Tesseract
      ctx.filter = "grayscale(1) contrast(1.65) brightness(1.05)";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";
      resolve(canvas.toDataURL("image/jpeg", 0.94));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function handleReceiptFile(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    const rawDataUrl = e.target.result;
    receiptPreview.src = rawDataUrl;
    previewContainer.classList.remove("hidden");
    clearReceiptBtn.classList.remove("hidden");
    scanOverlay.classList.remove("hidden");
    scanOverlay.classList.add("flex");

    let worker = null;
    try {
      const ocrInput = await preprocessImageForOcr(rawDataUrl);

      worker = await Tesseract.createWorker("eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text") {
            ocrStatusText.textContent = "Extracting receipt details...";
            ocrProgressText.textContent = `${Math.round(m.progress * 100)}%`;
          } else {
            ocrStatusText.textContent = m.status;
          }
        }
      });

      const { data } = await worker.recognize(ocrInput);
      const text = data?.text || "";

      rawOcrText.textContent = text;
      rawOcrBox.classList.remove("hidden");

      parseReceiptText(text);
      ocrBadge.classList.remove("hidden");
    } catch (err) {
      console.error("OCR Error:", err);
      const detail = err?.message ? ` (${err.message})` : "";
      showAlert(`OCR failed to read image${detail}. Please enter details manually.`, "error");
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch (termErr) {
          console.warn("Tesseract terminate warning:", termErr);
        }
      }
      scanOverlay.classList.add("hidden");
      scanOverlay.classList.remove("flex");
    }
  };
  reader.onerror = () => {
    showAlert("Could not read the selected image file.", "error");
  };
  reader.readAsDataURL(file);
}

function cleanRefCandidate(rawSegment) {
  if (!rawSegment) return null;

  const firstLine = String(rawSegment).split("\n")[0];

  // Strip dates, times, amounts, and mobile/PH phone numbers first
  const cutNoise = firstLine
    .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b.*$/i, "")
    .replace(/\b(?:am|pm|maya|get\s*help|share|completed|php|amount|sent\s*via|gcash|bdo)\b.*$/i, "")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b.*$/, "")
    .replace(/\b\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}\b.*$/, "")
    .replace(/\b\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}\b.*$/, "")
    .replace(/(?:\+?\s*63|0)\s*9\d{2}[\s-]?\d{3}[\s-]?\d{4}/g, " ")
    .replace(/\b9\d{2}\s+\d{3}\s+\d{4}\b/g, " ");

  const normalized = cutNoise
    .replace(/[–—−~]/g, "-")
    .replace(/[ \t]*-[ \t]*/g, "-");

  // 1. Spaced numeric/alphanumeric reference groups (e.g., "7048 503 260225" -> "0225")
  const spacedGroups = normalized.match(/\b\d{3,4}(?:[ \t]+\d{3,6}){1,3}\b/);
  if (spacedGroups) {
    const digitsOnly = spacedGroups[0].replace(/\D/g, "");
    const isPhone = /^(?:63)?9\d{9}$/.test(digitsOnly);
    if (!isPhone && digitsOnly.length >= 9) {
      return digitsOnly.slice(-4);
    }
  }

  // 2. Spaced alphanumeric IDs (e.g., "0569 7031 759F" -> "759F")
  const spacedAlphaNum = normalized.match(/\b([A-Z0-9]{2,}(?:[ \t]+[A-Z0-9]{2,}){1,4})\b/i);
  if (spacedAlphaNum) {
    const compactSpaced = spacedAlphaNum[1].replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const isPhone = /^(?:63)?9\d{9}$/.test(compactSpaced);
    if (!isPhone && compactSpaced.length >= 6 && /\d/.test(compactSpaced)) {
      return compactSpaced.slice(-4);
    }
  }

  // 3. Single token / hyphenated IDs (e.g., "UB689747" or "PC-BDOPAY-123456")
  const refMatch = normalized.match(/\b([A-Z0-9]{2,}(?:-[A-Z0-9]+){2,}|[A-Z0-9]{5,24})\b/i);
  if (!refMatch) return null;

  const rawRef = refMatch[1].toUpperCase();
  const compact = rawRef.replace(/[^A-Z0-9]/g, "");
  if (!/\d/.test(compact)) return null;
  if (/^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\d{1,4}$/.test(compact)) {
    return null;
  }
  if (/^(?:63)?9\d{9}$/.test(compact)) return null;

  if (rawRef.includes("-")) {
    const parts = rawRef.split("-").filter(Boolean);
    const lastPart = parts[parts.length - 1] || "";
    const lastDigits = lastPart.replace(/[^A-Z0-9]/g, "");
    if (lastDigits.length >= 4 && /\d/.test(lastDigits)) return lastDigits.slice(-4);
  }

  return compact.length >= 4 ? compact.slice(-4) : null;
}

function extractReferenceNumber(text) {
  const cleanText = text.replace(/\r/g, "");
  const lines = cleanText.split("\n").map(l => l.trim()).filter(Boolean);

  // 0-gcash. Direct GCash Ref No. (spaced "7048 503 260225" or unspaced "2048530794149")
  const gcashLabeledMatch = cleanText.match(
    /ref(?:erence)?\s*(?:no\.?|number|num|id|#)?\s*[:\-=#.]*\s*(\d{4}[ \t]+\d{3}[ \t]+\d{6}|\d{13})\b/i
  );
  if (gcashLabeledMatch && gcashLabeledMatch[1]) {
    const digits = gcashLabeledMatch[1].replace(/\D/g, "");
    if (!/^(?:63)?9\d{9}$/.test(digits)) {
      return digits.slice(-4);
    }
  }

  // Strip phone numbers before scanning for standalone references
  const textWithoutPhones = cleanText
    .replace(/(?:\+?\s*63|0)\s*9\d{2}[\s-]?\d{3}[\s-]?\d{4}/g, " ")
    .replace(/\b9\d{2}\s+\d{3}\s+\d{4}\b/g, " ");

  // GCash Express Send: 13-digit spaced or unspaced reference outside phone numbers
  const gcashExpressMatch = textWithoutPhones.match(/\b(\d{4}[ \t]+\d{3}[ \t]+\d{6}|\d{13})\b/);
  if (gcashExpressMatch && gcashExpressMatch[1]) {
    const digits = gcashExpressMatch[1].replace(/\D/g, "");
    if (!/^(?:63)?9\d{9}$/.test(digits)) {
      return digits.slice(-4);
    }
  }

  const isNoiseLine = (line) =>
    /^(?:status|transfer\s*details|sent\s*via|purpose|from|to|amount|thank\s*you|\+63|09\d{2})\b/i.test(line);

  // 0. BDO Cash Transaction Slip: "Dep Ref Fee:"
  const depRefLabelRegex = /dep\s*r[ea]f\s*f[ea]e\s*[:\-=#.]*\s*(.*)$/i;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(depRefLabelRegex);
    if (match) {
      const candidateLine = (match[1] || "").trim() || [lines[i + 1], lines[i + 2]].filter(Boolean).join(" ");
      const cleanedLine = candidateLine
        .replace(/\b(?:till\s*cash|device\s*cash|total\s*cash|override\s*id|host\s*accepted)\b.*$/i, "")
        .trim();

      const codeMatch = cleanedLine.match(/\b([S5]?\d{4})\b/i);
      if (codeMatch && codeMatch[1]) {
        return codeMatch[1].replace(/\D/g, "").slice(-4);
      }

      const tokens = cleanedLine.split(/\s+/).filter(Boolean);
      const lastToken = tokens[tokens.length - 1] || "";
      const candidate = cleanRefCandidate(lastToken) || cleanRefCandidate(cleanedLine);
      if (candidate) return candidate;
    }
  }

  // 0-fallback. Direct BDO Cash Slip code pattern (e.g., "503 164 S5145")
  const bdoSlipCodeMatch = cleanText.match(/\b\d{3}\s+\d{3}\s+([S5]?\d{4})\b/i);
  if (bdoSlipCodeMatch && bdoSlipCodeMatch[1]) {
    return bdoSlipCodeMatch[1].replace(/\D/g, "").slice(-4);
  }

  // 0a. Instapay Reference Number
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const instaMatch = line.match(/^instapay\s*ref(?:erence)?\.?\s*(?:no\.?|number|num|id|#)?\s*[:\-=#.]*\s*(.*)$/i);
    if (instaMatch) {
      const inlineVal = (instaMatch[1] || "").trim();
      if (inlineVal && !isNoiseLine(inlineVal)) {
        const candidate = cleanRefCandidate(inlineVal);
        if (candidate) return candidate;
      }
      if (lines[i + 1] && !isNoiseLine(lines[i + 1])) {
        const candidate = cleanRefCandidate(lines[i + 1]);
        if (candidate) return candidate;
      }
    }
  }

  // 0b. Primary "Ref No." / "Reference Number"
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/instapay\s*ref/i.test(line)) continue;

    const primaryMatch = line.match(/^(?:ref(?:erence)?)\s*(?:no\.?|number|num|id|#)?\s*[:\-=#.]*\s*(.*)$/i);
    if (primaryMatch) {
      const inlineVal = (primaryMatch[1] || "").trim();
      if (inlineVal && !isNoiseLine(inlineVal)) {
        const candidate = cleanRefCandidate(inlineVal);
        if (candidate) return candidate;
      }
      if (lines[i + 1] && !isNoiseLine(lines[i + 1])) {
        const candidate = cleanRefCandidate(lines[i + 1]);
        if (candidate) return candidate;
      }
    }
  }

  // 1. Any inline "Ref No." / "Reference ID"
  const refIdMatch = cleanText.match(/(?:ref(?:erence)?[ \t]*(?:no\.?|id|#)?)[ \t]*[:\-=#.]*[ \t]*([A-Z0-9][A-Z0-9 \t]{5,24})/i);
  if (refIdMatch && refIdMatch[1]) {
    const candidate = cleanRefCandidate(refIdMatch[1]);
    if (candidate) return candidate;
  }

  // 2. BDO Pay
  const bdoPayMatch = cleanText.replace(/[–—−~]/g, "-").match(/\b(?:PC-)?BDOPAY[A-Z0-9-]*-(\d{4,})\b/i);
  if (bdoPayMatch && bdoPayMatch[1]) {
    return bdoPayMatch[1].slice(-4);
  }

  // 3. Fallback patterns on text with phone numbers stripped
  const fallbackPatterns = [
    /\b(\d{4}\s+\d{3}\s+\d{6})\b/,
    /\b(\d{4}\s+\d{4}\s+\d{5})\b/,
    /\b(\d{13})\b/,
    /\b(UB[A-Z0-9]{4,14})\b/i,
    /\b([A-Z0-9]{4}\s+[A-Z0-9]{4}\s+[A-Z0-9]{4})\b/i,
    /\b(\d{9,16})\b/,
    /\b([A-Z0-9]{6,20})\b/i
  ];
  for (const regex of fallbackPatterns) {
    const match = textWithoutPhones.match(regex);
    if (match && match[1]) {
      const candidate = cleanRefCandidate(match[1]);
      if (candidate) return candidate;
    }
  }

  return null;
}

function detectModeOfPayment(cleanText) {
  const accountModes = new Set([
    "BDO 1265", "BDO 1281", "BDO 1303", "BDO 6845",
    "GCASH 2727", "GCASH 8050", "GCASH 0491", "MAYA 2727"
  ]);
  const accounts = ["1265", "1281", "1303", "6845", "2727", "8050", "0491"];

  const normalizeSegment = (seg) =>
    String(seg || "")
      .replace(/[Oo]/g, "0")
      .replace(/[lI|]/g, "1")
      .toUpperCase();

  const extractAccountSuffix = (norm) => {
    // 1. Check long account numbers first (e.g. 011440051303 -> 1303)
    const collapsed = norm.replace(/[^0-9A-Z]/g, "");
    const digitRuns = collapsed.match(/\d{4,16}/g) || [];
    for (const run of digitRuns) {
      if (run.length >= 8) {
        const last4 = run.slice(-4);
        if (accounts.includes(last4)) return last4;
      }
    }

    // 2. Masked/suffixed accounts (including OCR dots misread as e/s like "eseeseee5845")
    const maskedClass = "[0•·.*xX\\-#+eEsS_ ]{2,}";
    for (const acct of accounts) {
      const suffixRegex = new RegExp(`(?:^|[^0-9]|${maskedClass})${acct}(?:$|[^0-9])`);
      if (suffixRegex.test(norm)) return acct;
    }

    // 3. Exact 4-digit token fallback (skipping obvious years like 2026)
    for (const run of digitRuns) {
      if (accounts.includes(run) && run !== "2026") return run;
    }

    // 4. OCR single-digit misread fallback (e.g., "eseeseee5845" -> "6845")
    const maskedMatch = norm.match(new RegExp(`(?:${maskedClass})(\\d{4})(?:$|[^0-9])`));
    if (maskedMatch) {
      const read4 = maskedMatch[1];
      for (const acct of accounts) {
        if (read4.slice(1) === acct.slice(1)) return acct;
      }
    }

    return null;
  };

  const matchAccountFromSegment = (seg, defaultProvider = "") => {
    const norm = normalizeSegment(seg);
    const hasBdo = /\bBDO(?:\s+UNIBANK)?\b/.test(norm);
    const hasGcash = /\bGCASH\b/.test(norm);
    const hasMaya = /\b(?:PAYMAYA|MAYA)\b/.test(norm);

    const provider = hasBdo
      ? "BDO"
      : hasGcash
        ? "GCASH"
        : hasMaya
          ? "MAYA"
          : defaultProvider;

    const acct = extractAccountSuffix(norm);
    if (acct && provider) {
      const candidate = `${provider} ${acct}`;
      if (accountModes.has(candidate)) return candidate;
    }
    if (acct) {
      if (acct === "1265") return "BDO 1265";
      if (acct === "1281") return "BDO 1281";
      if (acct === "1303") return "BDO 1303";
      if (acct === "6845") return "BDO 6845";
      if (acct === "8050") return "GCASH 8050";
      if (acct === "0491") return "GCASH 0491";
    }
    if (provider === "BDO") return "BDO 1265";
    if (provider === "GCASH") return "GCASH 2727";
    if (provider === "MAYA") return "MAYA 2727";
    return null;
  };

  const lines = cleanText.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
  const transferLabelRegex = /(?:transfer\s*to|sent\s*to|paid\s*to|send\s*money\s*to|to)\s*[:\-=#.]*\s*(.*)$/i;
  const pureTransferLabelRegex = /^(?:transfer\s*to|sent\s*to|paid\s*to|send\s*money\s*to|to)\s*[:\-=#.]*$/i;

  // 1. Prioritize destination ("To" / "Transfer to") block — no hardcoded default provider
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (pureTransferLabelRegex.test(line) && lines[i + 1]) {
      const block = lines.slice(i + 1, i + 7).join(" ");
      const detected = matchAccountFromSegment(block);
      if (detected) return detected;
    }
    const match = line.match(transferLabelRegex);
    if (match) {
      const block = [match[1] || "", ...lines.slice(i + 1, i + 6)].join(" ");
      const detected = matchAccountFromSegment(block);
      if (detected) return detected;
    }
  }

  // 2. Direct provider + account suffix pairing anywhere in receipt
  const normalizedFull = normalizeSegment(cleanText);
  const fullAcct = extractAccountSuffix(normalizedFull);
  if (fullAcct) {
    for (const provider of ["BDO", "GCASH", "MAYA"]) {
      const candidate = `${provider} ${fullAcct}`;
      if (accountModes.has(candidate) && normalizedFull.includes(provider)) {
        return candidate;
      }
    }
  }

  // 3. Fallback provider detection
  const lowerText = cleanText.toLowerCase();
  if (lowerText.includes("maya") || lowerText.includes("paymaya")) {
    return "MAYA 2727";
  }
  if (lowerText.includes("bdo")) {
    return fullAcct && accountModes.has(`BDO ${fullAcct}`) ? `BDO ${fullAcct}` : "BDO 1265";
  }
  if (lowerText.includes("gcash") || lowerText.includes("express send")) {
    return fullAcct && accountModes.has(`GCASH ${fullAcct}`) ? `GCASH ${fullAcct}` : "GCASH 2727";
  }

  return null;
}

function parseReceiptText(text) {
  const cleanText = text.replace(/\r/g, "");
  const lines = cleanText.split("\n").map(l => l.trim()).filter(Boolean);

  const detectedMode = detectModeOfPayment(cleanText);
  if (detectedMode) {
    modeInput.value = detectedMode;
  }

  let extractedAmount = null;

  // 1. Labeled Total / Amount / Transferred (same line or next line, skipping Fee)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/\bfee\b/i.test(line)) continue;

    if (/\b(?:total\s*amount\s*sent|amount\s*paid|total\s*amount|total|amount|transferred)\b/i.test(line)) {
      const sameLineMatch = line.match(/(?:₱|php|p)?\s*([\d]{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s*$/i);
      if (sameLineMatch && sameLineMatch[1]) {
        extractedAmount = parseFloat(sameLineMatch[1].replace(/,/g, ""));
        break;
      }
      const nextLine = lines[i + 1] || "";
      if (nextLine && !/\bfee\b/i.test(nextLine)) {
        const nextLineMatch = nextLine.match(/^(?:₱|php|p)?\s*([\d]{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\b/i);
        if (nextLineMatch && nextLineMatch[1]) {
          extractedAmount = parseFloat(nextLineMatch[1].replace(/,/g, ""));
          break;
        }
      }
    }
  }

  // 2. Fallback to currency-prefixed or comma-formatted amounts
  if (extractedAmount === null) {
    const amountPatterns = [
      /(?:total\s*amount\s*sent|amount\s*paid|total\s*amount|amount|sent)\s*[:\-]?\s*(?:php|p|₱)?\s*([\d,]+\.\d{2})/i,
      /(?:php|₱)\s*([\d,]+\.\d{2})/i,
      /\b([\d]{1,3}(?:,\d{3})+\.\d{2})\b/
    ];
    for (const regex of amountPatterns) {
      const match = cleanText.match(regex);
      if (match && match[1]) {
        extractedAmount = parseFloat(match[1].replace(/,/g, ""));
        break;
      }
    }
  }

  if (extractedAmount !== null && !isNaN(extractedAmount)) {
    amountPaidInput.value = extractedAmount.toFixed(2);
    if (!totalAmountInput.value) {
      totalAmountInput.value = extractedAmount.toFixed(2);
    }
    updateBalance();
  }

  const extractedRef = extractReferenceNumber(cleanText);
  if (extractedRef) {
    refInput.value = extractedRef;
  }

  const parsedDate = extractDateISO(cleanText);
  dateInput.value = parsedDate || "";
}

function extractDateISO(text) {
  const cleanText = String(text || "").replace(/\r/g, "");
  const months = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
  };

  const cleanOcrDigits = (str) =>
    String(str || "")
      .replace(/[Oo]/g, "0")
      .replace(/[lI|]/g, "1")
      .trim();

  const normalizeYear = (yr) => {
    const cleaned = cleanOcrDigits(yr);
    if (cleaned.length === 2) {
      const n = Number(cleaned);
      return n >= 70 ? `19${cleaned}` : `20${cleaned}`;
    }
    return cleaned;
  };

  const toISODate = (year, month, day) => {
    const y = Number(normalizeYear(year));
    const m = Number(cleanOcrDigits(month));
    const d = Number(cleanOcrDigits(day));
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };

  const scanSegmentForDate = (segment, allowNumericFallback = false) => {
    if (!segment) return null;
    const s = segment.replace(/\r/g, " ");

    // Month-name formats (MDY & DMY)
    const mdyText = s.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\.?\s+([0-9OlI|]{1,2})(?:st|nd|rd|th)?,?\s*['’]?\s*([0-9OlI|]{4})\b/i);
    if (mdyText) {
      const m = months[mdyText[1].toLowerCase().slice(0, 3)];
      const date = toISODate(mdyText[3], m, mdyText[2]);
      if (date) return date;
    }

    const dmyText = s.match(/\b([0-9OlI|]{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\.?,?\s*['’]?\s*([0-9OlI|]{4})\b/i);
    if (dmyText) {
      const m = months[dmyText[2].toLowerCase().slice(0, 3)];
      const date = toISODate(dmyText[3], m, dmyText[1]);
      if (date) return date;
    }

    // ISO format (YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD)
    const isoMatch = s.match(/\b([0-9OlI|]{4})[-\/.]([0-9OlI|]{1,2})[-\/.]([0-9OlI|]{1,2})\b/);
    if (isoMatch) {
      const date = toISODate(isoMatch[1], isoMatch[2], isoMatch[3]);
      if (date) return date;
    }

    // Numeric slash/dash dates (only on labeled date lines)
    if (allowNumericFallback) {
      const numericMatch = s.match(/\b([0-9OlI|]{1,2})[-\/.]([0-9OlI|]{1,2})[-\/.]([0-9OlI|]{2,4})\b/);
      if (numericMatch) {
        const first = Number(cleanOcrDigits(numericMatch[1]));
        const second = Number(cleanOcrDigits(numericMatch[2]));
        if (first > 12 && second <= 12) return toISODate(numericMatch[3], second, first);
        if (second > 12 && first <= 12) return toISODate(numericMatch[3], first, second);
        return toISODate(numericMatch[3], first, second);
      }
    }

    return null;
  };

  // 1. Labeled date lines
  const lines = cleanText.split("\n").map(l => l.trim()).filter(Boolean);
  const dateLabelRegex = /(?:payment\s*date|transaction\s*date|date\s*(?:&|and)?\s*time|date)\s*[:\-=#.]*\s*(.*)$/i;
  const pureDateLabelRegex = /^(?:payment\s*date|transaction\s*date|date\s*(?:&|and)?\s*time|date)\s*[:\-=#.]*$/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (pureDateLabelRegex.test(line) && lines[i + 1]) {
      const found = scanSegmentForDate(lines[i + 1], true);
      if (found) return found;
    }
    const match = line.match(dateLabelRegex);
    if (match) {
      const found =
        scanSegmentForDate(match[1], true) ||
        (lines[i + 1] ? scanSegmentForDate(lines[i + 1], true) : null);
      if (found) return found;
    }
  }

  // 2. Third fallback: whole-receipt scan (month-name with 4-digit year or ISO only)
  return scanSegmentForDate(cleanText, false);
}

async function loadPropertyTabs() {
  try {
    const res = await fetch(`${GAS_WEB_APP_URL}?action=getTabs`);
    const data = await res.json();
    if (data.status === "success" && Array.isArray(data.tabs) && data.tabs.length > 0) {
      const currentVal = propertySelect.value;
      propertySelect.innerHTML = `<option value="">Select Property...</option>`;
      data.tabs.forEach(tab => {
        const opt = document.createElement("option");
        opt.value = tab;
        opt.textContent = tab;
        propertySelect.appendChild(opt);
      });
      if (currentVal) propertySelect.value = currentVal;
      renderPropertyTabs();
    }
  } catch (err) {
    console.warn("Using default property tabs:", err);
  }
}

function renderPropertyTabs() {
  propertyTabs.replaceChildren();
  Array.from(propertySelect.options).filter(option => option.value).forEach(option => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = `property-tab rounded px-2.5 py-1 text-[10px] transition${option.value === propertySelect.value ? " active" : ""}`;
    tab.textContent = option.textContent;
    tab.setAttribute("aria-pressed", String(option.value === propertySelect.value));
    tab.addEventListener("click", () => {
      propertySelect.value = option.value;
      propertySelect.dispatchEvent(new Event("change"));
    });
    propertyTabs.appendChild(tab);
  });
}

renderPropertyTabs();

propertySelect.addEventListener("change", () => {
  renderPropertyTabs();
  if (propertySelect.value) {
    fetchLedgerRecords(propertySelect.value);
  } else {
    recordCount.textContent = "No property selected";
    ledgerFooter.textContent = "Waiting for a property selection";
  }
});

document.getElementById("refreshLedgerBtn").addEventListener("click", () => {
  if (propertySelect.value) {
    fetchLedgerRecords(propertySelect.value);
  }
});

ledgerSearch.addEventListener("input", filterLedgerRows);

function filterLedgerRows() {
  const query = ledgerSearch.value.trim().toLowerCase();
  const rows = Array.from(ledgerBody.querySelectorAll("tr")).filter(row => row.cells.length > 1);
  let visibleCount = 0;
  rows.forEach(row => {
    const matches = row.textContent.toLowerCase().includes(query);
    row.hidden = !matches;
    if (matches) visibleCount++;
  });
  if (rows.length) {
    ledgerFooter.textContent = query
      ? `Showing ${visibleCount} of ${rows.length} records`
      : `Showing ${rows.length} record${rows.length === 1 ? "" : "s"} for ${propertySelect.value}`;
  }
}

async function fetchLedgerRecords(property) {
  if (!GAS_WEB_APP_URL.startsWith("https://")) return;
  ledgerBody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-slate-400">Loading ${escapeHtml(property)} records...</td></tr>`;
  recordCount.textContent = "Loading records...";
  ledgerFooter.textContent = `Loading ${property} records from Google Sheets`;
  try {
    const res = await fetch(`${GAS_WEB_APP_URL}?action=getRecords&property=${encodeURIComponent(property)}`);
    const data = await res.json();
    if (data.status === "success") {
      renderLedger(data.records);
    } else {
      ledgerBody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-rose-500">${escapeHtml(data.message)}</td></tr>`;
      recordCount.textContent = "Unable to load records";
      ledgerFooter.textContent = "Google Sheets returned an error";
    }
  } catch (err) {
    ledgerBody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-rose-500">Failed to load records.</td></tr>`;
    recordCount.textContent = "Unable to load records";
    ledgerFooter.textContent = "Check your connection and try again";
  }
}

function renderCellDisplay(colKey, rawValue) {
  if (colKey === "orNumber") {
    return rawValue
      ? `<span class="font-mono font-semibold text-slate-800">${escapeHtml(rawValue)}</span>`
      : `<span class="text-slate-300 italic">Pending</span>`;
  }
  if (colKey === "dateOfPayment") {
    return escapeHtml(normalizeDateValue(rawValue) || "-");
  }
  if (colKey === "totalAmount" || colKey === "amountPaid" || colKey === "balance") {
    return formatPeso(rawValue);
  }
  return escapeHtml(rawValue || "-");
}

function applyBalanceStyle(td, balanceVal) {
  td.classList.remove("text-rose-600", "text-slate-500");
  td.classList.add(balanceVal > 0 ? "text-rose-600" : "text-slate-500");
}

function renderLedger(records) {
  const cleanedRecords = (records || []).filter(r => !isHeaderOrEmptyRecord(r));
  currentRecords = cleanedRecords.map(r => ({
    ...r,
    orNumber: String(r.orNumber || "").trim(),
    dateOfPayment: normalizeDateValue(r.dateOfPayment),
    totalAmount: parseMoney(r.totalAmount),
    amountPaid: parseMoney(r.amountPaid),
    balance: parseMoney(r.balance)
  }));

  if (currentRecords.length === 0) {
    ledgerBody.innerHTML = `<tr><td colspan="11" class="py-10 text-center text-slate-400">No valid records found in this property tab yet.</td></tr>`;
    recordCount.textContent = "0 payment records";
    ledgerFooter.textContent = `No records found for ${propertySelect.value}`;
    return;
  }

  ledgerBody.innerHTML = currentRecords.map((r, idx) => {
    const balanceVal = parseMoney(r.balance);
    return `
      <tr class="hover:bg-slate-50" data-row-idx="${idx}" data-row-index="${r.rowIndex ?? (idx + 2)}">
        <td class="editable-cell whitespace-nowrap px-3 py-2" data-col="orNumber">${renderCellDisplay("orNumber", r.orNumber)}</td>
        <td class="editable-cell px-3 py-2 font-medium text-slate-800" data-col="name">${renderCellDisplay("name", r.name)}</td>
        <td class="editable-cell px-3 py-2" data-col="unit">${renderCellDisplay("unit", r.unit)}</td>
        <td class="editable-cell whitespace-nowrap px-3 py-2" data-col="dateOfPayment">${renderCellDisplay("dateOfPayment", r.dateOfPayment)}</td>
        <td class="editable-cell whitespace-nowrap px-3 py-2" data-col="modeOfPayment">${renderCellDisplay("modeOfPayment", r.modeOfPayment)}</td>
        <td class="editable-cell whitespace-nowrap px-3 py-2 font-mono text-[11px] text-blue-700" data-col="referenceNumber">${renderCellDisplay("referenceNumber", r.referenceNumber)}</td>
        <td class="editable-cell px-3 py-2" data-col="purpose">${renderCellDisplay("purpose", r.purpose)}</td>
        <td class="editable-cell whitespace-nowrap px-3 py-2 text-right" data-col="totalAmount">${renderCellDisplay("totalAmount", r.totalAmount)}</td>
        <td class="editable-cell whitespace-nowrap px-3 py-2 text-right font-semibold text-emerald-700" data-col="amountPaid">${renderCellDisplay("amountPaid", r.amountPaid)}</td>
        <td class="whitespace-nowrap px-3 py-2 text-right font-semibold ${balanceVal > 0 ? 'text-rose-600' : 'text-slate-500'}" data-col="balance">${renderCellDisplay("balance", balanceVal)}</td>
        <td class="editable-cell px-3 py-2 text-slate-500" data-col="remarks">${renderCellDisplay("remarks", r.remarks)}</td>
      </tr>
    `;
  }).join("");

  recordCount.textContent = `${currentRecords.length} payment record${currentRecords.length === 1 ? "" : "s"}`;
  filterLedgerRows();
}

// Inline Cell Editing Handler
ledgerBody.addEventListener("click", (e) => {
  const td = e.target.closest("td.editable-cell");
  if (!td || td.classList.contains("editing") || td.classList.contains("saving")) return;

  const tr = td.closest("tr");
  const rowIdx = Number(tr.dataset.rowIdx);
  const colKey = td.dataset.col;
  const record = currentRecords[rowIdx];
  if (!record) return;

  const originalVal = record[colKey] ?? "";
  td.classList.add("editing");

  const input = document.createElement("input");
  input.className = "cell-editor";
  if (colKey === "totalAmount" || colKey === "amountPaid") {
    input.type = "number";
    input.step = "0.01";
    input.classList.add("text-right");
    input.value = parseMoney(originalVal).toFixed(2);
  } else if (colKey === "dateOfPayment") {
    input.type = "date";
    input.value = normalizeDateValue(originalVal);
  } else {
    input.type = "text";
    input.value = String(originalVal);
    if (colKey === "orNumber") {
      input.placeholder = "Enter OR #";
      input.classList.add("font-mono", "uppercase");
    }
  }

  td.innerHTML = "";
  td.appendChild(input);
  input.focus();
  if (input.select) input.select();

  let committed = false;

  const finishEdit = async (save) => {
    if (committed) return;
    committed = true;

    const rawInput = input.value;
    td.classList.remove("editing");

    if (!save) {
      td.innerHTML = renderCellDisplay(colKey, originalVal);
      return;
    }

    let nextVal = rawInput.trim();
    if (colKey === "name" || colKey === "unit" || colKey === "referenceNumber" || colKey === "orNumber") {
      nextVal = nextVal.toUpperCase();
    } else if (colKey === "totalAmount" || colKey === "amountPaid") {
      nextVal = parseMoney(nextVal);
    }

    if (String(nextVal) === String(originalVal)) {
      td.innerHTML = renderCellDisplay(colKey, originalVal);
      return;
    }

    record[colKey] = nextVal;
    if (colKey === "totalAmount" || colKey === "amountPaid") {
      const total = colKey === "totalAmount" ? nextVal : parseMoney(record.totalAmount);
      const paid = colKey === "amountPaid" ? nextVal : parseMoney(record.amountPaid);
      record.balance = Math.max(0, total - paid);
      const balTd = tr.querySelector('td[data-col="balance"]');
      if (balTd) {
        balTd.textContent = formatPeso(record.balance);
        applyBalanceStyle(balTd, record.balance);
      }
    }

    td.innerHTML = renderCellDisplay(colKey, nextVal);

    if (!propertySelect.value || !GAS_WEB_APP_URL.startsWith("https://")) {
      cellSaveStatus.textContent = "Updated locally";
      return;
    }

    td.classList.add("saving");
    cellSaveStatus.textContent = "Saving cell...";
    cellSaveStatus.className = "text-[10px] text-amber-600 font-medium";

    try {
      const res = await fetch(GAS_WEB_APP_URL, {
        method: "POST",
        body: JSON.stringify({
          action: "updateCell",
          property: propertySelect.value,
          rowIndex: Number(tr.dataset.rowIndex),
          colKey,
          value: nextVal
        })
      });
      const result = await res.json();
      if (result.status === "success") {
        if (result.value !== undefined) {
          record[colKey] = result.value;
          td.innerHTML = renderCellDisplay(colKey, result.value);
        }
        if (result.balance !== null && result.balance !== undefined) {
          record.balance = parseMoney(result.balance);
          const balTd = tr.querySelector('td[data-col="balance"]');
          if (balTd) {
            balTd.textContent = formatPeso(record.balance);
            applyBalanceStyle(balTd, record.balance);
          }
        }
        cellSaveStatus.textContent = "Saved to Sheet";
        cellSaveStatus.className = "text-[10px] text-emerald-600 font-medium";
      } else {
        cellSaveStatus.textContent = "Save failed";
        cellSaveStatus.className = "text-[10px] text-rose-600 font-medium";
      }
    } catch (err) {
      cellSaveStatus.textContent = "Sync error";
      cellSaveStatus.className = "text-[10px] text-rose-600 font-medium";
    } finally {
      td.classList.remove("saving");
    }
  };

  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      finishEdit(true);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      finishEdit(false);
    }
  });

  input.addEventListener("blur", () => {
    finishEdit(true);
  });
});

paymentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!GAS_WEB_APP_URL.startsWith("https://")) {
    showAlert("Please paste your deployed Google Apps Script Web App URL in the code first.", "error");
    return;
  }

  const submittedProperty = propertySelect.value;
  const payload = {
    property: submittedProperty,
    orNumber: "",
    name: nameInput.value,
    unit: unitInput.value,
    dateOfPayment: dateInput.value,
    modeOfPayment: modeInput.value,
    referenceNumber: refInput.value,
    purpose: purposeInput.value,
    totalAmount: totalAmountInput.value,
    amountPaid: amountPaidInput.value,
    remarks: remarksInput.value
  };

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span>Saving & Validating...</span>`;
  alertBox.classList.add("hidden");

  try {
    const res = await fetch(GAS_WEB_APP_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.status === "success") {
      clearFormFields(true);
      showAlert(`Saved! Remaining Balance: ₱${parseMoney(result.balance).toFixed(2)}`, "success");
      fetchLedgerRecords(submittedProperty);
    } else if (result.status === "duplicate") {
      showAlert(`Validation Blocked: ${result.message}`, "warning");
    } else {
      showAlert(`Error: ${result.message}`, "error");
    }
  } catch (err) {
    showAlert("Network error communicating with Google Apps Script.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Validate & Save Payment</span><svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;
  }
});

document.getElementById("resetFormBtn").addEventListener("click", () => {
  clearFormFields(false);
  alertBox.classList.add("hidden");
});

function showAlert(msg, type) {
  alertBox.textContent = msg;
  alertBox.classList.remove("hidden", "bg-emerald-50", "text-emerald-800", "border-emerald-200", "bg-amber-50", "text-amber-800", "border-amber-200", "bg-rose-50", "text-rose-800", "border-rose-200");
  alertBox.classList.add("border");
  if (type === "success") {
    alertBox.classList.add("bg-emerald-50", "text-emerald-800", "border-emerald-200");
  } else if (type === "warning") {
    alertBox.classList.add("bg-amber-50", "text-amber-800", "border-amber-200");
  } else {
    alertBox.classList.add("bg-rose-50", "text-rose-800", "border-rose-200");
  }
}