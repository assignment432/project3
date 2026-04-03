import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import cookieParser from "cookie-parser";
import { v2 as cloudinary } from "cloudinary";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import crypto from "crypto";
import dotenv from "dotenv";
import firebaseConfig from "./firebase-applet-config.json";

import serviceAccount from "./firebase-service-account.json";

dotenv.config();

// Cloudinary Configuration
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Firebase Admin SDK Configuration
const adminApp = !admin.apps.length 
  ? admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as any),
    })
  : admin.apps[0];

const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId || "(default)");

async function seedAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@example.com";
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const adminUserId = process.env.ADMIN_USER_ID || "admin123";

  console.log(`Seeding admin with ID: ${adminUserId}, Email: ${adminEmail}`);

  const userRef = db.collection("users").doc(adminUserId);
  const doc = await userRef.get();

  if (!doc.exists) {
    const hashedPassword = crypto.createHash("sha256").update(adminPassword).digest("hex");
    await userRef.set({
      user_id: adminUserId,
      name: "Admin",
      email: adminEmail,
      password: hashedPassword,
      role: "admin",
    });
    console.log("Admin user seeded successfully.");
  } else {
    console.log("Admin user already exists.");
  }
}

seedAdmin().catch(err => {
  console.error("Error seeding admin user:", err);
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));
  app.use(cookieParser());

  // API Routes
  app.post("/api/admin/login", async (_req, res) => {
    const { userId, password } = _req.body;
    const hashedPassword = crypto.createHash("sha256").update(password).digest("hex");

    try {
      const userDoc = await db.collection("users").doc(userId).get();
      if (userDoc.exists && userDoc.data()?.password === hashedPassword) {
        res.cookie("admin_token", "authenticated", { httpOnly: true, maxAge: 3600000 });
        res.json({ success: true, user: userDoc.data() });
      } else {
        res.status(401).json({ success: false, message: "Invalid credentials" });
      }
    } catch (error) {
      console.error("Admin login error:", error);
      res.status(500).json({ success: false, message: `Server error: ${error instanceof Error ? error.message : String(error)}` });
    }
  });

  app.post("/api/logout", (_req, res) => {
    res.clearCookie("admin_token");
    res.json({ success: true });
  });

  app.post("/api/complaint/submit", async (_req, res) => {
    const { complaint, file } = _req.body;
    
    let attachment_url = null;
    let attachment_type = null;

    if (file) {
      try {
        const uploadResponse = await cloudinary.uploader.upload(file, {
          folder: "complaints",
          resource_type: "auto",
        });
        attachment_url = uploadResponse.secure_url;
        attachment_type = uploadResponse.format === "pdf" ? "pdf" : "image";
      } catch (error) {
        console.error("Cloudinary upload error:", error);
      }
    }

    try {
      const complaintData = {
        ...complaint,
        attachment_url,
        attachment_type,
        status: "pending",
        created_at: new Date().toISOString(),
        resolved_at: null,
        admin_remark: null,
      };
      const docRef = await db.collection("complaints").add(complaintData);
      res.json({ success: true, id: docRef.id });
    } catch (error) {
      res.status(500).json({ success: false, message: "Failed to submit complaint" });
    }
  });

  app.get("/api/admin/complaints", async (_req, res) => {
    if (_req.cookies.admin_token !== "authenticated") {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { department, status } = _req.query;
    let query: any = db.collection("complaints");

    if (department) query = query.where("department", "==", department);
    if (status) query = query.where("status", "==", status);

    try {
      const snapshot = await query.orderBy("created_at", "desc").get();
      const complaints = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
      res.json({ success: true, complaints });
    } catch (error) {
      console.error("Error fetching complaints:", error);
      res.status(500).json({ success: false, message: "Failed to fetch complaints" });
    }
  });

  app.post("/api/admin/resolve/:id", async (req, res) => {
    if (req.cookies.admin_token !== "authenticated") {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const { status, remark } = req.body;

    try {
      await db.collection("complaints").doc(id).update({
        status,
        admin_remark: remark,
        resolved_at: new Date().toISOString(),
      });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, message: "Failed to update complaint" });
    }
  });

  app.get("/api/admin/stats", async (_req, res) => {
    if (_req.cookies.admin_token !== "authenticated") {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    try {
      const snapshot = await db.collection("complaints").get();
      const stats = {
        total: snapshot.size,
        pending: 0,
        resolved: 0,
        rejected: 0,
      };

      snapshot.docs.forEach((doc: any) => {
        const status = doc.data().status;
        if (status === "pending") stats.pending++;
        else if (status === "resolved") stats.resolved++;
        else if (status === "rejected") stats.rejected++;
      });

      res.json({ success: true, stats });
    } catch (error) {
      res.status(500).json({ success: false, message: "Failed to fetch stats" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
