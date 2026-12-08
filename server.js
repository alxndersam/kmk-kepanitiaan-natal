import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnv(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || "kmk2026";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "registrants.json");

const DIVISIONS = ["Acara", "HPDD", "TKP", "MDK"];
const STATUSES = ["Pending", "Diterima", "Cadangan", "Ditolak"];

const STATIC_ROUTES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/admin": { file: "admin.html", type: "text/html; charset=utf-8" },
  "/admin/": { file: "admin.html", type: "text/html; charset=utf-8" },
  "/admin.html": { file: "admin.html", type: "text/html; charset=utf-8" },
  "/style.css": { file: "style.css", type: "text/css; charset=utf-8" },
  "/app.js": { file: "app.js", type: "application/javascript; charset=utf-8" },
  "/admin.js": { file: "admin.js", type: "application/javascript; charset=utf-8" }
};

const adminTokens = new Map();

function ensureDataFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    writeRegistrants([]);
  }
}

function readRegistrants() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRegistrants(registrants) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.join(
    DATA_DIR,
    `registrants.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`
  );
  fs.writeFileSync(tmpFile, JSON.stringify(registrants, null, 2), "utf8");
  fs.renameSync(tmpFile, DATA_FILE);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error("Payload terlalu besar."), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const data = JSON.parse(raw);
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          reject(Object.assign(new Error("Body JSON harus berupa objek."), { statusCode: 400 }));
          return;
        }
        resolve(data);
      } catch {
        reject(Object.assign(new Error("Format JSON tidak valid."), { statusCode: 400 }));
      }
    });
    req.on("error", (err) => reject(err));
  });
}

function computeStats(registrants) {
  const byDivisi = { Acara: 0, HPDD: 0, TKP: 0, MDK: 0 };
  const byStatus = { Pending: 0, Diterima: 0, Cadangan: 0, Ditolak: 0 };
  const byFinalDivisi = { Belum: 0, Acara: 0, HPDD: 0, TKP: 0, MDK: 0 };

  for (const item of registrants) {
    if (Object.hasOwn(byDivisi, item.divisi1)) {
      byDivisi[item.divisi1] += 1;
    }
    const status = Object.hasOwn(byStatus, item.status) ? item.status : "Pending";
    byStatus[status] += 1;
    if (DIVISIONS.includes(item.divisiFinal)) {
      byFinalDivisi[item.divisiFinal] += 1;
    } else {
      byFinalDivisi.Belum += 1;
    }
  }

  return {
    total: registrants.length,
    byDivisi,
    byStatus,
    byFinalDivisi
  };
}

function normalizeWhatsapp(value) {
  return String(value ?? "").replace(/[\s\-().+]/g, "");
}

function validateRegistration(body) {
  const nama = String(body.nama ?? "").trim();
  const npm = String(body.npm ?? "").trim();
  const kelas = String(body.kelas ?? "").trim();
  const angkatanNum = Number(body.angkatan);
  const jurusan = String(body.jurusan ?? "").trim();
  const whatsapp = normalizeWhatsapp(body.whatsapp);
  const divisi1 = String(body.divisi1 ?? "").trim();
  const divisi2 = String(body.divisi2 ?? "").trim();
  const alasan1 = String(body.alasan1 ?? "").trim();
  const alasan2 = String(body.alasan2 ?? "").trim();
  const bersediaDipindah = String(body.bersediaDipindah ?? "").trim();

  if (!nama) return { error: "Nama lengkap wajib diisi." };
  if (!/^\d{8,12}$/.test(npm)) {
    return { error: "NPM harus terdiri dari 8-12 digit angka." };
  }
  if (!kelas) return { error: "Kelas wajib diisi." };
  if (!Number.isInteger(angkatanNum) || angkatanNum < 2018 || angkatanNum > 2030) {
    return { error: "Angkatan harus berupa tahun antara 2018 hingga 2030." };
  }
  if (!jurusan) return { error: "Jurusan wajib diisi." };
  if (!/^\d{10,15}$/.test(whatsapp)) {
    return { error: "Nomor WhatsApp harus terdiri dari 10-15 digit angka." };
  }
  if (!DIVISIONS.includes(divisi1)) {
    return { error: "Pilihan Divisi 1 tidak valid." };
  }
  if (divisi2) {
    if (!DIVISIONS.includes(divisi2)) {
      return { error: "Pilihan Divisi 2 tidak valid." };
    }
    if (divisi2 === divisi1) {
      return { error: "Pilihan Divisi 2 harus berbeda dari Divisi 1." };
    }
  }
  if (!alasan1) return { error: "Alasan masuk Divisi 1 wajib diisi." };
  if (bersediaDipindah !== "Ya" && bersediaDipindah !== "Tidak") {
    return { error: 'Pilihan kesediaan dipindah divisi harus "Ya" atau "Tidak".' };
  }

  return {
    data: {
      nama,
      npm,
      kelas,
      angkatan: angkatanNum,
      jurusan,
      whatsapp,
      divisi1,
      divisi2,
      alasan1,
      alasan2,
      bersediaDipindah
    }
  };
}

function isAdminAuthorized(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && adminTokens.has(token)) {
      return true;
    }
  }
  const pinHeader = req.headers["x-admin-pin"];
  if (typeof pinHeader === "string" && pinHeader === ADMIN_PIN) {
    return true;
  }
  return false;
}

function filterRegistrants(registrants, searchParams) {
  const divisi = (searchParams.get("divisi") ?? "").trim();
  const divisiFinal = (searchParams.get("divisiFinal") ?? "").trim();
  const status = (searchParams.get("status") ?? "").trim();
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  return registrants
    .filter((item) => {
      if (divisi && divisi !== "all") {
        if (item.divisi1 !== divisi && item.divisi2 !== divisi) return false;
      }
      if (divisiFinal && divisiFinal !== "all") {
        const currentFinal = item.divisiFinal || "";
        if (divisiFinal === "UNASSIGNED") {
          if (currentFinal !== "") return false;
        } else if (currentFinal !== divisiFinal) {
          return false;
        }
      }
      if (status && status !== "all") {
        if (item.status !== status) return false;
      }
      if (q) {
        const haystack = [item.nama, item.npm, item.kelas, item.jurusan, item.whatsapp]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(registrants) {
  const headers = [
    "ID",
    "Nama",
    "NPM",
    "Kelas",
    "Angkatan",
    "Jurusan",
    "WhatsApp",
    "Divisi 1",
    "Alasan 1",
    "Divisi 2",
    "Alasan 2",
    "Bersedia Dipindah",
    "Alokasi Divisi",
    "Status",
    "Catatan",
    "Dibuat",
    "Diperbarui"
  ];
  const rows = [headers.map(escapeCsvCell).join(",")];
  for (const r of registrants) {
    rows.push(
      [
        r.id,
        r.nama,
        r.npm,
        r.kelas,
        r.angkatan,
        r.jurusan,
        r.whatsapp,
        r.divisi1,
        r.alasan1,
        r.divisi2 || "",
        r.alasan2 || "",
        r.bersediaDipindah || "-",
        r.divisiFinal || "Belum Dialokasikan",
        r.status,
        r.catatan || "",
        r.createdAt,
        r.updatedAt
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return "\uFEFF" + rows.join("\r\n");
}

function serveStatic(res, routeInfo) {
  const filePath = path.join(__dirname, routeInfo.file);
  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { ok: false, error: "File tidak ditemukan." });
    return;
  }
  const content = fs.readFileSync(filePath);
  res.writeHead(200, {
    "Content-Type": routeInfo.type,
    "Cache-Control": "no-cache"
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const method = req.method || "GET";

    if (method === "GET" && Object.hasOwn(STATIC_ROUTES, pathname)) {
      serveStatic(res, STATIC_ROUTES[pathname]);
      return;
    }

    if (method === "GET" && pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === "GET" && pathname === "/api/stats") {
      const registrants = readRegistrants();
      sendJson(res, 200, { ok: true, ...computeStats(registrants) });
      return;
    }

    if (method === "POST" && pathname === "/api/registrations") {
      const body = await readJsonBody(req);
      const result = validateRegistration(body);
      if (result.error) {
        sendJson(res, 400, { ok: false, error: result.error });
        return;
      }

      const registrants = readRegistrants();
      const duplicate = registrants.some((item) => item.npm === result.data.npm);
      if (duplicate) {
        sendJson(res, 409, {
          ok: false,
          error: `NPM ${result.data.npm} sudah terdaftar sebelumnya.`
        });
        return;
      }

      const now = new Date().toISOString();
      const registration = {
        id: crypto.randomUUID(),
        ...result.data,
        divisiFinal: "",
        status: "Pending",
        catatan: "",
        createdAt: now,
        updatedAt: now
      };

      registrants.push(registration);
      writeRegistrants(registrants);
      sendJson(res, 201, { ok: true, registration });
      return;
    }

    if (method === "POST" && pathname === "/api/admin/login") {
      const body = await readJsonBody(req);
      const pin = String(body.pin ?? "");
      if (!pin || pin !== ADMIN_PIN) {
        sendJson(res, 401, { ok: false, error: "PIN admin salah." });
        return;
      }
      const token = crypto.randomBytes(32).toString("hex");
      adminTokens.set(token, Date.now());
      sendJson(res, 200, { ok: true, token });
      return;
    }

    if (pathname.startsWith("/api/admin/")) {
      if (!isAdminAuthorized(req)) {
        sendJson(res, 401, { ok: false, error: "Sesi admin tidak valid atau sudah berakhir." });
        return;
      }

      if (method === "GET" && pathname === "/api/admin/registrations") {
        const all = readRegistrants();
        const items = filterRegistrants(all, url.searchParams);
        sendJson(res, 200, {
          ok: true,
          items,
          stats: computeStats(all)
        });
        return;
      }

      if (method === "GET" && pathname === "/api/admin/export.csv") {
        const all = readRegistrants();
        const items = filterRegistrants(all, url.searchParams);
        const csv = buildCsv(items);
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="pendaftar-panitia-natal-kmk.csv"',
          "Cache-Control": "no-store"
        });
        res.end(csv);
        return;
      }

      const idMatch = pathname.match(/^\/api\/admin\/registrations\/([^/]+)$/);
      if (idMatch) {
        const id = decodeURIComponent(idMatch[1]);
        const registrants = readRegistrants();
        const index = registrants.findIndex((item) => item.id === id);

        if (index === -1) {
          sendJson(res, 404, { ok: false, error: "Data pendaftar tidak ditemukan." });
          return;
        }

        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const current = registrants[index];
          let nextStatus = current.status;
          let nextDivisiFinal = current.divisiFinal ?? "";
          let nextCatatan = current.catatan ?? "";

          if (body.status !== undefined) {
            const status = String(body.status).trim();
            if (!STATUSES.includes(status)) {
              sendJson(res, 400, {
                ok: false,
                error: "Status harus salah satu dari: Pending, Diterima, Cadangan, Ditolak."
              });
              return;
            }
            nextStatus = status;
          }

          if (body.divisiFinal !== undefined) {
            const divisiFinal = String(body.divisiFinal ?? "").trim();
            if (divisiFinal !== "" && !DIVISIONS.includes(divisiFinal)) {
              sendJson(res, 400, {
                ok: false,
                error: "Alokasi divisi harus salah satu dari: Acara, HPDD, TKP, MDK, atau kosong."
              });
              return;
            }
            nextDivisiFinal = divisiFinal;
          }

          if (body.catatan !== undefined) {
            nextCatatan = String(body.catatan ?? "").trim();
          }

          const updated = {
            ...current,
            status: nextStatus,
            divisiFinal: nextDivisiFinal,
            catatan: nextCatatan,
            updatedAt: new Date().toISOString()
          };
          registrants[index] = updated;
          writeRegistrants(registrants);
          sendJson(res, 200, { ok: true, item: updated });
          return;
        }

        if (method === "DELETE") {
          registrants.splice(index, 1);
          writeRegistrants(registrants);
          sendJson(res, 200, { ok: true });
          return;
        }
      }
    }

    sendJson(res, 404, { ok: false, error: "Endpoint tidak ditemukan." });
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    const message = statusCode === 500 ? "Terjadi kesalahan pada server." : err.message;
    if (statusCode === 500) {
      console.error(err);
    }
    sendJson(res, statusCode, { ok: false, error: message });
  }
});

ensureDataFile();

server.listen(PORT, () => {
  console.log(`Server Pendaftaran Panitia Natal KMK berjalan di http://localhost:${PORT}`);
  console.log(`Portal Pengurus: http://localhost:${PORT}/admin`);
});
