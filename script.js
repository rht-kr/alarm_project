(() => {
  const STORAGE_KEY = "alarm_studio_list_v1";
  const PREFS_KEY = "alarm_studio_prefs_v1";
  const THEMES = [
    { id: "midnight", label: "Midnight" },
    { id: "ocean", label: "Ocean" },
    { id: "amber", label: "Amber" },
    { id: "aurora", label: "Aurora" },
    { id: "sunset", label: "Sunset" },
    { id: "forest", label: "Forest" },
    { id: "crimson", label: "Crimson" },
    { id: "cyberpunk", label: "Cyberpunk" },
    { id: "light", label: "Light" },
    { id: "lavender", label: "Lavender" },
  ];
  const TONE_LABELS = {
    chime: "Morning Chime",
    radar: "Radar Ping",
    beep: "Classic Beep",
    siren: "Loud Wake-Up Siren",
    pulse: "Digital Pulse",
    bell: "Gentle Bell",
    marimba: "Tropical Marimba",
    lofi: "Cozy Lo-Fi Chord",
    retro: "8-Bit Arcade",
    temple: "Temple Gong",
    custom: "Custom Audio",
  };

  const clockEl = document.getElementById("clock-display");
  const dateEl = document.getElementById("date-display");
  const nextAlarmEl = document.getElementById("next-alarm-display");
  const clockIconEl = document.getElementById("clock-icon");
  const formatBtn = document.getElementById("format-btn");
  const themeBtn = document.getElementById("theme-btn");
  const themeNameEl = document.getElementById("theme-name");
  const form = document.getElementById("alarm-form");
  const timeInput = document.getElementById("alarm-time");
  const labelInput = document.getElementById("alarm-label");
  const toneSelect = document.getElementById("alarm-tone");
  const customToneOption = document.getElementById("custom-tone-option");
  const customAudioInput = document.getElementById("custom-audio-input");
  const volumeSlider = document.getElementById("volume-slider");
  const volumeValueEl = document.getElementById("volume-value");
  const themePills = Array.from(document.querySelectorAll(".theme-pill"));
  const previewBtn = document.getElementById("preview-btn");
  const alarmsListEl = document.getElementById("alarms-list");
  const alarmCountEl = document.getElementById("alarm-count");
  const emptyAlarmsEl = document.getElementById("empty-alarms");
  const clearAllBtn = document.getElementById("clear-all-btn");
  const ringModal = document.getElementById("ring-modal");
  const ringTitleEl = document.getElementById("ring-title");
  const ringLabelEl = document.getElementById("ring-label");
  const snoozeBtn = document.getElementById("snooze-btn");
  const dismissBtn = document.getElementById("dismiss-btn");
  const toastEl = document.getElementById("toast");

  let audioCtx = null;
  let customAudioEl = null;
  let customAudioName = "";
  let ringInterval = null;
  let ringingAlarm = null;
  let lastTriggeredKey = "";
  let toastTimer = null;

  let prefs = loadPrefs();
  let alarms = loadAlarms();

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) return { theme: "midnight", is24h: false, volume: 80, ...JSON.parse(raw) };
    } catch {
      // Ignore storage error
    }
    return { theme: "midnight", is24h: false, volume: 80 };
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage error
    }
  }

  function loadAlarms() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveAlarms() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(alarms));
    } catch {
      // Ignore storage error
    }
  }

  function showToast(msg) {
    window.clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2200);
  }

  function applyPrefs() {
    const t = THEMES.find((x) => x.id === prefs.theme) || THEMES[0];
    document.body.dataset.theme = t.id;
    themeNameEl.textContent = t.label;
    formatBtn.textContent = prefs.is24h ? "24H" : "12H";
    if (volumeSlider) volumeSlider.value = String(prefs.volume);
    if (volumeValueEl) volumeValueEl.textContent = `${prefs.volume}%`;
    themePills.forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.theme === t.id);
    });
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function formatTime24(hhmm) {
    const [hStr, mStr] = hhmm.split(":");
    let h = Number(hStr);
    const m = Number(mStr);
    if (prefs.is24h) return `${pad(h)}:${pad(m)}`;
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${pad(h)}:${pad(m)} ${ampm}`;
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playToneOnce(tone) {
    const volScale = Math.max(0.1, (prefs.volume || 80) / 100);

    if (tone === "custom" && customAudioEl) {
      customAudioEl.currentTime = 0;
      customAudioEl.volume = Math.min(1, volScale);
      customAudioEl.play().catch(() => {});
      return;
    }

    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const beep = (freq, start, dur, type = "sine", vol = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * volScale), start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    if (tone === "beep") {
      beep(880, now, 0.16, "square", 0.09);
      beep(880, now + 0.24, 0.16, "square", 0.09);
    } else if (tone === "siren") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.9);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11 * volScale, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    } else if (tone === "radar") {
      [0, 0.14, 0.28, 0.42].forEach((offset) => beep(1174, now + offset, 0.08, "sine", 0.16));
    } else if (tone === "pulse") {
      beep(520, now, 0.12, "triangle", 0.15);
      beep(780, now + 0.14, 0.12, "triangle", 0.15);
      beep(1040, now + 0.28, 0.2, "triangle", 0.15);
    } else if (tone === "bell") {
      beep(660, now, 0.85, "sine", 0.17);
      beep(990, now + 0.04, 0.65, "sine", 0.07);
    } else if (tone === "marimba") {
      [523, 659, 587, 784, 659, 1046].forEach((f, i) => beep(f, now + i * 0.11, 0.18, "sine", 0.16));
    } else if (tone === "lofi") {
      [261.6, 329.6, 392.0, 493.9].forEach((f) => beep(f, now, 0.95, "triangle", 0.065));
      [293.7, 349.2, 440.0, 523.3].forEach((f) => beep(f, now + 0.55, 0.7, "triangle", 0.05));
    } else if (tone === "retro") {
      [523, 659, 784, 659, 1046].forEach((f, i) => beep(f, now + i * 0.09, 0.09, "square", 0.07));
    } else if (tone === "temple") {
      beep(196, now, 1.3, "sine", 0.2);
      beep(392, now, 1.0, "sine", 0.08);
      beep(588, now + 0.02, 0.7, "triangle", 0.04);
    } else {
      // Morning Chime
      [523, 659, 784, 1046].forEach((f, i) => beep(f, now + i * 0.14, 0.35, "triangle", 0.12));
    }
  }

  function startRinging(alarm) {
    ringingAlarm = alarm;
    ringTitleEl.textContent = formatTime24(alarm.time);
    ringLabelEl.textContent = alarm.label || "Alarm";
    ringModal.hidden = false;
    clockIconEl.classList.add("is-ringing");

    playToneOnce(alarm.tone);
    window.clearInterval(ringInterval);
    ringInterval = window.setInterval(() => playToneOnce(alarm.tone), 1400);
  }

  function stopRinging() {
    window.clearInterval(ringInterval);
    ringInterval = null;
    ringingAlarm = null;
    if (customAudioEl) {
      customAudioEl.pause();
      customAudioEl.currentTime = 0;
    }
    ringModal.hidden = true;
    clockIconEl.classList.remove("is-ringing");
  }

  function msUntilTime(hhmm) {
    const now = new Date();
    const [h, m] = hhmm.split(":").map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime() - now.getTime();
  }

  function formatCountdown(ms) {
    const totalMins = Math.ceil(ms / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs === 0) return `in ${mins} min`;
    if (mins === 0) return `in ${hrs}h`;
    return `in ${hrs}h ${mins}m`;
  }

  function updateNextAlarmText() {
    const active = alarms.filter((a) => a.enabled);
    if (!active.length) {
      nextAlarmEl.textContent = "No active alarm set";
      return;
    }
    let soonest = active[0];
    let minMs = msUntilTime(active[0].time);
    active.slice(1).forEach((a) => {
      const d = msUntilTime(a.time);
      if (d < minMs) {
        minMs = d;
        soonest = a;
      }
    });
    nextAlarmEl.textContent = `Next alarm: ${formatTime24(soonest.time)} (${formatCountdown(minMs)})`;
  }

  function renderAlarms() {
    alarmCountEl.textContent = String(alarms.length);
    clearAllBtn.hidden = alarms.length === 0;
    if (!alarms.length) {
      alarmsListEl.innerHTML = "";
      emptyAlarmsEl.hidden = false;
      updateNextAlarmText();
      return;
    }
    emptyAlarmsEl.hidden = true;
    const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));
    alarmsListEl.innerHTML = sorted
      .map(
        (alarm) => `
      <li class="alarm-item${alarm.enabled ? "" : " is-off"}">
        <div class="alarm-item__info">
          <strong class="alarm-item__time">${formatTime24(alarm.time)}</strong>
          <span class="alarm-item__meta">
            ${(alarm.label || "Alarm").replace(/</g, "&lt;")} · ${TONE_LABELS[alarm.tone] || "Morning Chime"}
          </span>
        </div>
        <div class="alarm-item__controls">
          <label class="switch" aria-label="Toggle alarm ${formatTime24(alarm.time)}">
            <input type="checkbox" data-toggle="${alarm.id}" ${alarm.enabled ? "checked" : ""} />
            <span class="slider"></span>
          </label>
          <button type="button" class="del-btn" data-delete="${alarm.id}" aria-label="Delete alarm">×</button>
        </div>
      </li>`
      )
      .join("");
    updateNextAlarmText();
  }

  function addAlarm(time, label, tone) {
    const newAlarm = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      time,
      label: label.trim() || "Alarm",
      tone: tone || "chime",
      enabled: true,
    };
    alarms.push(newAlarm);
    saveAlarms();
    renderAlarms();
    showToast(`Alarm set for ${formatTime24(time)}`);
  }

  function updateClock() {
    const now = new Date();
    const h24 = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();

    dateEl.textContent = now.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    if (prefs.is24h) {
      clockEl.textContent = `${pad(h24)}:${pad(m)}:${pad(s)}`;
    } else {
      const ampm = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 || 12;
      clockEl.textContent = `${pad(h12)}:${pad(m)}:${pad(s)} ${ampm}`;
    }

    const currentHHMM = `${pad(h24)}:${pad(m)}`;
    const triggerKey = `${now.toDateString()}-${currentHHMM}`;
    if (s === 0 && triggerKey !== lastTriggeredKey && !ringingAlarm) {
      const match = alarms.find((a) => a.enabled && a.time === currentHHMM);
      if (match) {
        lastTriggeredKey = triggerKey;
        startRinging(match);
      }
    }
    if (s === 0) updateNextAlarmText();
  }

  // Events
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!timeInput.value) return;
    ensureAudio();
    addAlarm(timeInput.value, labelInput.value, toneSelect.value);
    labelInput.value = "";
  });

  previewBtn.addEventListener("click", () => {
    ensureAudio();
    playToneOnce(toneSelect.value);
    const label = toneSelect.value === "custom" && customAudioName ? customAudioName : TONE_LABELS[toneSelect.value];
    showToast(`Playing: ${label}`);
  });

  volumeSlider?.addEventListener("input", () => {
    prefs.volume = Number(volumeSlider.value);
    volumeValueEl.textContent = `${prefs.volume}%`;
    savePrefs();
  });

  customAudioInput?.addEventListener("change", () => {
    const file = customAudioInput.files?.[0];
    if (!file) return;
    if (customAudioEl) {
      customAudioEl.pause();
      URL.revokeObjectURL(customAudioEl.src);
    }
    const url = URL.createObjectURL(file);
    customAudioEl = new Audio(url);
    customAudioName = file.name;
    customToneOption.hidden = false;
    customToneOption.textContent = `Custom: ${file.name.slice(0, 22)}`;
    toneSelect.value = "custom";
    showToast(`Loaded ringtone: ${file.name}`);
  });

  themePills.forEach((pill) => {
    pill.addEventListener("click", () => {
      prefs.theme = pill.dataset.theme;
      applyPrefs();
      savePrefs();
      showToast(`Theme: ${pill.textContent}`);
    });
  });

  document.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      ensureAudio();
      if (chip.dataset.fixed) {
        timeInput.value = chip.dataset.fixed;
        addAlarm(chip.dataset.fixed, "Morning Alarm", toneSelect.value);
        return;
      }
      const mins = Number(chip.dataset.addMins);
      const target = new Date(Date.now() + mins * 60000);
      const hhmm = `${pad(target.getHours())}:${pad(target.getMinutes())}`;
      timeInput.value = hhmm;
      addAlarm(hhmm, `${mins}-Min Reminder`, toneSelect.value);
    });
  });

  alarmsListEl.addEventListener("change", (event) => {
    const id = event.target.dataset.toggle;
    if (!id) return;
    alarms = alarms.map((a) => (a.id === id ? { ...a, enabled: event.target.checked } : a));
    saveAlarms();
    renderAlarms();
  });

  alarmsListEl.addEventListener("click", (event) => {
    const delBtn = event.target.closest("[data-delete]");
    if (!delBtn) return;
    alarms = alarms.filter((a) => a.id !== delBtn.dataset.delete);
    saveAlarms();
    renderAlarms();
    showToast("Alarm deleted");
  });

  clearAllBtn.addEventListener("click", () => {
    alarms = [];
    saveAlarms();
    renderAlarms();
    showToast("All alarms cleared");
  });

  snoozeBtn.addEventListener("click", () => {
    const tone = ringingAlarm?.tone || "chime";
    const label = ringingAlarm?.label || "Alarm";
    stopRinging();
    const target = new Date(Date.now() + 5 * 60000);
    const hhmm = `${pad(target.getHours())}:${pad(target.getMinutes())}`;
    addAlarm(hhmm, `${label} (Snoozed)`, tone);
  });

  dismissBtn.addEventListener("click", () => {
    if (ringingAlarm) {
      alarms = alarms.map((a) => (a.id === ringingAlarm.id ? { ...a, enabled: false } : a));
      saveAlarms();
      renderAlarms();
    }
    stopRinging();
    showToast("Alarm stopped");
  });

  formatBtn.addEventListener("click", () => {
    prefs.is24h = !prefs.is24h;
    applyPrefs();
    savePrefs();
    renderAlarms();
    updateClock();
  });

  themeBtn.addEventListener("click", () => {
    const idx = THEMES.findIndex((t) => t.id === prefs.theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    prefs.theme = next.id;
    applyPrefs();
    savePrefs();
    showToast(`Theme: ${next.label}`);
  });

  // Set sensible default time input to next minute
  const def = new Date(Date.now() + 60000);
  timeInput.value = `${pad(def.getHours())}:${pad(def.getMinutes())}`;

  applyPrefs();
  renderAlarms();
  updateClock();
  window.setInterval(updateClock, 1000);
})();
