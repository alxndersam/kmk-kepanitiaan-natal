const TOKEN_KEY = "kmk_admin_token";

const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const loginForm = document.getElementById("loginForm");
const adminPinInput = document.getElementById("adminPin");
const loginBtn = document.getElementById("loginBtn");
const loginFeedback = document.getElementById("loginFeedback");

const logoutBtn = document.getElementById("logoutBtn");
const searchInput = document.getElementById("searchInput");
const filterDivisi = document.getElementById("filterDivisi");
const filterDivisiFinal = document.getElementById("filterDivisiFinal");
const refreshBtn = document.getElementById("refreshBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const dashboardFeedback = document.getElementById("dashboardFeedback");
const splitColumns = document.getElementById("splitColumns");
const unassignedList = document.getElementById("unassignedList");
const assignedList = document.getElementById("assignedList");
const unassignedCount = document.getElementById("unassignedCount");
const assignedCount = document.getElementById("assignedCount");
const filteredCount = document.getElementById("filteredCount");

const statTotal = document.getElementById("statTotal");
const statBelum = document.getElementById("statBelum");
const statFinalAcara = document.getElementById("statFinalAcara");
const statFinalHPDD = document.getElementById("statFinalHPDD");
const statFinalTKP = document.getElementById("statFinalTKP");
const statFinalMDK = document.getElementById("statFinalMDK");

let searchTimer = null;

function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeWhatsApp(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return "62" + digits.slice(1);
  }
  if (digits.startsWith("8")) {
    return "62" + digits;
  }
  return digits;
}

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function showLoginFeedback(message) {
  if (!message) {
    loginFeedback.hidden = true;
    loginFeedback.textContent = "";
    return;
  }
  loginFeedback.textContent = message;
  loginFeedback.hidden = false;
}

function showDashboardFeedback(message, type = "error") {
  if (!message) {
    dashboardFeedback.hidden = true;
    dashboardFeedback.textContent = "";
    dashboardFeedback.className = "feedback";
    return;
  }
  dashboardFeedback.textContent = message;
  dashboardFeedback.className = `feedback ${type}`;
  dashboardFeedback.hidden = false;
}

function showLoginView(message = "") {
  loginView.hidden = false;
  dashboardView.hidden = true;
  showLoginFeedback(message);
  adminPinInput.focus();
}

function showDashboardView() {
  loginView.hidden = true;
  dashboardView.hidden = false;
  showLoginFeedback("");
}

function handleUnauthorized() {
  setToken("");
  showLoginView("Sesi berakhir atau PIN tidak valid. Silakan masuk kembali.");
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401 || response.status === 403) {
    handleUnauthorized();
    throw new Error("Unauthorized");
  }
  return response;
}

function renderStats(stats = {}, items = []) {
  const byFinal = stats.byFinalDivisi || {};

  statTotal.textContent = stats.total ?? items.length ?? 0;
  statBelum.textContent = byFinal.Belum ?? 0;
  statFinalAcara.textContent = byFinal.Acara ?? 0;
  statFinalHPDD.textContent = byFinal.HPDD ?? 0;
  statFinalTKP.textContent = byFinal.TKP ?? 0;
  statFinalMDK.textContent = byFinal.MDK ?? 0;
}

const FINAL_DIVISIONS = [
  { value: "", label: "Belum Dialokasikan" },
  { value: "Acara", label: "Acara" },
  { value: "HPDD", label: "HPDD" },
  { value: "TKP", label: "TKP" },
  { value: "MDK", label: "MDK" },
];

function renderRegistrantCard(item) {
  const id = escapeHtml(item.id);
  const divisiFinal = ["Acara", "HPDD", "TKP", "MDK"].includes(item.divisiFinal)
    ? item.divisiFinal
    : "";
  const alokasiBadgeClass = divisiFinal ? "alokasi-assigned" : "alokasi-unassigned";
  const alokasiBadgeText = divisiFinal
    ? `Alokasi BPH: ${divisiFinal}`
    : "Alokasi BPH: Belum Dialokasikan";

  const waNumber = normalizeWhatsApp(item.whatsapp);
  const waHref = waNumber ? `https://wa.me/${waNumber}` : "#";
  const waText = waNumber
    ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn-wa">💬 Chat WA</a>`
    : "";

  const divisi2Pill = item.divisi2
    ? `<span class="pill secondary">Pilihan 2: ${escapeHtml(item.divisi2)}</span>`
    : "";

  const bersedia =
    item.bersediaDipindah === "Ya" || item.bersediaDipindah === "Tidak"
      ? item.bersediaDipindah
      : "-";
  const bersediaClass = bersedia === "Ya" ? "relocate-yes" : "relocate-no";
  const bersediaPill = `<span class="pill ${bersediaClass}">Bersedia dipindah: ${escapeHtml(bersedia)}</span>`;

  const alasan2Html = item.alasan2
    ? `<div><strong>Alasan Divisi 2:</strong> ${escapeHtml(item.alasan2)}</div>`
    : "";

  const divisiFinalOptions = FINAL_DIVISIONS.map(
    (opt) =>
      `<option value="${opt.value}" ${opt.value === divisiFinal ? "selected" : ""}>${opt.label}</option>`
  ).join("");

  return `
    <article class="admin-card-item" data-id="${id}">
      <div class="admin-card-header">
        <div class="admin-card-title">
          <span class="registrant-name">${escapeHtml(item.nama)}</span>
          <span class="status-badge ${alokasiBadgeClass}">${escapeHtml(alokasiBadgeText)}</span>
        </div>
        <div class="admin-card-actions-top">
          ${waText}
          <button type="button" class="btn-delete" data-action="delete" data-id="${id}" data-nama="${escapeHtml(item.nama)}">
            Hapus
          </button>
        </div>
      </div>

      <div class="registrant-meta">
        NPM: <strong>${escapeHtml(item.npm)}</strong> •
        Kelas: ${escapeHtml(item.kelas)} •
        Angkatan: ${escapeHtml(item.angkatan)} •
        Jurusan: ${escapeHtml(item.jurusan)} •
        WA: ${escapeHtml(item.whatsapp)} •
        Daftar: ${escapeHtml(formatDate(item.createdAt))}
      </div>

      <div class="divisi-pills">
        <span class="pill">Pilihan 1: ${escapeHtml(item.divisi1)}</span>
        ${divisi2Pill}
        ${bersediaPill}
      </div>

      <div class="alasan-box">
        <div><strong>Alasan Divisi 1:</strong> ${escapeHtml(item.alasan1)}</div>
        ${alasan2Html}
      </div>

      <div class="admin-edit-row">
        <select class="card-divisi-final-select" aria-label="Alokasi Divisi BPH untuk ${escapeHtml(item.nama)}">
          ${divisiFinalOptions}
        </select>
        <input
          type="text"
          class="card-catatan-input"
          placeholder="Catatan pengurus (opsional)..."
          value="${escapeHtml(item.catatan || "")}"
          aria-label="Catatan pengurus untuk ${escapeHtml(item.nama)}"
        />
        <button type="button" class="btn-secondary" data-action="save" data-id="${id}">
          Simpan
        </button>
      </div>
      <div class="save-status-msg" hidden></div>
    </article>
  `;
}

function renderRegistrants(items) {
  filteredCount.textContent = `${items.length} ditampilkan`;

  const unassignedItems = items.filter((item) => !item.divisiFinal);
  const assignedItems = items.filter((item) => Boolean(item.divisiFinal));

  unassignedCount.textContent = `${unassignedItems.length} menunggu`;
  assignedCount.textContent = `${assignedItems.length} dialokasikan`;

  unassignedList.innerHTML = unassignedItems.length
    ? unassignedItems.map(renderRegistrantCard).join("")
    : '<div class="empty-state">Tidak ada pendaftar yang menunggu alokasi.</div>';

  assignedList.innerHTML = assignedItems.length
    ? assignedItems.map(renderRegistrantCard).join("")
    : '<div class="empty-state">Belum ada pendaftar yang dialokasikan.</div>';
}

async function loadRegistrations() {
  showDashboardFeedback("");
  const params = new URLSearchParams();
  const q = searchInput.value.trim();
  const divisi = filterDivisi.value;
  const divisiFinal = filterDivisiFinal.value;

  if (q) params.set("q", q);
  if (divisi) params.set("divisi", divisi);
  if (divisiFinal) params.set("divisiFinal", divisiFinal);

  const queryString = params.toString();
  const url = `/api/admin/registrations${queryString ? `?${queryString}` : ""}`;

  refreshBtn.disabled = true;
  refreshBtn.textContent = "Memuat...";

  try {
    const res = await apiFetch(url);
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Gagal memuat data pendaftar.");
    }
    const items = Array.isArray(data.items) ? data.items : [];
    renderStats(data.stats || {}, items);
    renderRegistrants(items);
  } catch (err) {
    if (err.message !== "Unauthorized") {
      showDashboardFeedback(err.message || "Terjadi kesalahan saat memuat data.");
    }
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh";
  }
}

async function handleLogin(event) {
  event.preventDefault();
  showLoginFeedback("");

  const pin = adminPinInput.value.trim();
  if (!pin) {
    showLoginFeedback("Masukkan PIN admin terlebih dahulu.");
    return;
  }

  loginBtn.disabled = true;
  loginBtn.textContent = "Memeriksa...";

  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.ok || !data.token) {
      showLoginFeedback(data.error || "PIN salah. Silakan coba lagi.");
      return;
    }

    setToken(data.token);
    adminPinInput.value = "";
    showDashboardView();
    await loadRegistrations();
  } catch {
    showLoginFeedback("Gagal terhubung ke server. Pastikan server berjalan.");
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Masuk ke Dashboard";
  }
}

async function handleSaveCard(cardEl, saveBtn) {
  const id = cardEl.dataset.id;
  const divisiFinalSelect = cardEl.querySelector(".card-divisi-final-select");
  const catatanInput = cardEl.querySelector(".card-catatan-input");
  const msgEl = cardEl.querySelector(".save-status-msg");

  const divisiFinal = divisiFinalSelect.value;
  const catatan = catatanInput.value.trim();

  saveBtn.disabled = true;
  saveBtn.textContent = "Menyimpan...";
  msgEl.hidden = true;
  msgEl.className = "save-status-msg";

  try {
    const res = await apiFetch(`/api/admin/registrations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ divisiFinal, catatan }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Gagal menyimpan perubahan.");
    }
    await loadRegistrations();
  } catch (err) {
    if (err.message !== "Unauthorized") {
      msgEl.textContent = err.message || "Gagal menyimpan.";
      msgEl.className = "save-status-msg error";
      msgEl.hidden = false;
    }
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Simpan";
  }
}

async function handleDeleteCard(id, nama) {
  const confirmed = confirm(`Yakin ingin menghapus data pendaftar "${nama}"?`);
  if (!confirmed) return;

  try {
    const res = await apiFetch(`/api/admin/registrations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Gagal menghapus pendaftar.");
    }
    showDashboardFeedback(`Data "${nama}" berhasil dihapus.`, "success");
    await loadRegistrations();
  } catch (err) {
    if (err.message !== "Unauthorized") {
      showDashboardFeedback(err.message || "Gagal menghapus pendaftar.");
    }
  }
}

async function handleExportCsv() {
  exportCsvBtn.disabled = true;
  exportCsvBtn.textContent = "Mengunduh...";
  showDashboardFeedback("");

  try {
    const res = await apiFetch("/api/admin/export.csv");
    if (!res.ok) {
      throw new Error("Gagal mengunduh file CSV.");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pendaftar-panitia-natal-kmk.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    if (err.message !== "Unauthorized") {
      showDashboardFeedback(err.message || "Gagal mengekspor CSV.");
    }
  } finally {
    exportCsvBtn.disabled = false;
    exportCsvBtn.textContent = "Export CSV";
  }
}

loginForm.addEventListener("submit", handleLogin);

logoutBtn.addEventListener("click", () => {
  setToken("");
  showLoginView("");
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadRegistrations, 250);
});

filterDivisi.addEventListener("change", loadRegistrations);
filterDivisiFinal.addEventListener("change", loadRegistrations);
refreshBtn.addEventListener("click", loadRegistrations);
exportCsvBtn.addEventListener("click", handleExportCsv);

splitColumns.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const cardEl = btn.closest(".admin-card-item");
  if (!cardEl) return;

  if (action === "save") {
    handleSaveCard(cardEl, btn);
  } else if (action === "delete") {
    handleDeleteCard(btn.dataset.id, btn.dataset.nama || "pendaftar");
  }
});

// Initial auth check on load
if (getToken()) {
  showDashboardView();
  loadRegistrations();
} else {
  showLoginView();
}
