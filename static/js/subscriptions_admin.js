/**
 * CineSchedule Studio — Subscription Admin, JSON Editor & Payment Request QR Generator
 */

(() => {
  const adminShell = document.getElementById("adminShell");
  const authOverlay = document.getElementById("adminAuthOverlay");
  const authForm = document.getElementById("adminAuthForm");
  const authPassInput = document.getElementById("adminPasswordInput");
  const authError = document.getElementById("adminAuthError");
  const listEl = document.getElementById("cinemasSubList");
  const rawJsonEl = document.getElementById("rawJsonEditor");
  const jsonFeedbackEl = document.getElementById("jsonFeedback");
  const enforceBadge = document.getElementById("enforceBadge");
  const toastEl = document.getElementById("toast");

  const qrCinemaSelect = document.getElementById("qrCinemaSelect");
  const qrAmountInput = document.getElementById("qrAmountInput");
  const qrPlanLabelInput = document.getElementById("qrPlanLabelInput");
  const qrStatusSubInput = document.getElementById("qrStatusSubInput");
  const qrTextInput = document.getElementById("qrTextInput");
  const qrFooterNoteInput = document.getElementById("qrFooterNoteInput");
  const qrCanvas = document.getElementById("paymentCardCanvas");
  const qrCustomInput = document.getElementById("qrCustomImageInput");
  const qrCustomNameEl = document.getElementById("qrCustomImageName");
  const btnClearCustomQr = document.getElementById("btnClearCustomQr");
  const btnShareCard = document.getElementById("btnSharePaymentCard");

  let subscriptionsCache = [];
  let customQrImg = null;
  let lastQrKey = "";
  let lastQrMatrix = null;
  let renderTimer = null;

  if (btnShareCard && typeof navigator.canShare === "function") {
    btnShareCard.classList.remove("hidden");
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function showJsonFeedback(msg, isError = false) {
    if (!jsonFeedbackEl) return;
    jsonFeedbackEl.textContent = msg;
    jsonFeedbackEl.className = `feedback-msg ${isError ? "error" : "success"} mt-10`;
    jsonFeedbackEl.classList.remove("hidden");
  }

  function formatExpiry(isoStr) {
    if (!isoStr) return "Not set";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  async function mutateCinema(payload, msg) {
    const resp = await fetch("/api/subscription/admin/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok) {
      showToast(data.error || "Failed to update subscription");
      return;
    }
    subscriptionsCache = data.subscriptions || [];
    renderCinemaCards(subscriptionsCache);
    syncCinemaSelect(subscriptionsCache);
    if (data.rawJson) {
      rawJsonEl.value = JSON.stringify(data.rawJson, null, 2);
    }
    scheduleCardRender();
    showToast(msg || "Subscription updated");
  }

  function renderCinemaCards(items) {
    listEl.innerHTML = "";
    for (const item of items) {
      const card = document.createElement("div");
      card.className = "sub-admin-card";

      const top = document.createElement("div");
      top.className = "sub-admin-top";

      const titleWrap = document.createElement("div");
      const titleRow = document.createElement("div");
      titleRow.style.display = "flex";
      titleRow.style.alignItems = "center";
      titleRow.style.gap = "8px";

      const nameEl = document.createElement("strong");
      nameEl.textContent = item.cinemaName;
      const pill = document.createElement("span");
      pill.className = item.unlocked ? "cinema-pill-active" : "cinema-pill-locked";
      pill.textContent = item.unlocked
        ? `${item.isTrial ? "Trial • " : ""}${item.remainingDays}d left`
        : item.statusLabel;
      titleRow.append(nameEl, pill);
      if (item.isTrial) {
        const trialTag = document.createElement("span");
        trialTag.className = "sub-trial-badge";
        trialTag.textContent = `TRIAL (${item.trialDays || 15}d)`;
        titleRow.appendChild(trialTag);
      }

      const metaLine = document.createElement("div");
      metaLine.className = "muted small";
      metaLine.textContent = `ID: ${item.cinemaId} • Plan: ₹${item.amountInr || 999}/${item.planDays || 28}d • Expires: ${formatExpiry(item.expiresAt)}`;
      titleWrap.append(titleRow, metaLine);

      const flagsWrap = document.createElement("div");
      flagsWrap.style.display = "flex";
      flagsWrap.style.alignItems = "center";
      flagsWrap.style.gap = "12px";

      const trialToggleLabel = document.createElement("label");
      trialToggleLabel.className = "checkbox-label small";
      const trialCb = document.createElement("input");
      trialCb.type = "checkbox";
      trialCb.checked = Boolean(item.isTrial);
      trialCb.addEventListener("change", () => {
        mutateCinema(
          { cinemaId: item.cinemaId, isTrial: trialCb.checked },
          `${item.cinemaName}: trial mode ${trialCb.checked ? "ON" : "OFF"}`
        );
      });
      const trialText = document.createElement("span");
      trialText.textContent = "Trial Period";
      trialToggleLabel.append(trialCb, trialText);

      const toggleLabel = document.createElement("label");
      toggleLabel.className = "checkbox-label small";
      const toggleCb = document.createElement("input");
      toggleCb.type = "checkbox";
      toggleCb.checked = Boolean(item.enabled);
      toggleCb.addEventListener("change", () => {
        mutateCinema(
          { cinemaId: item.cinemaId, enabled: toggleCb.checked },
          `${item.cinemaName}: unlock flag ${toggleCb.checked ? "ON" : "OFF"}`
        );
      });
      const toggleText = document.createElement("span");
      toggleText.textContent = item.enabled ? "Unlocked" : "Locked";
      toggleLabel.append(toggleCb, toggleText);

      flagsWrap.append(trialToggleLabel, toggleLabel);
      top.append(titleWrap, flagsWrap);

      const controls = document.createElement("div");
      controls.className = "sub-admin-controls";

      const daysInput = document.createElement("input");
      daysInput.type = "number";
      daysInput.min = "0";
      daysInput.className = "input input-sm";
      daysInput.style.width = "76px";
      daysInput.value = String(item.remainingDays || 0);
      daysInput.title = "Set exact remaining days";

      const setDaysBtn = document.createElement("button");
      setDaysBtn.type = "button";
      setDaysBtn.className = "btn btn-primary btn-xs";
      setDaysBtn.textContent = "Set Days";
      setDaysBtn.addEventListener("click", () => {
        const d = Math.max(0, Number(daysInput.value) || 0);
        mutateCinema(
          { cinemaId: item.cinemaId, remainingDays: d },
          `${item.cinemaName}: set to ${d} day${d === 1 ? "" : "s"}`
        );
      });

      const add28Btn = document.createElement("button");
      add28Btn.type = "button";
      add28Btn.className = "btn btn-secondary btn-xs";
      add28Btn.textContent = `+${item.planDays || 28}d Paid`;
      add28Btn.addEventListener("click", () => {
        const pDays = Number(item.planDays) || 28;
        mutateCinema(
          { cinemaId: item.cinemaId, extendDays: pDays, isTrial: false, enabled: true },
          `${item.cinemaName}: extended +${pDays} days`
        );
      });

      const trialDaysInput = document.createElement("input");
      trialDaysInput.type = "number";
      trialDaysInput.min = "1";
      trialDaysInput.className = "input input-sm";
      trialDaysInput.style.width = "64px";
      trialDaysInput.value = String(item.trialDays || 15);
      trialDaysInput.title = "Trial days (default 15)";

      const startTrialBtn = document.createElement("button");
      startTrialBtn.type = "button";
      startTrialBtn.className = "btn btn-ghost btn-xs";
      startTrialBtn.textContent = "🎁 Start Trial";
      startTrialBtn.addEventListener("click", () => {
        const td = Math.max(1, Number(trialDaysInput.value) || 15);
        mutateCinema(
          { cinemaId: item.cinemaId, startTrial: true, trialDays: td },
          `${item.cinemaName}: started ${td}-day trial`
        );
      });

      const priceInput = document.createElement("input");
      priceInput.type = "number";
      priceInput.min = "1";
      priceInput.className = "input input-sm";
      priceInput.style.width = "76px";
      priceInput.value = String(item.amountInr || 999);
      priceInput.title = "Plan amount (INR)";

      const setPriceBtn = document.createElement("button");
      setPriceBtn.type = "button";
      setPriceBtn.className = "btn btn-ghost btn-xs";
      setPriceBtn.textContent = "Set ₹";
      setPriceBtn.addEventListener("click", () => {
        mutateCinema(
          { cinemaId: item.cinemaId, amountInr: Math.max(1, Number(priceInput.value) || 999) },
          `${item.cinemaName}: updated amount`
        );
      });

      const useQrBtn = document.createElement("button");
      useQrBtn.type = "button";
      useQrBtn.className = "btn btn-ghost btn-xs";
      useQrBtn.textContent = "QR Card →";
      useQrBtn.addEventListener("click", () => {
        qrCinemaSelect.value = item.cinemaId;
        qrAmountInput.value = String(item.amountInr || 999);
        qrPlanLabelInput.value = `${item.planDays || 28} Days Studio Subscription`;
        scheduleCardRender();
        showToast(`Loaded ${item.cinemaName} into QR Payment Request`);
      });

      controls.append(
        daysInput,
        setDaysBtn,
        add28Btn,
        trialDaysInput,
        startTrialBtn,
        priceInput,
        setPriceBtn,
        useQrBtn
      );
      card.append(top, controls);
      listEl.appendChild(card);
    }
  }

  function syncCinemaSelect(items) {
    const prev = qrCinemaSelect.value;
    qrCinemaSelect.innerHTML = "";
    for (const item of items) {
      const opt = document.createElement("option");
      opt.value = item.cinemaId;
      opt.textContent = `${item.cinemaName} (${item.remainingDays}d left)`;
      qrCinemaSelect.appendChild(opt);
    }
    if (prev && items.some((i) => i.cinemaId === prev)) {
      qrCinemaSelect.value = prev;
    } else if (items.length) {
      qrCinemaSelect.value = items[0].cinemaId;
      qrAmountInput.value = String(items[0].amountInr || 499);
    }
  }

  async function loadAllData() {
    const resp = await fetch("/api/subscription/admin/list", { cache: "no-store" });
    if (resp.status === 401 || resp.status === 403) {
      adminShell.classList.add("is-locked");
      authOverlay.classList.remove("hidden");
      return false;
    }
    const data = await resp.json();
    subscriptionsCache = data.subscriptions || [];
    if (enforceBadge) {
      enforceBadge.textContent = data.enforced ? "Enforced" : "Authority Ready";
    }
    renderCinemaCards(subscriptionsCache);
    syncCinemaSelect(subscriptionsCache);
    if (data.defaults) {
      if (data.defaults.upiVpa && !qrTextInput.value.trim()) {
        qrTextInput.value = data.defaults.upiVpa;
      }
      if (data.defaults.priceInr) {
        qrAmountInput.value = String(data.defaults.priceInr);
      }
      if (data.defaults.planDays) {
        qrPlanLabelInput.value = `${data.defaults.planDays} Days Studio Subscription`;
      }
    }
    if (data.rawJson) {
      rawJsonEl.value = JSON.stringify(data.rawJson, null, 2);
    }
    adminShell.classList.remove("is-locked");
    authOverlay.classList.add("hidden");
    scheduleCardRender();
    return true;
  }

  function buildQrPayloadString(rawText, cinemaName, amountInr) {
    const cleaned = (rawText || "").trim();
    if (!cleaned) {
      const safeName = cinemaName || "Cinema";
      return `CineSchedule Renewal | ${safeName} | INR ${amountInr}`;
    }
    // If user typed a UPI ID like name@okicici (no scheme, contains @, no whitespace), wrap as UPI payment URI
    if (cleaned.includes("@") && !cleaned.includes("://") && !/\s/.test(cleaned)) {
      const params = new URLSearchParams({
        pa: cleaned,
        pn: "CineSchedule Studio",
        am: Number(amountInr || 499).toFixed(2),
        cu: "INR",
        tn: `${cinemaName || "Cinema"} Monthly Renewal`,
      });
      return `upi://pay?${params.toString()}`;
    }
    return cleaned;
  }

  async function getQrMatrixForText(text) {
    if (text === lastQrKey && lastQrMatrix) return lastQrMatrix;
    const resp = await fetch(`/api/subscription/admin/qr?text=${encodeURIComponent(text)}`, { cache: "no-store" });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (Array.isArray(data.matrix)) {
      lastQrKey = text;
      lastQrMatrix = data.matrix;
      return lastQrMatrix;
    }
    return null;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function renderPaymentRequestCard() {
    if (!qrCanvas) return;
    const ctx = qrCanvas.getContext("2d");
    const W = 1080;
    const H = 1350;
    const activeCinema = subscriptionsCache.find((c) => c.cinemaId === qrCinemaSelect.value) || null;
    const cinemaName = activeCinema?.cinemaName || "Theater Client";
    const amountVal = Math.max(1, Number(qrAmountInput.value) || activeCinema?.amountInr || 999);
    const planLabel = (qrPlanLabelInput.value || "28 Days Studio Subscription").trim();
    const statusSub =
      (qrStatusSubInput.value || "").trim() ||
      (activeCinema
        ? activeCinema.unlocked
          ? `${activeCinema.isTrial ? "Trial: " : ""}${activeCinema.remainingDays} days remaining • Renew early`
          : "Access Expired / Renewal Required"
        : "28-Day Renewal Request");
    const rawQrInput = (qrTextInput.value || "").trim();
    const footerNote = (qrFooterNoteInput.value || "").trim();

    let qrMatrix = null;
    if (!customQrImg) {
      const qrPayload = buildQrPayloadString(rawQrInput, cinemaName, amountVal);
      qrMatrix = await getQrMatrixForText(qrPayload);
    }

    // Background radial gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#141a2e");
    bgGrad.addColorStop(0.55, "#0b0e17");
    bgGrad.addColorStop(1, "#070910");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle accent border frame
    ctx.save();
    roundRectPath(ctx, 42, 42, W - 84, H - 84, 34);
    ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(232, 184, 90, 0.36)";
    ctx.stroke();
    ctx.restore();

    // Header
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#e8b85a";
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("CINESCHEDULE STUDIO  •  PAYMENT REQUEST", W / 2, 92);

    ctx.fillStyle = "#ffffff";
    ctx.font = '800 58px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(cinemaName.toUpperCase(), W / 2, 142, W - 140);

    ctx.fillStyle = "#94a3b8";
    ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(statusSub, W / 2, 222, W - 140);

    // Amount & Plan badge
    const badgeW = 620;
    const badgeH = 128;
    const badgeX = (W - badgeW) / 2;
    const badgeY = 280;
    ctx.save();
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 24);
    ctx.fillStyle = "rgba(232, 184, 90, 0.14)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(232, 184, 90, 0.55)";
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = '800 54px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`₹ ${amountVal.toLocaleString("en-IN")}`, W / 2, badgeY + 20);
    ctx.fillStyle = "#e8b85a";
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(planLabel, W / 2, badgeY + 86, badgeW - 40);
    ctx.restore();

    // Crisp White QR Box
    const qrBoxSize = 580;
    const qrBoxX = (W - qrBoxSize) / 2;
    const qrBoxY = 452;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    roundRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 30);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    if (customQrImg) {
      const pad = 28;
      const inner = qrBoxSize - pad * 2;
      const ratio = Math.min(inner / customQrImg.width, inner / customQrImg.height);
      const dw = customQrImg.width * ratio;
      const dh = customQrImg.height * ratio;
      ctx.drawImage(
        customQrImg,
        qrBoxX + (qrBoxSize - dw) / 2,
        qrBoxY + (qrBoxSize - dh) / 2,
        dw,
        dh
      );
    } else if (qrMatrix && qrMatrix.length) {
      const mSize = qrMatrix.length;
      const quiet = 40;
      const modPx = Math.floor((qrBoxSize - quiet * 2) / mSize);
      const totalDraw = modPx * mSize;
      const startX = qrBoxX + Math.round((qrBoxSize - totalDraw) / 2);
      const startY = qrBoxY + Math.round((qrBoxSize - totalDraw) / 2);
      ctx.fillStyle = "#0b0e17";
      for (let r = 0; r < mSize; r += 1) {
        for (let c = 0; c < mSize; c += 1) {
          if (qrMatrix[r][c]) {
            ctx.fillRect(startX + c * modPx, startY + r * modPx, modPx, modPx);
          }
        }
      }
    }

    // UPI ID / Caption below QR
    let footY = qrBoxY + qrBoxSize + 44;
    if (rawQrInput) {
      ctx.fillStyle = "#f1f5f9";
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(rawQrInput, W / 2, footY, W - 160);
      footY += 48;
    }

    ctx.fillStyle = "#cbd5e1";
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(footerNote || "Scan with any UPI app to complete payment", W / 2, footY, W - 160);

    const todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    ctx.fillStyle = "#64748b";
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Generated on ${todayStr}`, W / 2, H - 108);
  }

  function scheduleCardRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderPaymentRequestCard();
    }, 90);
  }

  [qrCinemaSelect, qrAmountInput, qrPlanLabelInput, qrStatusSubInput, qrTextInput, qrFooterNoteInput].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", scheduleCardRender);
    el.addEventListener("change", () => {
      if (el === qrCinemaSelect) {
        const found = subscriptionsCache.find((c) => c.cinemaId === qrCinemaSelect.value);
        if (found) qrAmountInput.value = String(found.amountInr || 499);
      }
      scheduleCardRender();
    });
  });

  document.getElementById("btnUploadCustomQr")?.addEventListener("click", () => qrCustomInput.click());
  qrCustomInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        customQrImg = img;
        qrCustomNameEl.textContent = file.name;
        btnClearCustomQr.classList.remove("hidden");
        scheduleCardRender();
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
  btnClearCustomQr?.addEventListener("click", () => {
    customQrImg = null;
    qrCustomNameEl.textContent = "Auto-generated QR from text/UPI ID";
    btnClearCustomQr.classList.add("hidden");
    scheduleCardRender();
  });

  function saveBlobToDevice(blob, filename, mimeType) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64File === "function") {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const commaIdx = dataUrl.indexOf(",");
        const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        window.AndroidBridge.saveBase64File(filename, blob.type || mimeType, base64Data);
      };
      reader.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  document.getElementById("btnDownloadPaymentCard")?.addEventListener("click", async () => {
    await renderPaymentRequestCard();
    qrCanvas.toBlob((blob) => {
      if (!blob) return;
      const slug = (qrCinemaSelect.value || "cinema").replace(/[^a-z0-9-]+/gi, "-");
      const filename = `payment-request-${slug}.png`;
      saveBlobToDevice(blob, filename, "image/png");
      showToast(`Downloaded ${filename}`);
    }, "image/png");
  });

  btnShareCard?.addEventListener("click", async () => {
    await renderPaymentRequestCard();
    qrCanvas.toBlob(async (blob) => {
      if (!blob) return;
      const slug = (qrCinemaSelect.value || "cinema").replace(/[^a-z0-9-]+/gi, "-");
      const file = new File([blob], `payment-request-${slug}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Payment Request — ${slug}`,
        });
      }
    }, "image/png");
  });

  document.getElementById("btnReloadJson")?.addEventListener("click", async () => {
    const resp = await fetch("/api/subscription/admin/json", { cache: "no-store" });
    if (!resp.ok) {
      showJsonFeedback("Failed to reload subscriptions.json", true);
      return;
    }
    const data = await resp.json();
    rawJsonEl.value = JSON.stringify(data, null, 2);
    showJsonFeedback("Reloaded subscriptions.json from server.");
  });

  document.getElementById("btnDownloadJson")?.addEventListener("click", () => {
    const blob = new Blob([rawJsonEl.value], { type: "application/json" });
    saveBlobToDevice(blob, "subscriptions.json", "application/json");
    showToast("Downloaded subscriptions.json");
  });

  document.getElementById("btnSaveJson")?.addEventListener("click", async () => {
    let parsed;
    try {
      parsed = JSON.parse(rawJsonEl.value);
    } catch (err) {
      showJsonFeedback(`Invalid JSON syntax: ${err.message}`, true);
      return;
    }
    const resp = await fetch("/api/subscription/admin/json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: parsed }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      showJsonFeedback(data.error || "Could not save subscriptions.json", true);
      return;
    }
    subscriptionsCache = data.subscriptions || [];
    renderCinemaCards(subscriptionsCache);
    syncCinemaSelect(subscriptionsCache);
    if (data.rawJson) {
      rawJsonEl.value = JSON.stringify(data.rawJson, null, 2);
    }
    scheduleCardRender();
    showJsonFeedback("Saved subscriptions.json cleanly!");
    showToast("Saved subscriptions.json");
  });

  document.getElementById("btnAdminRefreshAll")?.addEventListener("click", loadAllData);

  authForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = authPassInput.value;
    if (!password) return;
    authError.classList.add("hidden");
    const resp = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok || data.scope !== "*") {
      authError.textContent = data.scope && data.scope !== "*"
        ? "Master APP_PASSWORD required for Subscription Admin."
        : data.error || "Incorrect password.";
      authError.classList.remove("hidden");
      return;
    }
    await loadAllData();
  });

  loadAllData();
})();
