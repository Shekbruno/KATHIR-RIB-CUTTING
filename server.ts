import express from "express";
import path from "path";
import fs from "fs";
import { Pool } from "pg";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON with a generous limit for full-database syncs
  app.use(express.json({ limit: "50mb" }));

  // Ensure database directory exists on local file storage
  const DATA_DIR = path.join(process.cwd(), "data");
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  // --- DATABASE CONFIGURATION ---
  let pool: Pool | null = null;
  let dbError: string | null = null;
  const DATABASE_URL = process.env.DATABASE_URL;

  if (DATABASE_URL) {
    if (
      DATABASE_URL.includes("[YOUR-PASSWORD]") || 
      DATABASE_URL.includes("[YOUR_PASSWORD]") || 
      DATABASE_URL.includes("<password>") ||
      DATABASE_URL.includes("YOUR-PASSWORD")
    ) {
      dbError = "Placeholder '[YOUR-PASSWORD]' detected. Please replace '[YOUR-PASSWORD]' (including the brackets) with your actual Supabase database password in your AI Studio Settings.";
      console.warn("WARNING: DATABASE_URL contains placeholder '[YOUR-PASSWORD]'.");
    } else {
      try {
        const candidatePool = new Pool({
          connectionString: DATABASE_URL,
          ssl: DATABASE_URL.includes("localhost") || DATABASE_URL.includes("127.0.0.1") 
            ? false 
            : { rejectUnauthorized: false },
          max: 10,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 10000,
          keepAlive: true,
        });

        // CRITICAL: Attach error listener so idle PostgreSQL connection drops never crash Node.js
        candidatePool.on("error", (err) => {
          console.error("PostgreSQL pool idle client error (handled):", err.message);
        });

        console.log("PostgreSQL Database URL detected. Initializing connection...");
        
        // Test the database connection and initialize tables
        const client = await candidatePool.connect();
        try {
          console.log("Successfully connected to PostgreSQL cloud database!");
          await client.query(`
            CREATE TABLE IF NOT EXISTS ledgers (
              room VARCHAR(100) PRIMARY KEY,
              data JSONB NOT NULL,
              updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
          `);
          console.log("Database tables verified/created successfully.");
          pool = candidatePool;
        } finally {
          client.release();
        }
      } catch (err) {
        console.error("Failed to initialize PostgreSQL. Falling back to local file system.", err);
        dbError = err instanceof Error ? err.message : String(err);
        pool = null;
      }
    }
  } else {
    console.log("No DATABASE_URL found. Running in Ephemeral Local File Fallback mode.");
  }

  // --- API ROUTE: GET DATABASE/SYNC STATUS ---
  app.get("/api/sync/status", (req, res) => {
    return res.json({
      connected: pool !== null,
      provider: pool ? "PostgreSQL Cloud Database" : "Ephemeral Local Storage",
      hasDatabaseUrl: !!DATABASE_URL,
      error: dbError
    });
  });

  // --- API ROUTE: DOWNLOAD PROJECT OVERVIEW MD FILE ---
  app.get("/api/download-overview", (req, res) => {
    const filePath = path.join(process.cwd(), "PROJECT_OVERVIEW.md");
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Type", "text/markdown");
      res.setHeader("Content-Disposition", 'attachment; filename="PROJECT_OVERVIEW.md"');
      return res.sendFile(filePath);
    }
    return res.status(404).json({ error: "PROJECT_OVERVIEW.md file not found" });
  });

  // --- API ROUTE: GET ROOM LEDGER DATA ---
  app.get("/api/sync/get", async (req, res) => {
    const room = (req.query.room as string) || "default";
    const safeRoom = room.replace(/[^a-zA-Z0-9_\-]/g, "");

    if (pool) {
      try {
        const result = await pool.query("SELECT data FROM ledgers WHERE room = $1", [safeRoom]);
        if (result.rows.length > 0) {
          return res.json(result.rows[0].data);
        } else {
          return res.json({ empty: true });
        }
      } catch (err) {
        console.error("PostgreSQL GET failed, falling back to local file system:", err);
      }
    }

    // Local file fallback
    const roomPath = path.join(DATA_DIR, `${safeRoom}.json`);
    if (fs.existsSync(roomPath)) {
      try {
        const fileContent = fs.readFileSync(roomPath, "utf-8");
        return res.json(JSON.parse(fileContent));
      } catch (e) {
        return res.status(500).json({ error: "Failed to read shared ledger room data." });
      }
    } else {
      return res.json({ empty: true });
    }
  });

  // --- API ROUTE: PUSH & MERGE ROOM LEDGER DATA ---
  app.post("/api/sync/push", async (req, res) => {
    try {
    const { room, data } = req.body || {};
    if (!room) {
      return res.status(400).json({ error: "Room name/code is required." });
    }
    const safeRoom = room.replace(/[^a-zA-Z0-9_\-]/g, "");

    let existingData: any = null;

    // 1. Fetch existing data from Database if possible
    if (pool) {
      try {
        const result = await pool.query("SELECT data FROM ledgers WHERE room = $1", [safeRoom]);
        if (result.rows.length > 0) {
          existingData = result.rows[0].data;
        }
      } catch (err) {
        console.error("PostgreSQL PUSH-GET failed, falling back to local files:", err);
      }
    }

    // 2. Fetch from local file fallback if DB fetch didn't return data
    if (existingData === null) {
      const roomPath = path.join(DATA_DIR, `${safeRoom}.json`);
      if (fs.existsSync(roomPath)) {
        try {
          existingData = JSON.parse(fs.readFileSync(roomPath, "utf-8"));
        } catch (e) {
          // Use default empty container
        }
      }
    }

    // Default structure if empty/not-found
    if (!existingData) {
      existingData = {
        customers: [],
        transactions: [],
        rates: {},
        ratesUpdatedAt: new Date(0).toISOString(),
        expenses: [],
        otcServices: [],
        employees: [],
        attendance: [],
        wagePayments: [],
        auditLogs: [],
        userAccounts: [],
        inchMeasurements: [],
        cmMeasurements: [],
        expenseCategories: [],
        otcServiceTypes: [],
        removedSpecs: {},
        sentBills: []
      };
    }

    const incoming = data || {};

    const existingDeletedIds = existingData.deletedIds || [];
    const incomingDeletedIds = incoming.deletedIds || [];
    const mergedDeletedIds = Array.from(new Set([...existingDeletedIds, ...incomingDeletedIds]));

    // EFFICIENT COLLISION-FREE MERGE HELPER USING TIMESTAMP RESOLUTION
    const mergeEntities = (existingArr: any[], incomingArr: any[], idKey = 'id') => {
      const map = new Map<string, any>();

      const getItemTime = (item: any) => {
        if (!item) return 0;
        const timeVal = item.updatedAt || item.sentAt || item.lastActive || item.createdAt || item.timestamp || item.date || item.joinedDate || item.payoutDate || '1970-01-01T00:00:00.000Z';
        return new Date(timeVal).getTime();
      };
      
      // Process existing records
      (existingArr || []).forEach((item: any) => {
        if (!item[idKey] || mergedDeletedIds.includes(item[idKey])) return;
        map.set(item[idKey], item);
      });

      // Process incoming records, newer or equal modified entries override existing ones
      (incomingArr || []).forEach((item: any) => {
        if (!item[idKey] || mergedDeletedIds.includes(item[idKey])) return;
        const current = map.get(item[idKey]);
        if (!current) {
          map.set(item[idKey], item);
          return;
        }

        const itemTime = getItemTime(item);
        const currentTime = getItemTime(current);
        
        if (itemTime >= currentTime) {
          map.set(item[idKey], item);
        }
      });

      return Array.from(map.values());
    };

    const mergedCustomers = mergeEntities(existingData.customers, incoming.customers);
    const mergedTransactions = mergeEntities(existingData.transactions, incoming.transactions);
    const mergedExpenses = mergeEntities(existingData.expenses, incoming.expenses);
    const mergedOtcServices = mergeEntities(existingData.otcServices, incoming.otcServices);
    const mergedEmployees = mergeEntities(existingData.employees, incoming.employees);
    const mergedAttendance = mergeEntities(existingData.attendance, incoming.attendance);
    const mergedWagePayments = mergeEntities(existingData.wagePayments, incoming.wagePayments);
    const mergedAuditLogs = mergeEntities(existingData.auditLogs, incoming.auditLogs);
    const mergedUserAccounts = mergeEntities(existingData.userAccounts, incoming.userAccounts);
    const mergedSentBills = mergeEntities(existingData.sentBills, incoming.sentBills);

    // Fabric Rates - compare timestamps so older client pushes cannot overwrite newer rate updates
    const incomingRatesTime = incoming.ratesUpdatedAt ? new Date(incoming.ratesUpdatedAt).getTime() : 0;
    const existingRatesTime = existingData.ratesUpdatedAt ? new Date(existingData.ratesUpdatedAt).getTime() : 0;

    let rates = existingData.rates || {};
    let ratesUpdatedAt = existingData.ratesUpdatedAt || new Date(0).toISOString();

    if (incomingRatesTime >= existingRatesTime && Object.keys(incoming.rates || {}).length > 0) {
      rates = incoming.rates;
      ratesUpdatedAt = incoming.ratesUpdatedAt || new Date().toISOString();
    } else if (Object.keys(existingData.rates || {}).length === 0 && Object.keys(incoming.rates || {}).length > 0) {
      rates = incoming.rates;
      ratesUpdatedAt = incoming.ratesUpdatedAt || new Date().toISOString();
    }

    // Custom configuration options (Measurement Matrix) - compare timestamps so deletions & updates stick
    const incomingMeasurementsTime = incoming.measurementsUpdatedAt ? new Date(incoming.measurementsUpdatedAt).getTime() : 0;
    const existingMeasurementsTime = existingData.measurementsUpdatedAt ? new Date(existingData.measurementsUpdatedAt).getTime() : 0;

    let inchMeasurements = existingData.inchMeasurements || [];
    let cmMeasurements = existingData.cmMeasurements || [];
    let measurementsUpdatedAt = existingData.measurementsUpdatedAt || new Date(0).toISOString();

    if (incomingMeasurementsTime >= existingMeasurementsTime && (incoming.inchMeasurements || incoming.cmMeasurements)) {
      if (incoming.inchMeasurements) inchMeasurements = incoming.inchMeasurements;
      if (incoming.cmMeasurements) cmMeasurements = incoming.cmMeasurements;
      measurementsUpdatedAt = incoming.measurementsUpdatedAt || new Date().toISOString();
    } else if ((!existingData.inchMeasurements || existingData.inchMeasurements.length === 0) && incoming.inchMeasurements) {
      inchMeasurements = incoming.inchMeasurements;
      cmMeasurements = incoming.cmMeasurements || [];
      measurementsUpdatedAt = incoming.measurementsUpdatedAt || new Date().toISOString();
    }

    // Custom expense & income categories - compare timestamps so deletions & updates stick
    const incomingCategoriesTime = incoming.categoriesUpdatedAt ? new Date(incoming.categoriesUpdatedAt).getTime() : 0;
    const existingCategoriesTime = existingData.categoriesUpdatedAt ? new Date(existingData.categoriesUpdatedAt).getTime() : 0;

    let expenseCategories = existingData.expenseCategories || [];
    let otcServiceTypes = existingData.otcServiceTypes || [];
    let categoriesUpdatedAt = existingData.categoriesUpdatedAt || new Date(0).toISOString();

    if (incomingCategoriesTime >= existingCategoriesTime && (incoming.expenseCategories || incoming.otcServiceTypes)) {
      if (incoming.expenseCategories) expenseCategories = incoming.expenseCategories;
      if (incoming.otcServiceTypes) otcServiceTypes = incoming.otcServiceTypes;
      categoriesUpdatedAt = incoming.categoriesUpdatedAt || new Date().toISOString();
    } else if ((!existingData.expenseCategories || existingData.expenseCategories.length === 0) && incoming.expenseCategories) {
      expenseCategories = incoming.expenseCategories;
      otcServiceTypes = incoming.otcServiceTypes || [];
      categoriesUpdatedAt = incoming.categoriesUpdatedAt || new Date().toISOString();
    }

    // Quick Suggestions (removedSpecs)
    const incomingRemovedSpecs = incoming.removedSpecs || {};
    const existingRemovedSpecs = existingData.removedSpecs || {};
    const mergedRemovedSpecs: { [key: string]: string[] } = { ...existingRemovedSpecs };

    Object.keys(incomingRemovedSpecs).forEach(custId => {
      const incList = incomingRemovedSpecs[custId] || [];
      const exList = mergedRemovedSpecs[custId] || [];
      mergedRemovedSpecs[custId] = Array.from(new Set([...exList, ...incList]));
    });

    const isLinkUpgradeEnforced = incoming.isLinkUpgradeEnforced !== undefined 
      ? incoming.isLinkUpgradeEnforced 
      : (existingData.isLinkUpgradeEnforced !== undefined ? existingData.isLinkUpgradeEnforced : true);
    const upgradedLinkKey = incoming.upgradedLinkKey || existingData.upgradedLinkKey || 'v2';

    const mergedData = {
      customers: mergedCustomers,
      transactions: mergedTransactions,
      rates,
      ratesUpdatedAt,
      expenses: mergedExpenses,
      otcServices: mergedOtcServices,
      employees: mergedEmployees,
      attendance: mergedAttendance,
      wagePayments: mergedWagePayments,
      auditLogs: mergedAuditLogs,
      userAccounts: mergedUserAccounts,
      inchMeasurements,
      cmMeasurements,
      measurementsUpdatedAt,
      categoriesUpdatedAt,
      expenseCategories,
      otcServiceTypes,
      removedSpecs: mergedRemovedSpecs,
      sentBills: mergedSentBills,
      deletedIds: mergedDeletedIds,
      isLinkUpgradeEnforced,
      upgradedLinkKey,
      updatedAt: new Date().toISOString()
    };

    // 3. Save to database
    let dbSuccess = false;
    if (pool) {
      try {
        await pool.query(
          `INSERT INTO ledgers (room, data, updated_at) 
           VALUES ($1, $2, CURRENT_TIMESTAMP) 
           ON CONFLICT (room) 
           DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
          [safeRoom, mergedData]
        );
        dbSuccess = true;
      } catch (err) {
        console.error("PostgreSQL SAVE failed, falling back to local files:", err);
      }
    }

    // 4. Always save to file system too as a redundant local file backup!
    try {
      const roomPath = path.join(DATA_DIR, `${safeRoom}.json`);
      fs.writeFileSync(roomPath, JSON.stringify(mergedData, null, 2), "utf-8");
    } catch (e) {
      console.error("Failed to write fallback backup file:", e);
      if (!dbSuccess) {
        return res.status(500).json({ error: "Failed to save data to any persistent storage." });
      }
    }

    return res.json(mergedData);
    } catch (err: any) {
      console.error("Sync push unexpected error:", err);
      return res.status(500).json({ error: err instanceof Error ? err.message : "Failed to sync data." });
    }
  });

  // --- API ROUTE: EXTRACT DATA FROM HANDWRITTEN LEDGER SHEET ---
  app.post("/api/extract-handwritten", async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: "Image data is required" });
      }

      // Check for API key first
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ 
          error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets." 
        });
      }

      // Parse base64 image
      let mimeType = "image/jpeg";
      let base64Data = image;

      if (image.startsWith("data:")) {
        const matches = image.match(/^data:([^;]+);base64,(.*)$/);
        if (matches && matches.length === 3) {
          mimeType = matches[1];
          base64Data = matches[2];
        }
      }

      const { GoogleGenAI, Type } = await import("@google/genai");
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      console.log("Analyzing handwritten ledger image using Gemini Flash...");

      const prompt = `You are an expert document reader for Indian textile unit handwritten day journals and roll weight sheets (Tiruppur style).
Analyze this handwritten shop ledger image.
It may contain entries for a single client or MULTIPLE CLIENTS across the day (e.g., 'Hari', 'KVR', 'Divya', 'Sabari', 'J.J Annai', 'Cash', 'Classic', 'Murugesh', 'VRS', 'SKA mohan', 'Rich fashion', 'Ganga', 'Sai Ruthra', 'Skywin', 'SRiknit', 'Muthu vinayaga', 'Tamil', etc.).

For each client entry block:
1. Identify the Client / Party Name (or 'Cash' if it's a cash transaction/advance).
2. Determine if it is 'Cutting' (fabric rolls/weights) or 'Cash' (cash transaction/payment).
3. Extract weights in kg (e.g., 19.6, 30.6, 5.0, 3.2, 10.0, 5.7) or cash amount.
4. Extract measurement/size or denominator (e.g., '3.5', '3.2', '20 inch', '22 cm', '5.5').
5. Extract rate per kg if explicitly written.
6. Look for any date header on the page (e.g., '12/08' or '12/08/2026').

Extract ALL clients and entries carefully into structured JSON.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType: mimeType,
            }
          },
          prompt
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              journalDate: { type: Type.STRING, description: "Date found on the journal sheet (e.g., '12/08' or '2026-08-12')" },
              clientEntries: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    clientName: { type: Type.STRING, description: "Name of the client/party or 'Cash'" },
                    entryType: { type: Type.STRING, description: "'Cutting' or 'Cash'" },
                    weights: { 
                      type: Type.ARRAY, 
                      items: { type: Type.NUMBER },
                      description: "Array of roll weights in kg (e.g., [19.6, 30.6]) or amount if cash" 
                    },
                    measurement: { type: Type.STRING, description: "Measurement or size (e.g., '3.5', '20 inch', '3.2', '5.5')" },
                    rate: { type: Type.NUMBER, description: "Rate per kg if explicitly specified" },
                    amount: { type: Type.NUMBER, description: "Cash amount or total calculated value if specified" },
                    fabricType: { type: Type.STRING, description: "Fabric type if specified (e.g., 'Rib', 'Single Jersey')" },
                    note: { type: Type.STRING, description: "Additional handwritten notes or tags" }
                  },
                  required: ["clientName"]
                },
                description: "List of all client entry blocks found on the day journal sheet"
              },
              rolls: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    weight: { type: Type.NUMBER, description: "Weight of roll in kg" },
                    measurement: { type: Type.STRING, description: "Width or size of roll" },
                    rate: { type: Type.NUMBER, description: "Rate per kg" }
                  },
                  required: ["weight"]
                },
                description: "Flat list of individual rolls for backward compatibility"
              },
              fabricType: { type: Type.STRING, description: "Primary fabric type if applicable" },
              clientName: { type: Type.STRING, description: "Primary client name if page belongs to single client" },
              note: { type: Type.STRING, description: "General summary or page header notes" }
            },
            required: ["clientEntries"]
          }
        }
      });

      const text = response.text;
      if (!text) {
        throw new Error("No response text from Gemini model");
      }

      console.log("Journal Extraction complete!");
      return res.json(JSON.parse(text));
    } catch (error: any) {
      console.error("Handwritten extraction error:", error);
      return res.status(500).json({ 
        error: error instanceof Error ? error.message : "Failed to parse handwritten ledger page image" 
      });
    }
  });

  // --- API ROUTE: PARSE VOICE SPOKEN DATA ---
  app.post("/api/parse-voice-entry", async (req, res) => {
    try {
      const { voiceText } = req.body;
      if (!voiceText || typeof voiceText !== "string") {
        return res.status(400).json({ error: "Voice text is required" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        // Simple regex fallback if no Gemini key
        const text = voiceText.toLowerCase();
        let weight = null;
        let measurement = "";
        let rate = null;

        const wMatch = text.match(/(?:weight|வேட்|எடை|kg|kilo)\s*[:=]?\s*(\d+(?:\.\d+)?)/i) || text.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo)/i);
        if (wMatch) weight = parseFloat(wMatch[1]);

        const mMatch = text.match(/(?:measurement|width|size|inch|cm|அளவு)\s*[:=]?\s*(\d+(?:\.\d+)?\s*(?:inch|cm)?)/i) || text.match(/(\d+)\s*(?:inch|cm)/i);
        if (mMatch) measurement = mMatch[1];

        const rMatch = text.match(/(?:rate|price|rupees|rs|ரேட்|விலை)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
        if (rMatch) rate = parseFloat(rMatch[1]);

        return res.json({ weight, measurement, rate, fabricType: "Rib", note: "Parsed Voice Entry" });
      }

      const { GoogleGenAI, Type } = await import("@google/genai");
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      const prompt = `You are a voice data entry parser for an Indian textile fabric ledger app. 
Parse the following spoken voice text spoken in English, Tanglish, or Tamil.
Spoken Text: "${voiceText}"

Extract:
1. Weight of the fabric roll in kg (e.g., 15.4)
2. Measurement / width / size (e.g., '24 inch', '22 cm', '30 inch')
3. Rate per kg in Rupees (e.g., 180)
4. Fabric type if mentioned (e.g., 'Rib', 'Collar', 'Single Jersey', 'Interlock')
5. Brief note if any extra context is given.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              weight: { type: Type.NUMBER, description: "Fabric roll weight in kg (e.g. 15.4)" },
              measurement: { type: Type.STRING, description: "Fabric width or size (e.g. '24 inch')" },
              rate: { type: Type.NUMBER, description: "Unit rate per kg in Rupees (e.g. 180)" },
              fabricType: { type: Type.STRING, description: "Fabric type if spoken, e.g., 'Rib'" },
              note: { type: Type.STRING, description: "Brief note" }
            }
          }
        }
      });

      const jsonText = response.text;
      if (!jsonText) throw new Error("No response text from Gemini");

      return res.json(JSON.parse(jsonText));
    } catch (err: any) {
      console.error("Voice parse error:", err);
      return res.status(500).json({ error: "Failed to parse voice entry" });
    }
  });

  // --- API ROUTE: FULL-SCREEN ASSISTANT MODE VOICE TURN ---
  app.post("/api/assistant-turn", async (req, res) => {
    try {
      const {
        utterance,
        language = "en-IN",
        currentDraft = {},
        askedField = null,
        customers = [],
        rates = {},
        defaultFabric = "Fine Fabric"
      } = req.body || {};

      if (!utterance || typeof utterance !== "string" || !utterance.trim()) {
        return res.status(400).json({ error: "Utterance text is required" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.json({ fallback: true, reason: "no_api_key" });
      }

      const { GoogleGenAI, Type, ThinkingLevel } = await import("@google/genai");
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } }
      });

      const compactCustomers = Array.isArray(customers)
        ? customers.slice(0, 120).map((c: any) => ({
            id: String(c.id || ""),
            name: String(c.name || ""),
            aliases: Array.isArray(c.aliases) ? c.aliases.slice(0, 8) : []
          }))
        : [];

      const systemInstruction = `You are the voice entry parser for Kathir Rib Cutting Ledger (Tiruppur textile rib-cutting shop).
Parse ONE spoken or typed utterance in English, Tamil, or Tanglish and return strict JSON.

RULES:
1. CONVERT ALL NUMBER WORDS TO DIGITS (Tamil & English):
   - Examples: "பத்து கிலோ" -> weight 10; "மூன்று புள்ளி இரண்டு" / "மூணு புள்ளி ரெண்டு" -> 3.2; "three point two" -> 3.2; "இருபது" -> 20; "பதினெட்டு" -> 18; "அஞ்சு" / "ஐந்து" -> 5; "பன்னெண்டு" / "பன்னிரண்டு" -> 12; "அரை" -> 0.5; "பத்தரை" -> 10.5.
2. SPEAKING ORDER (no labels needed):
   Expected order: customer -> weight -> measurement. Rate is auto-filled from the customer's usual rate.
   - A number with a unit/label word decides its own field:
     * weight: kg, kgs, kilo, kilos, கிலோ, weight, எடை
     * measurement: inch, inches, cm, size, width, இன்ச், அளவு, சைஸ்
     * rate: ONLY when accompanied by an explicit rate word: rate, ரேட், ரூபாய், rs, rupees, rupee, price, விலை, ₹, /kg (e.g. "rate 20", "ரேட் 20", "20 rupees").
   - A BARE NUMBER without an explicit rate word MUST NEVER set or change rate!
   - Numbers WITHOUT a unit are assigned ONLY to unfilled weight (1st) and measurement (2nd). Never assign a bare 3rd number to rate.
   - If askedField is "weight" or "measurement" and the user says ONLY a single unitless number (e.g. "3.2"), assign that number to askedField.
3. CUSTOMER MATCHING & ALIASES:
   - Match spoken customer names (including Tamil script, Tanglish, phonetic variants, partial first names, or listed aliases) to the best customer in the provided list.
   - Return matchedCustomerId and spokenCustomerText (the raw name phrase spoken, so the app can learn aliases).
4. CORRECTIONS:
   - Phrases like "change weight to 12", "weight 12", "rate 20", "ரேட் 20", "20 rupees", "size 2.8", "எடை 12" -> intent="correction", populate ONLY the field(s) being corrected. Never wipe other fields.
5. CONFIRM SAVE & CANCEL:
   - intent="confirm_save" ONLY when the user clearly says save / ok / okay / yes / confirm / சரி / ஆமா / ஆமாம் / சேவ் (and is not supplying new entry numbers).
   - intent="cancel" ONLY when the user clearly says cancel / discard / clear / reset / வேண்டாம் / கேன்சல்.
6. PAID / CREDIT & DATE & FABRIC:
   - Default payment mode is Credit (isCredit=true). Do NOT set isCredit unless explicitly spoken.
   - Set isCredit=false ONLY when user explicitly says "paid", "cash", "பணம்", or "காசு".
   - Set isCredit=true only if user explicitly says "credit" or "கடன்".
   - Only set date (YYYY-MM-DD) if user explicitly speaks a date like yesterday/நேற்று/today/27 Nov/27/11. Never treat weight/measurement numbers as a date.
   - Only set fabricType if user explicitly mentions Fine or Polyester.
7. SMALL TALK / CHATTER:
   - If the utterance is small talk, greetings, background talk, or unrelated speech (e.g. "hello how are you", "good morning", "what time is it") containing NO customer name, NO entry numbers, NO save/cancel/credit/date intent:
     return intent="chatter", isChatter=true, and omit all field values.`;

      const userPrompt = JSON.stringify({
        utterance: utterance.trim(),
        language,
        askedField,
        todayDate: new Date().toISOString().slice(0, 10),
        defaultFabric,
        rates,
        currentDraft,
        customers: compactCustomers
      });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                enum: ["entry_update", "confirm_save", "cancel", "correction", "chatter"]
              },
              isChatter: { type: Type.BOOLEAN },
              matchedCustomerId: { type: Type.STRING },
              spokenCustomerText: { type: Type.STRING },
              weight: { type: Type.NUMBER },
              measurement: { type: Type.STRING },
              rate: { type: Type.NUMBER },
              date: { type: Type.STRING },
              isCredit: { type: Type.BOOLEAN },
              fabricType: { type: Type.STRING }
            },
            required: ["intent", "isChatter"]
          }
        }
      });

      const jsonText = response.text;
      if (!jsonText) {
        return res.json({ fallback: true, reason: "empty_response" });
      }

      const parsed = JSON.parse(jsonText);
      return res.json({ fallback: false, result: parsed });
    } catch (err: any) {
      console.error("Assistant turn Gemini error (falling back locally):", err?.message || err);
      return res.json({ fallback: true, reason: "model_error" });
    }
  });

  // Ensure any unknown /api/* route returns JSON 404 instead of SPA HTML
  app.all("/api/*", (_req, res) => {
    return res.status(404).json({ error: "API route not found" });
  });

  // Ensure any Express/body-parser error on /api/* returns JSON instead of HTML
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith("/api/")) {
      console.error("API middleware error:", err?.message || err);
      return res.status(err?.status || 500).json({
        error: err?.message || "Internal server error"
      });
    }
    return next(err);
  });

  // Serve static assets / connect Vite dev server
  if (process.env.NODE_ENV !== "production") {
    const disableHmrWsClientPlugin = {
      name: "disable-hmr-ws-client",
      enforce: "post" as const,
      transform(code: string, id: string) {
        if (id.includes("/vite/dist/client/client.mjs")) {
          return code.replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR WebSocket disabled in preview environment */"
          );
        }
        return null;
      },
    };
    const vite = await createViteServer({
      plugins: [disableHmrWsClientPlugin],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("manifest.json") || filePath.endsWith("manifest.webmanifest")) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
          } else if (filePath.endsWith(`${path.sep}sw.js`)) {
            res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            res.setHeader("Service-Worker-Allowed", "/");
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kathir Ledger Sync Server running on port ${PORT}`);
  });

  httpServer.on("error", (err) => {
    console.error("HTTP Server error:", err);
  });
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Promise Rejection (handled):", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception (handled):", err);
});

startServer().catch((err) => {
  console.error("Failed to start Kathir Ledger Sync Server:", err);
  process.exit(1);
});
