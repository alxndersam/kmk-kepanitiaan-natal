const form = document.getElementById("registrationForm");
const submitBtn = document.getElementById("submitBtn");
const feedbackEl = document.getElementById("formFeedback");
const confirmationBox = document.getElementById("confirmationBox");
const confirmationSummary = document.getElementById("confirmationSummary");
const resetFormBtn = document.getElementById("resetFormBtn");

const totalBadgeEl = document.getElementById("totalBadge");
const statAcaraEl = document.getElementById("statAcara");
const statHPDDEl = document.getElementById("statHPDD");
const statTKPEl = document.getElementById("statTKP");
const statMDKEl = document.getElementById("statMDK");
const statsStatusEl = document.getElementById("statsStatus");

function showFeedback(message, type) {
  feedbackEl.textContent = message;
  feedbackEl.className = `feedback ${type}`;
  feedbackEl.hidden = false;
}

function hideFeedback() {
  feedbackEl.hidden = true;
  feedbackEl.textContent = "";
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text ?? "");
  return div.innerHTML;
}

function normalizePhoneDigits(raw) {
  return raw.replace(/[\s\-()+]/g, "");
}

async function fetchStats() {
  try {
    const res = await fetch("/api/stats", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error("Invalid stats response");

    const total = Number(data.total ?? 0);
    const byDivisi = data.byDivisi || {};

    totalBadgeEl.textContent = `${total} pendaftar`;
    statAcaraEl.textContent = byDivisi.Acara ?? 0;
    statHPDDEl.textContent = byDivisi.HPDD ?? 0;
    statTKPEl.textContent = byDivisi.TKP ?? 0;
    statMDKEl.textContent = byDivisi.MDK ?? 0;
    statsStatusEl.hidden = true;
  } catch {
    statsStatusEl.textContent = "Statistik live belum dapat dimuat saat ini.";
    statsStatusEl.hidden = false;
  }
}

function renderConfirmation(reg) {
  const rows = [
    ["Nama", reg.nama],
    ["NPM", reg.npm],
    ["Kelas / Angkatan", `${reg.kelas} (${reg.angkatan})`],
    ["Jurusan", reg.jurusan],
    ["No. WhatsApp", reg.whatsapp],
    ["Divisi 1", reg.divisi1],
    ...(reg.divisi2 ? [["Divisi 2", reg.divisi2]] : []),
    ["Status", reg.status || "Pending"],
  ];

  confirmationSummary.innerHTML = rows
    .map(
      ([label, value]) => `
      <div class="summary-row">
        <span class="summary-label">${escapeHtml(label)}</span>
        <span class="summary-value">${escapeHtml(value)}</span>
      </div>
    `
    )
    .join("");

  form.hidden = true;
  confirmationBox.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideFeedback();

  const payload = {
    nama: form.nama.value.trim(),
    npm: form.npm.value.trim(),
    kelas: form.kelas.value.trim().toUpperCase(),
    angkatan: form.angkatan.value.trim(),
    jurusan: form.jurusan.value.trim(),
    whatsapp: form.whatsapp.value.trim(),
    divisi1: form.divisi1.value,
    divisi2: form.divisi2.value,
    alasan1: form.alasan1.value.trim(),
    alasan2: form.alasan2.value.trim(),
  };

  if (
    !payload.nama ||
    !payload.npm ||
    !payload.kelas ||
    !payload.angkatan ||
    !payload.jurusan ||
    !payload.whatsapp ||
    !payload.divisi1 ||
    !payload.alasan1
  ) {
    showFeedback("Mohon lengkapi semua kolom wajib bertanda * dulu ya.", "error");
    return;
  }

  if (!/^\d{8,12}$/.test(payload.npm)) {
    showFeedback("NPM harus terdiri dari 8 sampai 12 digit angka.", "error");
    return;
  }

  const angkatanNum = Number(payload.angkatan);
  if (!Number.isInteger(angkatanNum) || angkatanNum < 2018 || angkatanNum > 2030) {
    showFeedback("Angkatan harus berupa tahun antara 2018 sampai 2030.", "error");
    return;
  }

  const waDigits = normalizePhoneDigits(payload.whatsapp);
  if (!/^\d{10,15}$/.test(waDigits)) {
    showFeedback("No. WhatsApp harus berisi 10 sampai 15 digit angka yang valid.", "error");
    return;
  }

  if (payload.divisi2 && payload.divisi1 === payload.divisi2) {
    showFeedback("Pilihan Divisi 1 dan Divisi 2 harus berbeda.", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Mengirim Pendaftaran...";

  try {
    const res = await fetch("/api/registrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 409) {
      showFeedback(
        data.error || data.message || "NPM ini sudah terdaftar. Hubungi pengurus jika perlu perubahan data.",
        "error"
      );
      return;
    }

    if (res.status === 400) {
      showFeedback(
        data.error || data.message || "Data pendaftaran tidak valid. Periksa kembali isian formulir.",
        "error"
      );
      return;
    }

    if (!res.ok || !data.ok) {
      showFeedback(
        data.error || data.message || "Gagal mengirim pendaftaran. Silakan coba lagi.",
        "error"
      );
      return;
    }

    renderConfirmation(data.registration || payload);
    fetchStats();
  } catch {
    showFeedback("Tidak dapat terhubung ke server. Pastikan server sedang berjalan.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Kirim Pendaftaran";
  }
});

resetFormBtn.addEventListener("click", () => {
  form.reset();
  hideFeedback();
  confirmationBox.hidden = true;
  form.hidden = false;
  form.nama.focus();
});

fetchStats();
