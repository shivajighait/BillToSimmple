import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;
const DB_FILE = path.join(process.cwd(), "store_db.json");

// Ensure db directory or file exists
function loadServerDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error reading db file:", err);
  }
  return {
    settings: null,
    products: null,
    invoices: [],
    lastUpdated: Date.now()
  };
}

function saveServerDb(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error("Error writing db file:", err);
    return false;
  }
}

app.use(express.json({ limit: "20mb" }));

// API: Get entire store state
app.get("/api/db", (req, res) => {
  const db = loadServerDb();
  res.json({
    success: true,
    data: db,
    serverTime: Date.now()
  });
});

// API: Full state sync / push from client
app.post("/api/db/sync", (req, res) => {
  try {
    const { settings, products, invoices, clientTime } = req.body;
    let currentDb = loadServerDb();

    if (settings) currentDb.settings = settings;
    if (Array.isArray(products)) currentDb.products = products;
    if (Array.isArray(invoices)) {
      // Merge unique invoices by id
      const invoiceMap = new Map();
      (currentDb.invoices || []).forEach((inv: any) => invoiceMap.set(inv.id, inv));
      invoices.forEach((inv: any) => invoiceMap.set(inv.id, inv));
      currentDb.invoices = Array.from(invoiceMap.values());
    }

    currentDb.lastUpdated = Date.now();
    saveServerDb(currentDb);

    res.json({
      success: true,
      message: "Data synced to cloud database successfully",
      data: currentDb
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// API: Add invoice
app.post("/api/invoices", (req, res) => {
  try {
    const invoice = req.body;
    if (!invoice || !invoice.id) {
      return res.status(400).json({ success: false, error: "Invalid invoice payload" });
    }
    const currentDb = loadServerDb();
    currentDb.invoices = currentDb.invoices || [];
    // remove existing if update
    currentDb.invoices = currentDb.invoices.filter((inv: any) => inv.id !== invoice.id);
    currentDb.invoices.unshift(invoice);
    currentDb.lastUpdated = Date.now();
    saveServerDb(currentDb);
    res.json({ success: true, invoice });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// API: Save settings
app.post("/api/settings", (req, res) => {
  try {
    const settings = req.body;
    const currentDb = loadServerDb();
    currentDb.settings = settings;
    currentDb.lastUpdated = Date.now();
    saveServerDb(currentDb);
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// API: Save products
app.post("/api/products", (req, res) => {
  try {
    const products = req.body;
    const currentDb = loadServerDb();
    currentDb.products = products;
    currentDb.lastUpdated = Date.now();
    saveServerDb(currentDb);
    res.json({ success: true, products });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", cloudStorage: "active", time: Date.now() });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cloud Store Server running on http://localhost:${PORT}`);
  });
}

startServer();
