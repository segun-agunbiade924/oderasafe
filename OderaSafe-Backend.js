/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║           OderaSafe™ — Complete Backend Source Bundle           ║
 * ║         Node.js + Express + Firebase + Paystack + FCM          ║
 * ║                    Phase 2 — Full API Layer                    ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * FILES IN THIS BUNDLE:
 * ─────────────────────────────────────────────────────────────────
 *  server.js                   Main Express server entry point
 *  config/firebase.js          Firebase Admin + Database Schema
 *  middleware/auth.js          Token verify + Role guards
 *  routes/auth.js              Register, login, FCM token, logout
 *  routes/visitors.js          QR generation, gate scan, entry log
 *  routes/payments.js          Paystack, webhook, levy management
 *  routes/incidents.js         SOS blast, incidents, guards, patrols
 *  routes/all-routes.js        Elections, Staff, Community, Tickets,
 *                              Residents, Analytics
 *  package.json                Dependencies
 *  .env.example                All required environment variables
 *
 * QUICK START:
 * ─────────────────────────────────────────────────────────────────
 *  1. npm install
 *  2. cp .env.example .env  →  fill in Firebase + Paystack keys
 *  3. npm run dev
 *
 * API BASE: http://localhost:4000/api
 * HEALTH:   http://localhost:4000/health
 *
 * All routes require:  Authorization: Bearer <Firebase ID Token>
 * ─────────────────────────────────────────────────────────────────
 */

// ═══════════════════════════════════════════════════════════════════
// FILE: server.js
// ═══════════════════════════════════════════════════════════════════
/**
 * OderaSafe™ — Backend API Server
 * Node.js + Express + Firebase Admin SDK
 * Phase 2: Core Backend Architecture
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();

// ─── Middleware ────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(',') || '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined'));

// Rate limiting
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);

// ─── Route Imports ─────────────────────────────────────────────────
const authRoutes        = require('./routes/auth');
const residentRoutes    = require('./routes/residents');
const visitorRoutes     = require('./routes/visitors');
const ticketRoutes      = require('./routes/tickets');
const paymentRoutes     = require('./routes/payments');
const guardRoutes       = require('./routes/guards');
const incidentRoutes    = require('./routes/incidents');
const notifRoutes       = require('./routes/notifications');
const electionRoutes    = require('./routes/elections');
const staffRoutes       = require('./routes/staff');
const communityRoutes   = require('./routes/community');
const analyticsRoutes   = require('./routes/analytics');

// ─── Mount Routes ──────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/residents',    residentRoutes);
app.use('/api/visitors',     visitorRoutes);
app.use('/api/tickets',      ticketRoutes);
app.use('/api/payments',     paymentRoutes);
app.use('/api/guards',       guardRoutes);
app.use('/api/incidents',    incidentRoutes);
app.use('/api/notifications',notifRoutes);
app.use('/api/elections',    electionRoutes);
app.use('/api/staff',        staffRoutes);
app.use('/api/community',    communityRoutes);
app.use('/api/analytics',    analyticsRoutes);

// ─── Health Check ──────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'OderaSafe™ API',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// ─── 404 Handler ───────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', path: req.path });
});

// ─── Global Error Handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.stack);
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ─── Start Server ─────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🛡️  OderaSafe™ API running on port ${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: config/firebase.js
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Firebase Configuration & Database Schema
 * Initialises Firebase Admin SDK and exports db/auth/messaging
 */

const admin = require('firebase-admin');

// Initialise Firebase Admin (uses service account from env)
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId:     process.env.FIREBASE_PROJECT_ID,
      clientEmail:   process.env.FIREBASE_CLIENT_EMAIL,
      privateKey:    process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
    databaseURL: process.env.FIREBASE_DATABASE_URL,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  });
}

const db        = admin.database();
const auth      = admin.auth();
const messaging = admin.messaging();
const storage   = admin.storage();

module.exports = { admin, db, auth, messaging, storage };

/*
═══════════════════════════════════════════════════════════════════
  FIREBASE REALTIME DATABASE SCHEMA
  OderaSafe™ v2.0 — Full Node Structure
═══════════════════════════════════════════════════════════════════

/oderasafe
  /estates
    /{estateId}
      name: "Odera Residential Estate"
      address: "Lekki Phase 2, Lagos"
      totalHouses: 60
      createdAt: timestamp
      settings:
        levyAmount: 45000
        currency: "NGN"
        timezone: "Africa/Lagos"
        sosResponseSLA: 120          // seconds
        maintenanceSLA: { p1: 7200, p2: 86400, p3: 259200 }

  /residents
    /{residentId}
      estateId: "estate_001"
      uid: "firebase_auth_uid"
      name: "Emeka Okafor"
      email: "emeka@email.com"
      phone: "+2348012345678"
      houseNumber: "12C"
      block: "Block C"
      onboardedAt: timestamp
      isActive: true
      fcmToken: "device_fcm_token"
      emergencyContact:
        name: "Ada Okafor"
        phone: "+2348098765432"

  /visitors
    /{visitorId}
      residentId: "resident_001"
      estateId: "estate_001"
      name: "John Eze"
      phone: "+2348011223344"
      purpose: "Driver"
      plateNumber: "LG-211-KJA"
      qrCode: "base64_encoded_qr"
      qrToken: "secure_token_hash"
      validFrom: timestamp
      validUntil: timestamp
      maxEntries: 1
      entriesUsed: 0
      status: "approved"  // pending | approved | expired | blacklisted
      createdAt: timestamp

  /gateLog
    /{logId}
      estateId: "estate_001"
      visitorId: "visitor_001"
      guardId: "guard_001"
      gateId: "gate_main"
      type: "in"          // in | out | denied
      plateNumber: "LG-211-KJA"
      notes: ""
      timestamp: timestamp

  /tickets
    /{ticketId}
      estateId: "estate_001"
      residentId: "resident_001"
      technicianId: null
      category: "Plumbing"
      description: "Burst water pipe in backyard"
      priority: 1         // 1=critical, 2=moderate, 3=low
      status: "pending"   // pending | assigned | in_progress | resolved | closed
      location: "Block C, House 12C"
      mediaUrls: []
      slaDeadline: timestamp
      assignedAt: null
      resolvedAt: null
      residentRating: null
      createdAt: timestamp

  /payments
    /{paymentId}
      estateId: "estate_001"
      residentId: "resident_001"
      amount: 45000
      currency: "NGN"
      type: "levy"        // levy | generator | security | special
      description: "Monthly Service Levy — April 2026"
      status: "pending"   // pending | confirmed | failed | refunded
      method: "transfer"  // transfer | card | ussd
      reference: "EMEKA-12C-APR26"
      paystackRef: null
      confirmedAt: null
      createdAt: timestamp

  /levies
    /{levyId}
      estateId: "estate_001"
      residentId: "resident_001"
      amount: 45000
      month: "2026-04"
      dueDate: timestamp
      paidAt: null
      paymentId: null
      status: "unpaid"    // unpaid | paid | overdue | waived

  /guards
    /{guardId}
      estateId: "estate_001"
      uid: "firebase_auth_uid"
      name: "Emeka Abiodun"
      phone: "+2348033445566"
      assignedGate: "gate_main"
      shift: "night"      // day | night | morning
      shiftStart: "18:00"
      shiftEnd: "06:00"
      isOnDuty: true
      performanceScore: 98
      fcmToken: "device_fcm_token"

  /patrols
    /{patrolId}
      estateId: "estate_001"
      guardId: "guard_001"
      startedAt: timestamp
      completedAt: null
      checkpoints: []     // array of checkpoint completions

  /checkpoints
    /{checkpointId}
      estateId: "estate_001"
      name: "Main Gate Alpha"
      location: { lat: 6.4281, lng: 3.4219 }
      qrCode: "checkpoint_qr_token"
      expectedIntervalMins: 20

  /incidents
    /{incidentId}
      estateId: "estate_001"
      reportedBy: "guard_001"
      type: "security"    // security | medical | fire | maintenance | access
      description: "Unauthorized vehicle at rear gate"
      severity: "high"    // low | medium | high | critical
      location: "Block A rear gate"
      status: "open"      // open | investigating | resolved
      assignedTo: "guard_002"
      mediaUrls: []
      timeline: []
      createdAt: timestamp
      resolvedAt: null

  /sos
    /{sosId}
      estateId: "estate_001"
      triggeredBy: "resident_001"
      type: "resident"    // resident | guard
      location: { lat: 6.4281, lng: 3.4219 }
      audioUrl: null
      videoUrl: null
      respondedAt: null
      guardDispatched: "guard_001"
      resolvedAt: null
      createdAt: timestamp

  /elections
    /{electionId}
      estateId: "estate_001"
      title: "Estate Chairman Election 2026"
      openAt: timestamp
      closeAt: timestamp
      status: "open"      // draft | open | closed | results_published
      candidates: []
      eligibilityRule: "cleared_levy"

  /votes
    /{voteId}
      electionId: "election_001"
      residentId: "resident_001"  // hashed for anonymity
      candidateId: "candidate_001"
      timestamp: timestamp

  /staff
    /{staffId}
      residentId: "resident_001"
      estateId: "estate_001"
      name: "Mama Fatima"
      role: "House Help"
      phone: "+2348055667788"
      idType: "National ID"
      idNumber: "12345678901"
      photoUrl: null
      workDays: [1,1,1,1,1,0,0]
      entryFrom: "07:00"
      entryUntil: "18:00"
      qrToken: "staff_qr_token"
      isActive: true
      createdAt: timestamp

  /announcements
    /{announcementId}
      estateId: "estate_001"
      authorId: "admin_001"
      title: "Generator Maintenance Notice"
      body: "..."
      category: "official"
      isPinned: false
      createdAt: timestamp

  /messages
    /{estateId}
      /block_{blockId}
        /{messageId}
          senderId: "resident_001"
          senderName: "Emeka"
          body: "Is the generator on?"
          timestamp: timestamp

  /polls
    /{pollId}
      estateId: "estate_001"
      question: "Best generator schedule for Q2?"
      options: []
      createdBy: "admin_001"
      closeAt: timestamp
      status: "active"

  /pollVotes
    /{pollId}
      /{residentId}: optionIndex

  /marketplace
    /{listingId}
      estateId: "estate_001"
      sellerId: "resident_001"
      title: "Dining chairs set (6)"
      price: 85000
      condition: "Good"
      description: ""
      imageUrls: []
      status: "available"
      createdAt: timestamp

  /notifications
    /{residentId}
      /{notifId}
        type: "sos" | "visitor" | "payment" | "levy" | "announcement"
        title: "Visitor Arrived"
        body: "John Eze is at the gate"
        isRead: false
        data: {}
        createdAt: timestamp

═══════════════════════════════════════════════════════════════════
  FIREBASE SECURITY RULES (database.rules.json)
═══════════════════════════════════════════════════════════════════

{
  "rules": {
    "oderasafe": {
      "estates": {
        "$estateId": {
          ".read": "auth != null && root.child('oderasafe/residents/' + auth.uid + '/estateId').val() === $estateId || root.child('oderasafe/guards/' + auth.uid + '/estateId').val() === $estateId",
          ".write": "auth != null && root.child('oderasafe/admins/' + auth.uid + '/estateId').val() === $estateId"
        }
      },
      "residents": {
        "$residentId": {
          ".read": "$residentId === auth.uid || root.child('oderasafe/admins/' + auth.uid).exists()",
          ".write": "root.child('oderasafe/admins/' + auth.uid).exists()"
        }
      },
      "visitors": {
        "$visitorId": {
          ".read": "auth != null",
          ".write": "auth != null"
        }
      },
      "messages": {
        "$estateId": {
          "$block": {
            ".read": "auth != null",
            ".write": "auth != null",
            "$messageId": {
              ".validate": "newData.child('senderId').val() === auth.uid"
            }
          }
        }
      },
      "votes": {
        "$electionId": {
          ".read": "root.child('oderasafe/admins/' + auth.uid).exists()",
          "$voteId": {
            ".write": "auth != null && !data.exists()"
          }
        }
      }
    }
  }
}
*/
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: middleware/auth.js
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Auth Middleware
 * Firebase token verification + role-based access control
 */

const { auth, db } = require('../config/firebase');

// ─── Verify Firebase ID Token ──────────────────────────────────────
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = header.split('Bearer ')[1];
    const decoded = await auth.verifyIdToken(token);
    req.user = decoded;

    // Attach role + estateId from DB
    const [resSnap, guardSnap, adminSnap] = await Promise.all([
      db.ref(`oderasafe/residents/${decoded.uid}`).once('value'),
      db.ref(`oderasafe/guards/${decoded.uid}`).once('value'),
      db.ref(`oderasafe/admins/${decoded.uid}`).once('value'),
    ]);

    if (adminSnap.exists()) {
      req.role = 'admin';
      req.estateId = adminSnap.val().estateId;
      req.profile = adminSnap.val();
    } else if (guardSnap.exists()) {
      req.role = 'guard';
      req.estateId = guardSnap.val().estateId;
      req.profile = guardSnap.val();
    } else if (resSnap.exists()) {
      req.role = 'resident';
      req.estateId = resSnap.val().estateId;
      req.profile = resSnap.val();
    } else {
      return res.status(403).json({ error: 'User profile not found' });
    }

    next();
  } catch (err) {
    if (err.code === 'auth/id-token-expired') {
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// ─── Role Guards ───────────────────────────────────────────────────
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.role)) {
    return res.status(403).json({
      error: `Access denied. Required role: ${roles.join(' or ')}`,
      yourRole: req.role
    });
  }
  next();
};

const requireAdmin  = requireRole('admin');
const requireGuard  = requireRole('guard', 'admin');
const requireResident = requireRole('resident', 'admin');

// ─── Same-Estate Guard ─────────────────────────────────────────────
// Ensures a user can only access data from their own estate
const requireSameEstate = (estateIdParam = 'estateId') => (req, res, next) => {
  const paramEstate = req.params[estateIdParam] || req.body[estateIdParam];
  if (paramEstate && paramEstate !== req.estateId) {
    return res.status(403).json({ error: 'Cross-estate access denied' });
  }
  next();
};

// ─── Levy-Cleared Guard ────────────────────────────────────────────
// Used for election voting eligibility
const requireLevyCleared = async (req, res, next) => {
  try {
    const snap = await db
      .ref(`oderasafe/levies`)
      .orderByChild('residentId')
      .equalTo(req.user.uid)
      .once('value');

    const levies = snap.val() || {};
    const hasOverdue = Object.values(levies).some(
      l => l.status === 'overdue' && !l.paidAt
    );

    if (hasOverdue) {
      return res.status(403).json({
        error: 'Levy clearance required to perform this action',
        code: 'LEVY_NOT_CLEARED'
      });
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  authenticate,
  requireRole,
  requireAdmin,
  requireGuard,
  requireResident,
  requireSameEstate,
  requireLevyCleared,
};
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: routes/auth.js
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Auth Routes
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/refresh
 * POST /api/auth/fcm-token
 * GET  /api/auth/me
 * POST /api/auth/logout
 */

const router = require('express').Router();
const { auth, db } = require('../config/firebase');
const { authenticate } = require('../middleware/auth');
const { nanoid } = require('nanoid');

// POST /api/auth/register — Called by admin when onboarding a new resident
router.post('/register', authenticate, async (req, res, next) => {
  try {
    const { name, email, phone, houseNumber, block, role = 'resident' } = req.body;

    if (!name || !email || !phone || !houseNumber) {
      return res.status(400).json({ error: 'name, email, phone, houseNumber required' });
    }

    // Create Firebase Auth user
    const userRecord = await auth.createUser({
      email,
      displayName: name,
      phoneNumber: phone,
      emailVerified: false,
    });

    // Set custom claims for role
    await auth.setCustomUserClaims(userRecord.uid, {
      role,
      estateId: req.estateId,
    });

    const profileData = {
      uid: userRecord.uid,
      estateId: req.estateId,
      name,
      email,
      phone,
      houseNumber,
      block,
      isActive: true,
      onboardedAt: Date.now(),
      onboardedBy: req.user.uid,
      fcmToken: null,
    };

    const collection = role === 'guard' ? 'guards' : role === 'admin' ? 'admins' : 'residents';
    await db.ref(`oderasafe/${collection}/${userRecord.uid}`).set(profileData);

    // Create initial levy record for the current month
    if (role === 'resident') {
      const month = new Date().toISOString().slice(0, 7);
      const levyId = `levy_${nanoid(10)}`;
      await db.ref(`oderasafe/levies/${levyId}`).set({
        estateId: req.estateId,
        residentId: userRecord.uid,
        amount: 45000,
        month,
        dueDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).getTime(),
        paidAt: null,
        paymentId: null,
        status: 'unpaid',
      });
    }

    // Send welcome push notification
    await sendWelcomeNotif(userRecord.uid, name, req.estateId);

    res.status(201).json({
      message: 'User registered successfully',
      uid: userRecord.uid,
      role,
    });
  } catch (err) {
    if (err.code === 'auth/email-already-exists') {
      return res.status(409).json({ error: 'Email already registered' });
    }
    next(err);
  }
});

// GET /api/auth/me — Return current user profile
router.get('/me', authenticate, async (req, res) => {
  res.json({
    uid: req.user.uid,
    role: req.role,
    estateId: req.estateId,
    profile: req.profile,
  });
});

// POST /api/auth/fcm-token — Update device FCM token for push notifs
router.post('/fcm-token', authenticate, async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'token required' });

    const collection = req.role === 'guard' ? 'guards' : req.role === 'admin' ? 'admins' : 'residents';
    await db.ref(`oderasafe/${collection}/${req.user.uid}/fcmToken`).set(token);

    res.json({ message: 'FCM token updated' });
  } catch (err) { next(err); }
});

// POST /api/auth/logout — Revoke refresh tokens
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await auth.revokeRefreshTokens(req.user.uid);
    res.json({ message: 'Logged out successfully' });
  } catch (err) { next(err); }
});

// ─── Helper ─────────────────────────────────────────────────────
async function sendWelcomeNotif(uid, name, estateId) {
  const notifId = `notif_${nanoid(10)}`;
  await db.ref(`oderasafe/notifications/${uid}/${notifId}`).set({
    type: 'system',
    title: 'Welcome to OderaSafe™',
    body: `Hi ${name.split(' ')[0]}! Your account is active. Explore the app to get started.`,
    isRead: false,
    data: { estateId },
    createdAt: Date.now(),
  });
}

module.exports = router;
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: routes/visitors.js
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Visitors & QR Routes
 * POST /api/visitors          — Create visitor invitation + QR
 * GET  /api/visitors          — List my visitors (resident)
 * GET  /api/visitors/queue    — Gate queue (guard)
 * POST /api/visitors/:id/scan — Guard scans QR at gate
 * POST /api/visitors/:id/deny — Guard denies entry
 * GET  /api/visitors/log      — Entry/exit log
 * DELETE /api/visitors/:id    — Cancel invitation
 */

const router  = require('express').Router();
const QRCode  = require('qrcode');
const crypto  = require('crypto');
const { nanoid } = require('nanoid');
const { db, messaging } = require('../config/firebase');
const { authenticate, requireResident, requireGuard } = require('../middleware/auth');

// ─── Create Visitor Invitation ─────────────────────────────────────
router.post('/', authenticate, requireResident, async (req, res, next) => {
  try {
    const { name, phone, purpose, plateNumber, validFrom, validUntil, maxEntries = 1 } = req.body;

    if (!name || !purpose || !validUntil) {
      return res.status(400).json({ error: 'name, purpose, validUntil required' });
    }

    const visitorId = `visitor_${nanoid(12)}`;
    const qrToken   = crypto.randomBytes(32).toString('hex');

    // Generate QR image (base64)
    const qrPayload = JSON.stringify({
      token: qrToken,
      estateId: req.estateId,
      visitorId,
    });
    const qrBase64 = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      width: 300,
      margin: 2,
      color: { dark: '#0E0F1A', light: '#FFFFFF' },
    });

    const visitor = {
      visitorId,
      residentId: req.user.uid,
      estateId: req.estateId,
      name,
      phone: phone || null,
      purpose,
      plateNumber: plateNumber || null,
      qrToken,
      qrBase64,
      validFrom: validFrom || Date.now(),
      validUntil: new Date(validUntil).getTime(),
      maxEntries,
      entriesUsed: 0,
      status: 'approved',
      createdAt: Date.now(),
    };

    await db.ref(`oderasafe/visitors/${visitorId}`).set(visitor);

    // Notify gate guards
    await notifyGuards(req.estateId, {
      title: '🔑 Visitor Expected',
      body: `${name} (${purpose}) expected — ${req.profile.houseNumber}`,
      data: { type: 'visitor_incoming', visitorId },
    });

    // If phone given, would trigger SMS via Termii here
    // await sendSMS(phone, `Your OderaSafe pass: show this token at ${req.profile.estateId} gate: ${qrToken.slice(0,8).toUpperCase()}`)

    res.status(201).json({
      message: 'Visitor invitation created',
      visitorId,
      qrBase64,
      validUntil: visitor.validUntil,
    });
  } catch (err) { next(err); }
});

// ─── List My Visitors ──────────────────────────────────────────────
router.get('/', authenticate, async (req, res, next) => {
  try {
    const snap = await db
      .ref('oderasafe/visitors')
      .orderByChild('residentId')
      .equalTo(req.user.uid)
      .once('value');

    const visitors = [];
    snap.forEach(child => {
      const v = child.val();
      // Don't send qrBase64 in list (large payload) — only on individual fetch
      const { qrBase64, qrToken, ...safe } = v;
      visitors.push(safe);
    });

    // Sort newest first
    visitors.sort((a, b) => b.createdAt - a.createdAt);
    res.json({ visitors });
  } catch (err) { next(err); }
});

// ─── Gate Queue (for guards) ───────────────────────────────────────
router.get('/queue', authenticate, requireGuard, async (req, res, next) => {
  try {
    const now = Date.now();
    const snap = await db
      .ref('oderasafe/visitors')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .once('value');

    const queue = [];
    snap.forEach(child => {
      const v = child.val();
      if (
        v.status === 'approved' &&
        v.validUntil > now &&
        v.entriesUsed < v.maxEntries
      ) {
        const { qrBase64, qrToken, ...safe } = v;
        queue.push(safe);
      }
    });

    queue.sort((a, b) => a.validFrom - b.validFrom);
    res.json({ queue });
  } catch (err) { next(err); }
});

// ─── Scan QR / Allow Entry ─────────────────────────────────────────
router.post('/:visitorId/scan', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { visitorId } = req.params;
    const { qrToken, direction = 'in' } = req.body;

    if (!qrToken) return res.status(400).json({ error: 'qrToken required' });

    const snap = await db.ref(`oderasafe/visitors/${visitorId}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Visitor not found' });

    const visitor = snap.val();
    const now = Date.now();

    // Validations
    if (visitor.estateId !== req.estateId) return res.status(403).json({ error: 'Wrong estate' });
    if (visitor.qrToken !== qrToken)       return res.status(403).json({ error: 'Invalid QR token' });
    if (visitor.validUntil < now)           return res.status(400).json({ error: 'QR code expired' });
    if (visitor.status === 'blacklisted')   return res.status(403).json({ error: 'Visitor is blacklisted' });

    if (direction === 'in' && visitor.entriesUsed >= visitor.maxEntries && visitor.maxEntries !== 0) {
      return res.status(400).json({ error: 'Entry limit reached for this pass' });
    }

    // Update entry count
    if (direction === 'in') {
      await db.ref(`oderasafe/visitors/${visitorId}/entriesUsed`).set(visitor.entriesUsed + 1);
    }

    // Log gate entry
    const logId = `log_${nanoid(12)}`;
    await db.ref(`oderasafe/gateLog/${logId}`).set({
      estateId: req.estateId,
      visitorId,
      residentId: visitor.residentId,
      guardId: req.user.uid,
      gateId: req.profile.assignedGate || 'gate_main',
      type: direction,
      name: visitor.name,
      plateNumber: visitor.plateNumber,
      notes: '',
      timestamp: now,
    });

    // Notify resident
    await notifyResident(visitor.residentId, {
      title: direction === 'in' ? '🔔 Visitor Arrived' : '👋 Visitor Left',
      body: `${visitor.name} has ${direction === 'in' ? 'entered' : 'exited'} the estate`,
      data: { type: 'visitor_gate', visitorId, direction },
    });

    res.json({
      message: `Entry ${direction === 'in' ? 'allowed' : 'exit logged'}`,
      visitor: { name: visitor.name, purpose: visitor.purpose },
      logId,
    });
  } catch (err) { next(err); }
});

// ─── Deny Entry ────────────────────────────────────────────────────
router.post('/:visitorId/deny', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { visitorId } = req.params;
    const { reason = 'Denied by guard' } = req.body;

    const logId = `log_${nanoid(12)}`;
    await db.ref(`oderasafe/gateLog/${logId}`).set({
      estateId: req.estateId,
      visitorId: visitorId || 'unknown',
      guardId: req.user.uid,
      gateId: req.profile.assignedGate || 'gate_main',
      type: 'denied',
      name: req.body.name || 'Unknown',
      plateNumber: req.body.plateNumber || null,
      notes: reason,
      timestamp: Date.now(),
    });

    res.json({ message: 'Entry denied and logged', logId });
  } catch (err) { next(err); }
});

// ─── Entry Log ─────────────────────────────────────────────────────
router.get('/log', authenticate, async (req, res, next) => {
  try {
    const { limit = 50, date } = req.query;
    const snap = await db
      .ref('oderasafe/gateLog')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .limitToLast(parseInt(limit))
      .once('value');

    const logs = [];
    snap.forEach(child => logs.push({ id: child.key, ...child.val() }));
    logs.sort((a, b) => b.timestamp - a.timestamp);

    // Filter by date if provided
    const filtered = date
      ? logs.filter(l => new Date(l.timestamp).toDateString() === new Date(date).toDateString())
      : logs;

    res.json({ logs: filtered });
  } catch (err) { next(err); }
});

// ─── Cancel / Delete Invitation ────────────────────────────────────
router.delete('/:visitorId', authenticate, async (req, res, next) => {
  try {
    const { visitorId } = req.params;
    const snap = await db.ref(`oderasafe/visitors/${visitorId}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });

    const visitor = snap.val();
    if (visitor.residentId !== req.user.uid && req.role !== 'admin') {
      return res.status(403).json({ error: 'Not your visitor' });
    }

    await db.ref(`oderasafe/visitors/${visitorId}/status`).set('cancelled');
    res.json({ message: 'Invitation cancelled' });
  } catch (err) { next(err); }
});

// ─── Helpers ───────────────────────────────────────────────────────
async function notifyGuards(estateId, payload) {
  const snap = await db
    .ref('oderasafe/guards')
    .orderByChild('estateId')
    .equalTo(estateId)
    .once('value');

  const tokens = [];
  snap.forEach(child => {
    const g = child.val();
    if (g.isOnDuty && g.fcmToken) tokens.push(g.fcmToken);
  });

  if (!tokens.length) return;
  await messaging.sendEachForMulticast({ tokens, notification: { title: payload.title, body: payload.body }, data: payload.data });
}

async function notifyResident(residentId, payload) {
  const snap = await db.ref(`oderasafe/residents/${residentId}`).once('value');
  const resident = snap.val();
  if (!resident?.fcmToken) return;

  await messaging.send({
    token: resident.fcmToken,
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
  });

  const { nanoid: nid } = require('nanoid');
  const notifId = `notif_${nid(10)}`;
  await db.ref(`oderasafe/notifications/${residentId}/${notifId}`).set({
    ...payload,
    isRead: false,
    createdAt: Date.now(),
  });
}

module.exports = router;
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: routes/payments.js
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Payments & Levy Routes
 * POST /api/payments/initiate        — Start Paystack transaction
 * POST /api/payments/webhook         — Paystack webhook (auto-confirm)
 * POST /api/payments/confirm-transfer — Manual bank transfer confirmation
 * GET  /api/payments/my              — Resident payment history
 * GET  /api/payments/levies/my       — Resident levy status
 * GET  /api/payments/summary         — Admin: estate financial summary
 * POST /api/payments/levies/generate — Admin: generate monthly levies
 * POST /api/payments/reminders       — Admin: send overdue reminders
 */

const router   = require('express').Router();
const axios    = require('axios');
const crypto   = require('crypto');
const { nanoid } = require('nanoid');
const { db, messaging } = require('../config/firebase');
const { authenticate, requireAdmin, requireResident } = require('../middleware/auth');

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE   = 'https://api.paystack.co';

// ─── Initiate Paystack Payment ─────────────────────────────────────
router.post('/initiate', authenticate, async (req, res, next) => {
  try {
    const { levyId, amount, method = 'card' } = req.body;
    if (!levyId || !amount) return res.status(400).json({ error: 'levyId and amount required' });

    const levySnap = await db.ref(`oderasafe/levies/${levyId}`).once('value');
    if (!levySnap.exists()) return res.status(404).json({ error: 'Levy not found' });

    const levy = levySnap.val();
    if (levy.residentId !== req.user.uid) return res.status(403).json({ error: 'Not your levy' });
    if (levy.status === 'paid') return res.status(400).json({ error: 'Already paid' });

    const reference = `OS-${req.estateId.slice(-4).toUpperCase()}-${nanoid(8).toUpperCase()}`;

    // Create pending payment record
    const paymentId = `pay_${nanoid(12)}`;
    const payment = {
      paymentId,
      estateId: req.estateId,
      residentId: req.user.uid,
      levyId,
      amount,
      currency: 'NGN',
      type: 'levy',
      description: `Service Levy — ${levy.month}`,
      status: 'pending',
      method,
      reference,
      paystackRef: null,
      confirmedAt: null,
      createdAt: Date.now(),
    };

    await db.ref(`oderasafe/payments/${paymentId}`).set(payment);

    if (method === 'card' || method === 'transfer') {
      // Initialise Paystack transaction
      const residentSnap = await db.ref(`oderasafe/residents/${req.user.uid}`).once('value');
      const resident = residentSnap.val();

      const paystackRes = await axios.post(
        `${PAYSTACK_BASE}/transaction/initialize`,
        {
          email: resident.email,
          amount: amount * 100, // Paystack uses kobo
          reference,
          channels: method === 'transfer' ? ['bank_transfer'] : ['card', 'bank', 'ussd'],
          metadata: {
            paymentId,
            levyId,
            residentId: req.user.uid,
            estateId: req.estateId,
            houseNumber: resident.houseNumber,
          },
          callback_url: `${process.env.APP_URL}/payment/callback`,
        },
        { headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` } }
      );

      await db.ref(`oderasafe/payments/${paymentId}/paystackRef`).set(
        paystackRes.data.data.reference
      );

      return res.json({
        message: 'Payment initiated',
        paymentId,
        reference,
        authorizationUrl: paystackRes.data.data.authorization_url,
        accessCode: paystackRes.data.data.access_code,
      });
    }

    // USSD — return bank details
    res.json({
      message: 'Bank transfer details',
      paymentId,
      reference,
      bankDetails: {
        accountNumber: '0123456789',
        bankName: 'Zenith Bank',
        accountName: 'Odera Estate Management Ltd',
        amount,
        narration: reference,
      },
    });
  } catch (err) { next(err); }
});

// ─── Paystack Webhook ──────────────────────────────────────────────
// Receives charge.success events from Paystack
router.post('/webhook', async (req, res, next) => {
  try {
    // Verify Paystack signature
    const hash = crypto
      .createHmac('sha512', PAYSTACK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (hash !== req.headers['x-paystack-signature']) {
      return res.status(401).json({ error: 'Invalid signature' });
    }

    const { event, data } = req.body;
    if (event !== 'charge.success') return res.sendStatus(200);

    const { metadata, reference, amount } = data;
    const { paymentId, levyId, residentId, estateId } = metadata;

    await confirmPayment({ paymentId, levyId, residentId, estateId, reference, amount: amount / 100 });

    res.sendStatus(200);
  } catch (err) {
    console.error('[WEBHOOK ERROR]', err.message);
    res.sendStatus(200); // Always 200 to Paystack
  }
});

// ─── Manual Bank Transfer Confirmation ────────────────────────────
// Resident marks as sent; admin/system verifies and confirms
router.post('/confirm-transfer', authenticate, async (req, res, next) => {
  try {
    const { paymentId } = req.body;
    if (!paymentId) return res.status(400).json({ error: 'paymentId required' });

    const snap = await db.ref(`oderasafe/payments/${paymentId}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Payment not found' });

    const payment = snap.val();
    if (payment.residentId !== req.user.uid && req.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // In production: webhook handles this automatically
    // For manual override by admin:
    if (req.role === 'admin') {
      await confirmPayment({
        paymentId,
        levyId: payment.levyId,
        residentId: payment.residentId,
        estateId: payment.estateId,
        reference: payment.reference,
        amount: payment.amount,
      });
      return res.json({ message: 'Payment confirmed by admin' });
    }

    // Resident marks as sent — pending admin verification
    await db.ref(`oderasafe/payments/${paymentId}/status`).set('pending_verification');
    res.json({ message: 'Payment marked as sent. Will be verified within 15 minutes.' });
  } catch (err) { next(err); }
});

// ─── Get My Payments ───────────────────────────────────────────────
router.get('/my', authenticate, async (req, res, next) => {
  try {
    const snap = await db
      .ref('oderasafe/payments')
      .orderByChild('residentId')
      .equalTo(req.user.uid)
      .once('value');

    const payments = [];
    snap.forEach(child => {
      const { paystackRef, ...safe } = child.val();
      payments.push({ id: child.key, ...safe });
    });

    payments.sort((a, b) => b.createdAt - a.createdAt);
    res.json({ payments });
  } catch (err) { next(err); }
});

// ─── Get My Levies ─────────────────────────────────────────────────
router.get('/levies/my', authenticate, async (req, res, next) => {
  try {
    const snap = await db
      .ref('oderasafe/levies')
      .orderByChild('residentId')
      .equalTo(req.user.uid)
      .once('value');

    const levies = [];
    snap.forEach(child => levies.push({ id: child.key, ...child.val() }));
    levies.sort((a, b) => b.dueDate - a.dueDate);

    const outstanding = levies.filter(l => l.status !== 'paid').reduce((sum, l) => sum + l.amount, 0);
    res.json({ levies, outstanding });
  } catch (err) { next(err); }
});

// ─── Admin: Estate Financial Summary ──────────────────────────────
router.get('/summary', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);

    const [levySnap, paymentSnap] = await Promise.all([
      db.ref('oderasafe/levies').orderByChild('estateId').equalTo(req.estateId).once('value'),
      db.ref('oderasafe/payments').orderByChild('estateId').equalTo(req.estateId).once('value'),
    ]);

    const levies = [];
    levySnap.forEach(c => levies.push(c.val()));
    const monthLevies = levies.filter(l => l.month === month);

    const totalLevied  = monthLevies.reduce((s, l) => s + l.amount, 0);
    const totalPaid    = monthLevies.filter(l => l.status === 'paid').reduce((s, l) => s + l.amount, 0);
    const outstanding  = totalLevied - totalPaid;
    const defaulters   = monthLevies.filter(l => l.status !== 'paid').length;
    const collectionRate = totalLevied > 0 ? Math.round((totalPaid / totalLevied) * 100) : 0;

    const payments = [];
    paymentSnap.forEach(c => payments.push(c.val()));

    res.json({
      month,
      totalLevied,
      totalPaid,
      outstanding,
      defaulters,
      collectionRate,
      recentPayments: payments
        .filter(p => p.status === 'confirmed')
        .sort((a, b) => b.confirmedAt - a.confirmedAt)
        .slice(0, 10),
    });
  } catch (err) { next(err); }
});

// ─── Admin: Generate Monthly Levies ───────────────────────────────
router.post('/levies/generate', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { month, amount, dueDate } = req.body;
    if (!month || !amount || !dueDate) return res.status(400).json({ error: 'month, amount, dueDate required' });

    // Get all active residents in estate
    const snap = await db
      .ref('oderasafe/residents')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .once('value');

    const batch = [];
    snap.forEach(child => {
      const r = child.val();
      if (!r.isActive) return;

      const levyId = `levy_${nanoid(10)}`;
      batch.push(
        db.ref(`oderasafe/levies/${levyId}`).set({
          estateId: req.estateId,
          residentId: child.key,
          amount,
          month,
          dueDate: new Date(dueDate).getTime(),
          paidAt: null,
          paymentId: null,
          status: 'unpaid',
        })
      );
    });

    await Promise.all(batch);
    res.json({ message: `${batch.length} levy records generated for ${month}`, count: batch.length });
  } catch (err) { next(err); }
});

// ─── Admin: Send Payment Reminders ────────────────────────────────
router.post('/reminders', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { month } = req.body;
    const targetMonth = month || new Date().toISOString().slice(0, 7);

    const snap = await db
      .ref('oderasafe/levies')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .once('value');

    let sent = 0;
    const promises = [];

    snap.forEach(child => {
      const levy = child.val();
      if (levy.month !== targetMonth || levy.status === 'paid') return;

      promises.push(
        (async () => {
          const resSnap = await db.ref(`oderasafe/residents/${levy.residentId}`).once('value');
          const resident = resSnap.val();
          if (!resident?.fcmToken) return;

          const isOverdue = Date.now() > levy.dueDate;
          await messaging.send({
            token: resident.fcmToken,
            notification: {
              title: isOverdue ? '⚠️ Overdue Levy Payment' : '💳 Levy Payment Reminder',
              body: `₦${levy.amount.toLocaleString()} ${isOverdue ? 'is overdue' : 'is due soon'}. Tap to pay now.`,
            },
            data: { type: 'levy_reminder', levyId: child.key },
          });
          sent++;
        })()
      );
    });

    await Promise.all(promises);
    res.json({ message: `Reminders sent to ${sent} residents` });
  } catch (err) { next(err); }
});

// ─── Internal: Confirm Payment ─────────────────────────────────────
async function confirmPayment({ paymentId, levyId, residentId, estateId, reference, amount }) {
  const now = Date.now();

  await Promise.all([
    db.ref(`oderasafe/payments/${paymentId}`).update({
      status: 'confirmed',
      confirmedAt: now,
      paystackRef: reference,
    }),
    db.ref(`oderasafe/levies/${levyId}`).update({
      status: 'paid',
      paidAt: now,
      paymentId,
    }),
  ]);

  // Notify resident
  const resSnap = await db.ref(`oderasafe/residents/${residentId}`).once('value');
  const resident = resSnap.val();
  if (resident?.fcmToken) {
    await messaging.send({
      token: resident.fcmToken,
      notification: {
        title: '✅ Payment Confirmed',
        body: `₦${amount.toLocaleString()} received. Thank you, ${resident.name.split(' ')[0]}!`,
      },
      data: { type: 'payment_confirmed', paymentId, reference },
    });
  }

  // Notify admin
  const { nanoid: nid } = require('nanoid');
  const adminSnap = await db
    .ref('oderasafe/admins')
    .orderByChild('estateId')
    .equalTo(estateId)
    .once('value');

  adminSnap.forEach(child => {
    const admin = child.val();
    if (admin.fcmToken) {
      messaging.send({
        token: admin.fcmToken,
        notification: {
          title: '💰 Payment Received',
          body: `${resident?.name} — ₦${amount.toLocaleString()} confirmed`,
        },
        data: { type: 'payment_received', paymentId },
      }).catch(() => {});
    }
  });
}

module.exports = router;
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: routes/incidents.js (SOS + Guards + Notifications)
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — SOS, Incidents & Guards Routes
 * POST /api/incidents/sos         — Trigger emergency SOS
 * POST /api/incidents             — File incident report
 * GET  /api/incidents             — List incidents (admin/guard)
 * PATCH /api/incidents/:id/status — Update incident status
 *
 * GET  /api/guards                — List guards + status (admin)
 * PATCH /api/guards/:id/duty     — Toggle on/off duty
 * POST /api/guards/checkin        — Guard scans patrol checkpoint
 * GET  /api/guards/patrols        — Today's patrol summary
 *
 * GET  /api/notifications         — Get my notifications
 * PATCH /api/notifications/:id/read — Mark as read
 */

const router    = require('express').Router();
const { nanoid } = require('nanoid');
const { db, messaging } = require('../config/firebase');
const { authenticate, requireAdmin, requireGuard } = require('../middleware/auth');

// ═══════════════ SOS ═══════════════════════════════════════════════

const incidentRouter = require('express').Router();

// POST /api/incidents/sos
incidentRouter.post('/sos', authenticate, async (req, res, next) => {
  try {
    const { lat, lng, type = 'resident', audioUrl, videoUrl } = req.body;

    const sosId = `sos_${nanoid(12)}`;
    const sos = {
      sosId,
      estateId: req.estateId,
      triggeredBy: req.user.uid,
      triggeredByRole: req.role,
      type,
      location: lat && lng ? { lat, lng } : null,
      audioUrl: audioUrl || null,
      videoUrl: videoUrl || null,
      respondedAt: null,
      guardDispatched: null,
      resolvedAt: null,
      createdAt: Date.now(),
    };

    await db.ref(`oderasafe/sos/${sosId}`).set(sos);

    // Find nearest on-duty guard and notify ALL guards + admin
    const guardSnap = await db
      .ref('oderasafe/guards')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .once('value');

    const tokens = [];
    let nearestGuard = null;

    guardSnap.forEach(child => {
      const g = child.val();
      if (!g.isOnDuty) return;
      if (g.fcmToken) tokens.push(g.fcmToken);
      if (!nearestGuard) nearestGuard = child.key; // In production: geo-distance calc
    });

    if (nearestGuard) {
      await db.ref(`oderasafe/sos/${sosId}/guardDispatched`).set(nearestGuard);
    }

    // Blast to all on-duty guards
    if (tokens.length) {
      await messaging.sendEachForMulticast({
        tokens,
        notification: {
          title: '🚨 SOS ALERT — Respond Immediately',
          body: `Emergency triggered${req.profile?.houseNumber ? ' at House ' + req.profile.houseNumber : ''}. Respond NOW.`,
        },
        data: { type: 'sos', sosId, priority: 'critical' },
        android: { priority: 'high', notification: { channelId: 'sos_channel', sound: 'sos_alarm' } },
        apns: { payload: { aps: { sound: 'sos_alarm.caf', badge: 1, contentAvailable: true } } },
      });
    }

    // Notify admin
    const adminSnap = await db.ref('oderasafe/admins').orderByChild('estateId').equalTo(req.estateId).once('value');
    adminSnap.forEach(child => {
      const a = child.val();
      if (a.fcmToken) {
        messaging.send({
          token: a.fcmToken,
          notification: { title: '🚨 SOS TRIGGERED', body: `Emergency at ${req.profile?.houseNumber || 'Unknown location'}` },
          data: { type: 'sos', sosId },
        }).catch(() => {});
      }
    });

    // Create incident record automatically
    const incidentId = `inc_${nanoid(12)}`;
    await db.ref(`oderasafe/incidents/${incidentId}`).set({
      estateId: req.estateId,
      reportedBy: req.user.uid,
      type: 'security',
      description: 'SOS triggered by ' + (req.role === 'guard' ? 'guard' : 'resident'),
      severity: 'critical',
      sosId,
      status: 'open',
      assignedTo: nearestGuard,
      mediaUrls: [audioUrl, videoUrl].filter(Boolean),
      timeline: [{ action: 'SOS triggered', by: req.user.uid, at: Date.now() }],
      createdAt: Date.now(),
      resolvedAt: null,
    });

    res.json({
      message: 'SOS sent. Guards have been alerted.',
      sosId,
      guardsAlerted: tokens.length,
      guardDispatched: nearestGuard,
    });
  } catch (err) { next(err); }
});

// POST /api/incidents — File incident report
incidentRouter.post('/', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { type, description, severity = 'medium', location, mediaUrls = [] } = req.body;
    if (!type || !description) return res.status(400).json({ error: 'type and description required' });

    const incidentId = `inc_${nanoid(12)}`;
    await db.ref(`oderasafe/incidents/${incidentId}`).set({
      estateId: req.estateId,
      reportedBy: req.user.uid,
      type, description, severity, location,
      status: 'open',
      assignedTo: req.user.uid,
      mediaUrls,
      timeline: [{ action: 'Incident filed', by: req.user.uid, at: Date.now() }],
      createdAt: Date.now(),
      resolvedAt: null,
    });

    // Notify admin
    const adminSnap = await db.ref('oderasafe/admins').orderByChild('estateId').equalTo(req.estateId).once('value');
    adminSnap.forEach(child => {
      const a = child.val();
      if (a.fcmToken) {
        messaging.send({
          token: a.fcmToken,
          notification: { title: `🔔 New Incident — ${type}`, body: description.slice(0, 80) },
          data: { type: 'incident', incidentId },
        }).catch(() => {});
      }
    });

    res.status(201).json({ message: 'Incident reported', incidentId });
  } catch (err) { next(err); }
});

// GET /api/incidents
incidentRouter.get('/', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { status, type, limit = 30 } = req.query;
    const snap = await db
      .ref('oderasafe/incidents')
      .orderByChild('estateId')
      .equalTo(req.estateId)
      .limitToLast(parseInt(limit))
      .once('value');

    let incidents = [];
    snap.forEach(c => incidents.push({ id: c.key, ...c.val() }));
    if (status) incidents = incidents.filter(i => i.status === status);
    if (type)   incidents = incidents.filter(i => i.type === type);
    incidents.sort((a, b) => b.createdAt - a.createdAt);

    res.json({ incidents });
  } catch (err) { next(err); }
});

// PATCH /api/incidents/:id/status
incidentRouter.patch('/:id/status', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const now = Date.now();
    const ref = db.ref(`oderasafe/incidents/${req.params.id}`);
    const snap = await ref.once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });

    const incident = snap.val();
    const timeline = [...(incident.timeline || []), { action: `Status → ${status}`, notes, by: req.user.uid, at: now }];

    await ref.update({
      status,
      timeline,
      ...(status === 'resolved' && { resolvedAt: now }),
    });

    res.json({ message: 'Incident updated' });
  } catch (err) { next(err); }
});

// ═══════════════ GUARDS ════════════════════════════════════════════

const guardRouter = require('express').Router();

// GET /api/guards — All guards for estate
guardRouter.get('/', authenticate, requireGuard, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/guards').orderByChild('estateId').equalTo(req.estateId).once('value');
    const guards = [];
    snap.forEach(c => {
      const { fcmToken, ...safe } = c.val();
      guards.push({ id: c.key, ...safe });
    });
    res.json({ guards });
  } catch (err) { next(err); }
});

// PATCH /api/guards/:id/duty
guardRouter.patch('/:id/duty', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { isOnDuty } = req.body;
    if (req.params.id !== req.user.uid && req.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    await db.ref(`oderasafe/guards/${req.params.id}`).update({ isOnDuty });
    res.json({ message: `Duty status → ${isOnDuty ? 'On duty' : 'Off duty'}` });
  } catch (err) { next(err); }
});

// POST /api/guards/checkin — Scan checkpoint QR
guardRouter.post('/checkin', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { checkpointToken, patrolId, lat, lng } = req.body;

    // Verify checkpoint token
    const cpSnap = await db.ref('oderasafe/checkpoints')
      .orderByChild('qrCode').equalTo(checkpointToken).once('value');

    if (!cpSnap.exists()) return res.status(404).json({ error: 'Invalid checkpoint QR' });

    let checkpointId, checkpoint;
    cpSnap.forEach(c => { checkpointId = c.key; checkpoint = c.val(); });

    const checkinData = {
      guardId: req.user.uid,
      checkpointId,
      checkpointName: checkpoint.name,
      patrolId: patrolId || null,
      location: lat && lng ? { lat, lng } : null,
      timestamp: Date.now(),
    };

    const checkinId = `checkin_${nanoid(10)}`;
    await db.ref(`oderasafe/patrols/${patrolId || 'solo'}/checkpoints/${checkinId}`).set(checkinData);

    // Update guard performance score
    const guardSnap = await db.ref(`oderasafe/guards/${req.user.uid}`).once('value');
    const guard = guardSnap.val();
    const newScore = Math.min(100, (guard.performanceScore || 80) + 1);
    await db.ref(`oderasafe/guards/${req.user.uid}/performanceScore`).set(newScore);

    res.json({ message: `Checkpoint "${checkpoint.name}" confirmed`, checkinId, newScore });
  } catch (err) { next(err); }
});

// GET /api/guards/patrols — Today's patrols
guardRouter.get('/patrols', authenticate, requireGuard, async (req, res, next) => {
  try {
    const today = new Date().toDateString();
    const snap = await db.ref('oderasafe/patrols').orderByChild('guardId').equalTo(req.user.uid).once('value');

    const patrols = [];
    snap.forEach(c => {
      const p = c.val();
      if (new Date(p.startedAt || 0).toDateString() === today) {
        patrols.push({ id: c.key, ...p });
      }
    });

    res.json({ patrols });
  } catch (err) { next(err); }
});

// ═══════════════ NOTIFICATIONS ════════════════════════════════════

const notifRouter = require('express').Router();

// GET /api/notifications
notifRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/notifications/${req.user.uid}`)
      .orderByChild('createdAt').limitToLast(50).once('value');

    const notifs = [];
    snap.forEach(c => notifs.push({ id: c.key, ...c.val() }));
    notifs.sort((a, b) => b.createdAt - a.createdAt);

    const unreadCount = notifs.filter(n => !n.isRead).length;
    res.json({ notifications: notifs, unreadCount });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/:id/read
notifRouter.patch('/:id/read', authenticate, async (req, res, next) => {
  try {
    await db.ref(`oderasafe/notifications/${req.user.uid}/${req.params.id}/isRead`).set(true);
    res.json({ message: 'Marked as read' });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/read-all
notifRouter.patch('/read-all', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/notifications/${req.user.uid}`).once('value');
    const updates = {};
    snap.forEach(c => { updates[`${c.key}/isRead`] = true; });
    await db.ref(`oderasafe/notifications/${req.user.uid}`).update(updates);
    res.json({ message: 'All notifications marked as read' });
  } catch (err) { next(err); }
});

module.exports = { incidentRouter, guardRouter, notifRouter };
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: routes/all-routes.js (Elections · Staff · Community · Tickets · Residents · Analytics)
// ═══════════════════════════════════════════════════════════════════

/**
 * OderaSafe™ — Elections Route
 * POST /api/elections           — Admin: create election
 * GET  /api/elections/active    — Get active election
 * POST /api/elections/:id/vote  — Cast vote (levy-cleared only)
 * GET  /api/elections/:id/results — Get results (after close)
 */
const elRouter = require('express').Router();
const { nanoid } = require('nanoid');
const crypto = require('crypto');
const { db } = require('../config/firebase');
const { authenticate, requireAdmin, requireLevyCleared } = require('../middleware/auth');

elRouter.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { title, candidates, openAt, closeAt, eligibilityRule = 'cleared_levy' } = req.body;
    if (!title || !candidates?.length || !closeAt) return res.status(400).json({ error: 'title, candidates, closeAt required' });
    const electionId = `election_${nanoid(10)}`;
    await db.ref(`oderasafe/elections/${electionId}`).set({
      estateId: req.estateId, title, candidates,
      openAt: openAt ? new Date(openAt).getTime() : Date.now(),
      closeAt: new Date(closeAt).getTime(),
      status: 'open', eligibilityRule, createdAt: Date.now(),
    });
    res.status(201).json({ message: 'Election created', electionId });
  } catch (err) { next(err); }
});

elRouter.get('/active', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/elections').orderByChild('estateId').equalTo(req.estateId).once('value');
    const now = Date.now();
    let active = null;
    snap.forEach(c => {
      const e = c.val();
      if (e.status === 'open' && e.openAt <= now && e.closeAt > now) active = { id: c.key, ...e };
    });
    if (!active) return res.json({ election: null });

    // Check if current user has voted
    const voteSnap = await db.ref(`oderasafe/votes/${active.id}`).orderByChild('residentId')
      .equalTo(crypto.createHash('sha256').update(req.user.uid).digest('hex')).once('value');
    const hasVoted = voteSnap.exists();

    // Count participation (no vote totals — anonymous until close)
    const allVotesSnap = await db.ref(`oderasafe/votes/${active.id}`).once('value');
    const totalVotes = allVotesSnap.numChildren();

    res.json({ election: { ...active, hasVoted, totalVotes } });
  } catch (err) { next(err); }
});

elRouter.post('/:id/vote', authenticate, requireLevyCleared, async (req, res, next) => {
  try {
    const { candidateId } = req.body;
    if (!candidateId) return res.status(400).json({ error: 'candidateId required' });

    const elSnap = await db.ref(`oderasafe/elections/${req.params.id}`).once('value');
    if (!elSnap.exists()) return res.status(404).json({ error: 'Election not found' });
    const election = elSnap.val();
    if (election.status !== 'open' || Date.now() > election.closeAt) return res.status(400).json({ error: 'Election is closed' });
    if (!election.candidates.find(c => c.id === candidateId)) return res.status(400).json({ error: 'Invalid candidate' });

    // Anonymised voter ID — can't reverse to UID
    const anonId = crypto.createHash('sha256').update(req.user.uid + req.params.id).digest('hex');
    const voteRef = db.ref(`oderasafe/votes/${req.params.id}/${anonId}`);
    const existing = await voteRef.once('value');
    if (existing.exists()) return res.status(409).json({ error: 'You have already voted' });

    await voteRef.set({ residentId: anonId, candidateId, timestamp: Date.now() });
    res.json({ message: 'Vote cast successfully. Results will be published after the election closes.' });
  } catch (err) { next(err); }
});

elRouter.get('/:id/results', authenticate, async (req, res, next) => {
  try {
    const elSnap = await db.ref(`oderasafe/elections/${req.params.id}`).once('value');
    if (!elSnap.exists()) return res.status(404).json({ error: 'Not found' });
    const election = elSnap.val();
    if (election.status === 'open' && req.role !== 'admin') return res.status(403).json({ error: 'Results hidden until election closes' });

    const votesSnap = await db.ref(`oderasafe/votes/${req.params.id}`).once('value');
    const tally = {};
    election.candidates.forEach(c => { tally[c.id] = 0; });
    votesSnap.forEach(v => { const vd = v.val(); if (tally[vd.candidateId] !== undefined) tally[vd.candidateId]++; });

    const total = Object.values(tally).reduce((s, v) => s + v, 0);
    const results = election.candidates.map(c => ({
      ...c, votes: tally[c.id] || 0,
      percentage: total > 0 ? Math.round((tally[c.id] / total) * 100) : 0,
    })).sort((a, b) => b.votes - a.votes);

    res.json({ election: { ...election, id: req.params.id }, results, totalVotes: total, winner: results[0] });
  } catch (err) { next(err); }
});

module.exports.electionRoutes = elRouter;

// ─────────────────────────────────────────────────────────────────
/**
 * OderaSafe™ — Staff (Domestic Worker Access) Routes
 * POST /api/staff           — Add staff member
 * GET  /api/staff           — List my staff
 * DELETE /api/staff/:id     — Revoke staff access
 * GET  /api/staff/:id/qr   — Get staff QR pass
 * POST /api/staff/verify    — Guard verifies staff QR at gate
 */
const stRouter = require('express').Router();

stRouter.post('/', authenticate, async (req, res, next) => {
  try {
    const { name, role, phone, idType, idNumber, workDays, entryFrom, entryUntil } = req.body;
    if (!name || !role) return res.status(400).json({ error: 'name and role required' });
    const staffId = `staff_${nanoid(12)}`;
    const qrToken = crypto.randomBytes(24).toString('hex');
    const QRCode = require('qrcode');
    const qrBase64 = await QRCode.toDataURL(JSON.stringify({ token: qrToken, staffId, estateId: req.estateId }), {
      errorCorrectionLevel: 'H', width: 300, color: { dark: '#0E0F1A', light: '#FFFFFF' }
    });
    await db.ref(`oderasafe/staff/${staffId}`).set({
      staffId, residentId: req.user.uid, estateId: req.estateId,
      name, role, phone: phone || null, idType: idType || null, idNumber: idNumber || null,
      workDays: workDays || [1,1,1,1,1,0,0], entryFrom: entryFrom || '07:00', entryUntil: entryUntil || '18:00',
      qrToken, qrBase64, isActive: true, createdAt: Date.now(),
    });
    res.status(201).json({ message: 'Staff member added', staffId, qrBase64 });
  } catch (err) { next(err); }
});

stRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/staff').orderByChild('residentId').equalTo(req.user.uid).once('value');
    const staff = [];
    snap.forEach(c => { const { qrToken, qrBase64, ...safe } = c.val(); staff.push({ id: c.key, ...safe }); });
    res.json({ staff });
  } catch (err) { next(err); }
});

stRouter.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/staff/${req.params.id}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });
    if (snap.val().residentId !== req.user.uid && req.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    await db.ref(`oderasafe/staff/${req.params.id}/isActive`).set(false);
    res.json({ message: 'Staff access revoked' });
  } catch (err) { next(err); }
});

stRouter.get('/:id/qr', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/staff/${req.params.id}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });
    const s = snap.val();
    if (s.residentId !== req.user.uid && req.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    res.json({ qrBase64: s.qrBase64, name: s.name, workDays: s.workDays, entryFrom: s.entryFrom, entryUntil: s.entryUntil });
  } catch (err) { next(err); }
});

stRouter.post('/verify', authenticate, requireGuard, async (req, res, next) => {
  try {
    const { qrToken } = req.body;
    if (!qrToken) return res.status(400).json({ error: 'qrToken required' });
    const snap = await db.ref('oderasafe/staff').orderByChild('qrToken').equalTo(qrToken).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Invalid staff QR' });
    let staffMember;
    snap.forEach(c => { staffMember = { id: c.key, ...c.val() }; });
    if (!staffMember.isActive) return res.status(403).json({ error: 'Staff access has been revoked' });
    if (staffMember.estateId !== req.estateId) return res.status(403).json({ error: 'Wrong estate' });

    const now = new Date();
    const dayIndex = now.getDay() === 0 ? 6 : now.getDay() - 1;
    if (!staffMember.workDays[dayIndex]) return res.status(403).json({ error: `${staffMember.name} is not scheduled to work today` });

    const logId = `log_${nanoid(12)}`;
    await db.ref(`oderasafe/gateLog/${logId}`).set({
      estateId: req.estateId, staffId: staffMember.id, residentId: staffMember.residentId,
      guardId: req.user.uid, type: 'in', name: staffMember.name + ' (Staff)',
      plateNumber: 'Walk-in', notes: staffMember.role, timestamp: Date.now(),
    });
    res.json({ message: 'Staff entry approved', staff: { name: staffMember.name, role: staffMember.role }, logId });
  } catch (err) { next(err); }
});

module.exports.staffRoutes = stRouter;

// ─────────────────────────────────────────────────────────────────
/**
 * OderaSafe™ — Community Routes
 * POST /api/community/announcements     — Post announcement (admin)
 * GET  /api/community/announcements     — Get announcements
 * POST /api/community/messages          — Send chat message
 * GET  /api/community/messages/:block   — Get block chat
 * POST /api/community/polls             — Create poll (admin)
 * POST /api/community/polls/:id/vote    — Vote on poll
 * GET  /api/community/polls             — List active polls
 * POST /api/community/marketplace       — Create listing
 * GET  /api/community/marketplace       — List marketplace items
 */
const commRouter = require('express').Router();

commRouter.post('/announcements', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { title, body, category = 'general', isPinned = false } = req.body;
    if (!title || !body) return res.status(400).json({ error: 'title and body required' });
    const announcementId = `ann_${nanoid(10)}`;
    await db.ref(`oderasafe/announcements/${announcementId}`).set({
      estateId: req.estateId, authorId: req.user.uid, authorName: req.profile.name,
      title, body, category, isPinned, createdAt: Date.now(),
    });

    // Push to all residents
    const resSnap = await db.ref('oderasafe/residents').orderByChild('estateId').equalTo(req.estateId).once('value');
    const tokens = [];
    resSnap.forEach(c => { if (c.val().fcmToken) tokens.push(c.val().fcmToken); });
    if (tokens.length) {
      const { messaging } = require('../config/firebase');
      await messaging.sendEachForMulticast({
        tokens, notification: { title: `📣 ${title}`, body: body.slice(0, 100) },
        data: { type: 'announcement', announcementId },
      });
    }
    res.status(201).json({ message: 'Announcement posted', announcementId });
  } catch (err) { next(err); }
});

commRouter.get('/announcements', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/announcements').orderByChild('estateId').equalTo(req.estateId).once('value');
    const items = [];
    snap.forEach(c => items.push({ id: c.key, ...c.val() }));
    items.sort((a, b) => (b.isPinned - a.isPinned) || (b.createdAt - a.createdAt));
    res.json({ announcements: items });
  } catch (err) { next(err); }
});

commRouter.post('/messages', authenticate, async (req, res, next) => {
  try {
    const { block, body } = req.body;
    if (!block || !body) return res.status(400).json({ error: 'block and body required' });
    if (body.length > 1000) return res.status(400).json({ error: 'Message too long (max 1000 chars)' });
    const msgId = `msg_${nanoid(12)}`;
    await db.ref(`oderasafe/messages/${req.estateId}/block_${block}/${msgId}`).set({
      senderId: req.user.uid, senderName: req.profile.name,
      senderHouse: req.profile.houseNumber, body, timestamp: Date.now(),
    });
    res.status(201).json({ message: 'Message sent', msgId });
  } catch (err) { next(err); }
});

commRouter.get('/messages/:block', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/messages/${req.estateId}/block_${req.params.block}`)
      .orderByChild('timestamp').limitToLast(50).once('value');
    const messages = [];
    snap.forEach(c => messages.push({ id: c.key, ...c.val() }));
    res.json({ messages });
  } catch (err) { next(err); }
});

commRouter.post('/polls', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { question, options, closeAt } = req.body;
    if (!question || !options?.length || !closeAt) return res.status(400).json({ error: 'question, options, closeAt required' });
    const pollId = `poll_${nanoid(10)}`;
    await db.ref(`oderasafe/polls/${pollId}`).set({
      estateId: req.estateId, question, options, createdBy: req.user.uid,
      closeAt: new Date(closeAt).getTime(), status: 'active', createdAt: Date.now(),
    });
    res.status(201).json({ message: 'Poll created', pollId });
  } catch (err) { next(err); }
});

commRouter.post('/polls/:id/vote', authenticate, async (req, res, next) => {
  try {
    const { optionIndex } = req.body;
    if (optionIndex === undefined) return res.status(400).json({ error: 'optionIndex required' });
    const pollSnap = await db.ref(`oderasafe/polls/${req.params.id}`).once('value');
    if (!pollSnap.exists()) return res.status(404).json({ error: 'Poll not found' });
    const poll = pollSnap.val();
    if (poll.status !== 'active' || Date.now() > poll.closeAt) return res.status(400).json({ error: 'Poll is closed' });
    const voteRef = db.ref(`oderasafe/pollVotes/${req.params.id}/${req.user.uid}`);
    if ((await voteRef.once('value')).exists()) return res.status(409).json({ error: 'Already voted' });
    await voteRef.set(optionIndex);
    res.json({ message: 'Vote recorded' });
  } catch (err) { next(err); }
});

commRouter.get('/polls', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/polls').orderByChild('estateId').equalTo(req.estateId).once('value');
    const polls = [];
    for (const c of Object.entries(snap.val() || {})) {
      const poll = { id: c[0], ...c[1] };
      const votesSnap = await db.ref(`oderasafe/pollVotes/${c[0]}`).once('value');
      const tally = new Array(poll.options.length).fill(0);
      votesSnap.forEach(v => { const idx = v.val(); if (tally[idx] !== undefined) tally[idx]++; });
      const myVote = votesSnap.child(req.user.uid).val();
      polls.push({ ...poll, tally, totalVotes: tally.reduce((s,v)=>s+v,0), myVote });
    }
    polls.sort((a, b) => b.createdAt - a.createdAt);
    res.json({ polls });
  } catch (err) { next(err); }
});

commRouter.post('/marketplace', authenticate, async (req, res, next) => {
  try {
    const { title, price, condition, description, category, imageUrls = [] } = req.body;
    if (!title || !price) return res.status(400).json({ error: 'title and price required' });
    const listingId = `listing_${nanoid(12)}`;
    await db.ref(`oderasafe/marketplace/${listingId}`).set({
      estateId: req.estateId, sellerId: req.user.uid,
      sellerName: req.profile.name, sellerHouse: req.profile.houseNumber,
      title, price, condition, description, category, imageUrls,
      status: 'available', createdAt: Date.now(),
    });
    res.status(201).json({ message: 'Listing posted', listingId });
  } catch (err) { next(err); }
});

commRouter.get('/marketplace', authenticate, async (req, res, next) => {
  try {
    const { category, status = 'available' } = req.query;
    const snap = await db.ref('oderasafe/marketplace').orderByChild('estateId').equalTo(req.estateId).once('value');
    let items = [];
    snap.forEach(c => items.push({ id: c.key, ...c.val() }));
    if (status) items = items.filter(i => i.status === status);
    if (category) items = items.filter(i => i.category === category);
    items.sort((a, b) => b.createdAt - a.createdAt);
    res.json({ items });
  } catch (err) { next(err); }
});

module.exports.communityRoutes = commRouter;

// ─────────────────────────────────────────────────────────────────
/**
 * OderaSafe™ — Maintenance Tickets Routes
 * POST /api/tickets         — Create ticket (resident)
 * GET  /api/tickets         — List tickets
 * PATCH /api/tickets/:id    — Update ticket (assign, status, rating)
 * GET  /api/tickets/:id     — Get single ticket
 */
const tktRouter = require('express').Router();
const SLA_HOURS = { 1: 2, 2: 24, 3: 72 };

tktRouter.post('/', authenticate, async (req, res, next) => {
  try {
    const { category, description, priority = 2, location, mediaUrls = [] } = req.body;
    if (!category || !description) return res.status(400).json({ error: 'category and description required' });
    const ticketId = `tkt_${nanoid(12)}`;
    const slaDeadline = Date.now() + (SLA_HOURS[priority] || 24) * 3600 * 1000;
    await db.ref(`oderasafe/tickets/${ticketId}`).set({
      estateId: req.estateId, residentId: req.user.uid, residentHouse: req.profile.houseNumber,
      technicianId: null, category, description, priority, status: 'pending',
      location: location || req.profile.houseNumber, mediaUrls, slaDeadline,
      assignedAt: null, resolvedAt: null, residentRating: null, createdAt: Date.now(),
    });

    // Notify admin
    const adminSnap = await db.ref('oderasafe/admins').orderByChild('estateId').equalTo(req.estateId).once('value');
    adminSnap.forEach(child => {
      const a = child.val();
      if (a.fcmToken) {
        const { messaging } = require('../config/firebase');
        messaging.send({ token: a.fcmToken, notification: { title: `🔧 New P${priority} Ticket`, body: `${category}: ${description.slice(0,60)}` }, data: { type: 'ticket', ticketId } }).catch(()=>{});
      }
    });
    res.status(201).json({ message: 'Ticket submitted', ticketId, slaDeadline });
  } catch (err) { next(err); }
});

tktRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, residentId, technicianId } = req.query;
    const snap = await db.ref('oderasafe/tickets').orderByChild('estateId').equalTo(req.estateId).once('value');
    let tickets = [];
    snap.forEach(c => tickets.push({ id: c.key, ...c.val() }));
    if (req.role === 'resident') tickets = tickets.filter(t => t.residentId === req.user.uid);
    if (req.role === 'guard')    tickets = tickets.filter(t => t.technicianId === req.user.uid);
    if (status)      tickets = tickets.filter(t => t.status === status);
    if (residentId)  tickets = tickets.filter(t => t.residentId === residentId);
    if (technicianId)tickets = tickets.filter(t => t.technicianId === technicianId);
    tickets.sort((a, b) => a.priority - b.priority || b.createdAt - a.createdAt);
    res.json({ tickets });
  } catch (err) { next(err); }
});

tktRouter.patch('/:id', authenticate, async (req, res, next) => {
  try {
    const { status, technicianId, residentRating, notes, completionMedia = [] } = req.body;
    const ref = db.ref(`oderasafe/tickets/${req.params.id}`);
    const snap = await ref.once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });
    const ticket = snap.val();
    const updates = {};
    if (status) {
      updates.status = status;
      if (status === 'in_progress' && !ticket.assignedAt) updates.assignedAt = Date.now();
      if (status === 'resolved') {
        updates.resolvedAt = Date.now();
        updates.completionMedia = completionMedia;
        if (notes) updates.technicianNotes = notes;
        // Check SLA breach
        updates.slaBreach = Date.now() > ticket.slaDeadline;
      }
    }
    if (technicianId && req.role === 'admin') {
      updates.technicianId = technicianId;
      updates.assignedAt = Date.now();
      updates.status = 'assigned';
    }
    if (residentRating !== undefined) {
      if (ticket.residentId !== req.user.uid) return res.status(403).json({ error: 'Not your ticket' });
      updates.residentRating = residentRating;
      if (residentRating < 3) updates.status = 'reopened'; // Auto-reopen if low rating
    }
    await ref.update(updates);
    // Notify resident of status changes
    if (status && ticket.residentId) {
      const msgs = { assigned: 'A technician has been assigned to your issue', in_progress: 'Work has started on your issue', resolved: 'Your maintenance issue has been resolved!' };
      if (msgs[status]) {
        const rSnap = await db.ref(`oderasafe/residents/${ticket.residentId}`).once('value');
        const r = rSnap.val();
        if (r?.fcmToken) {
          const { messaging } = require('../config/firebase');
          messaging.send({ token: r.fcmToken, notification: { title: '🔧 Ticket Update', body: msgs[status] }, data: { type: 'ticket_update', ticketId: req.params.id } }).catch(()=>{});
        }
      }
    }
    res.json({ message: 'Ticket updated' });
  } catch (err) { next(err); }
});

tktRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const snap = await db.ref(`oderasafe/tickets/${req.params.id}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });
    res.json({ ticket: { id: snap.key, ...snap.val() } });
  } catch (err) { next(err); }
});

module.exports.ticketRoutes = tktRouter;

// ─────────────────────────────────────────────────────────────────
/**
 * OderaSafe™ — Residents Directory Routes
 * GET  /api/residents           — List all (admin/guard)
 * GET  /api/residents/:id       — Get single resident
 * PATCH /api/residents/:id      — Update resident (admin)
 * PATCH /api/residents/:id/status — Toggle active/inactive
 */
const resRouter = require('express').Router();

resRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { block, levyStatus, status } = req.query;
    const snap = await db.ref('oderasafe/residents').orderByChild('estateId').equalTo(req.estateId).once('value');
    let residents = [];
    snap.forEach(c => { const { fcmToken, ...safe } = c.val(); residents.push({ id: c.key, ...safe }); });
    if (block) residents = residents.filter(r => r.block === block);
    if (status) residents = residents.filter(r => r.isActive === (status === 'active'));
    residents.sort((a, b) => a.name.localeCompare(b.name));
    res.json({ residents, total: residents.length });
  } catch (err) { next(err); }
});

resRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    if (req.params.id !== req.user.uid && req.role === 'resident') return res.status(403).json({ error: 'Forbidden' });
    const snap = await db.ref(`oderasafe/residents/${req.params.id}`).once('value');
    if (!snap.exists()) return res.status(404).json({ error: 'Not found' });
    const { fcmToken, ...safe } = snap.val();
    res.json({ resident: { id: snap.key, ...safe } });
  } catch (err) { next(err); }
});

resRouter.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { name, phone, emergencyContact, houseNumber, block } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (phone) updates.phone = phone;
    if (houseNumber) updates.houseNumber = houseNumber;
    if (block) updates.block = block;
    if (emergencyContact) updates.emergencyContact = emergencyContact;
    await db.ref(`oderasafe/residents/${req.params.id}`).update(updates);
    res.json({ message: 'Resident updated' });
  } catch (err) { next(err); }
});

resRouter.patch('/:id/status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { isActive } = req.body;
    await db.ref(`oderasafe/residents/${req.params.id}/isActive`).set(isActive);
    res.json({ message: `Resident ${isActive ? 'activated' : 'deactivated'}` });
  } catch (err) { next(err); }
});

module.exports.residentRoutes = resRouter;

// ─────────────────────────────────────────────────────────────────
/**
 * OderaSafe™ — Analytics Routes (Admin Only)
 * GET /api/analytics/overview        — Estate-wide KPIs
 * GET /api/analytics/security        — Security metrics
 * GET /api/analytics/finance         — Finance breakdown
 * GET /api/analytics/maintenance     — Ticket SLA stats
 */
const analyticsRouter = require('express').Router();

analyticsRouter.get('/overview', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const [resSnap, guardSnap, ticketSnap, incidentSnap, levySnap] = await Promise.all([
      db.ref('oderasafe/residents').orderByChild('estateId').equalTo(req.estateId).once('value'),
      db.ref('oderasafe/guards').orderByChild('estateId').equalTo(req.estateId).once('value'),
      db.ref('oderasafe/tickets').orderByChild('estateId').equalTo(req.estateId).once('value'),
      db.ref('oderasafe/incidents').orderByChild('estateId').equalTo(req.estateId).once('value'),
      db.ref('oderasafe/levies').orderByChild('estateId').equalTo(req.estateId).once('value'),
    ]);

    let totalResidents = 0, activeGuards = 0;
    resSnap.forEach(() => totalResidents++);
    guardSnap.forEach(c => { if (c.val().isOnDuty) activeGuards++; });

    let openTickets = 0, slaBreaches = 0;
    const now = Date.now();
    ticketSnap.forEach(c => {
      const t = c.val();
      if (!['resolved','closed'].includes(t.status)) {
        openTickets++;
        if (now > t.slaDeadline) slaBreaches++;
      }
    });

    let openIncidents = 0;
    incidentSnap.forEach(c => { if (c.val().status === 'open') openIncidents++; });

    let totalLevied = 0, totalPaid = 0;
    const month = new Date().toISOString().slice(0,7);
    levySnap.forEach(c => {
      const l = c.val();
      if (l.month === month) {
        totalLevied += l.amount;
        if (l.status === 'paid') totalPaid += l.amount;
      }
    });

    res.json({
      totalResidents, activeGuards, openTickets, slaBreaches,
      openIncidents, collectionRate: totalLevied > 0 ? Math.round((totalPaid/totalLevied)*100) : 0,
      totalCollected: totalPaid, outstanding: totalLevied - totalPaid,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) { next(err); }
});

analyticsRouter.get('/maintenance', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const snap = await db.ref('oderasafe/tickets').orderByChild('estateId').equalTo(req.estateId).once('value');
    const now = Date.now();
    const stats = { total: 0, open: 0, inProgress: 0, resolved: 0, breached: 0, avgResolutionHours: 0 };
    let totalResTime = 0, resolvedCount = 0;
    snap.forEach(c => {
      const t = c.val(); stats.total++;
      if (t.status === 'pending' || t.status === 'assigned') stats.open++;
      else if (t.status === 'in_progress') stats.inProgress++;
      else if (t.status === 'resolved' || t.status === 'closed') {
        stats.resolved++;
        if (t.resolvedAt && t.createdAt) {
          totalResTime += (t.resolvedAt - t.createdAt) / 3600000;
          resolvedCount++;
        }
      }
      if (now > t.slaDeadline && !['resolved','closed'].includes(t.status)) stats.breached++;
    });
    stats.avgResolutionHours = resolvedCount > 0 ? Math.round(totalResTime / resolvedCount) : 0;
    stats.slaComplianceRate = stats.total > 0 ? Math.round(((stats.total - stats.breached)/stats.total)*100) : 100;
    res.json(stats);
  } catch (err) { next(err); }
});

module.exports.analyticsRoutes = analyticsRouter;
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: package.json
// ═══════════════════════════════════════════════════════════════════

{
  "name": "oderasafe-api",
  "version": "2.0.0",
  "description": "OderaSafe™ Smart Estate OS — Backend API",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "test": "jest --coverage",
    "lint": "eslint . --ext .js",
    "db:seed": "node scripts/seed.js",
    "levies:generate": "node scripts/generateLevies.js"
  },
  "dependencies": {
    "axios": "^1.6.0",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "express": "^4.18.2",
    "express-rate-limit": "^7.1.5",
    "firebase-admin": "^12.0.0",
    "helmet": "^7.1.0",
    "morgan": "^1.10.0",
    "multer": "^1.4.5",
    "nanoid": "^3.3.7",
    "qrcode": "^1.5.3"
  },
  "devDependencies": {
    "eslint": "^8.57.0",
    "jest": "^29.7.0",
    "nodemon": "^3.0.2",
    "supertest": "^6.3.4"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
-e 

// ═══════════════════════════════════════════════════════════════════
// FILE: .env.example
// ═══════════════════════════════════════════════════════════════════

# OderaSafe™ — Environment Variables
# Copy this to .env and fill in your values

# ─── Server ──────────────────────────────────────────────────────
PORT=4000
NODE_ENV=development
APP_URL=https://app.oderasafe.ng
ALLOWED_ORIGINS=https://app.oderasafe.ng,http://localhost:3000

# ─── Firebase Admin SDK ──────────────────────────────────────────
# Download from Firebase Console > Project Settings > Service Accounts
FIREBASE_PROJECT_ID=oderasafe-prod
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxx@oderasafe-prod.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
FIREBASE_DATABASE_URL=https://oderasafe-prod-default-rtdb.firebaseio.com
FIREBASE_STORAGE_BUCKET=oderasafe-prod.appspot.com

# ─── Paystack ────────────────────────────────────────────────────
# Get from Paystack Dashboard > Settings > API Keys
PAYSTACK_SECRET_KEY=sk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
PAYSTACK_PUBLIC_KEY=pk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxx

# ─── Termii SMS (Nigerian SMS Gateway) ──────────────────────────
# For OTP and visitor SMS delivery
TERMII_API_KEY=TLxxxxxxxxxxxxxxxxxxxxxxxxxx
TERMII_SENDER_ID=OderaSafe
TERMII_BASE_URL=https://api.ng.termii.com

# ─── Cloudinary (Media Storage) ─────────────────────────────────
# For incident photos, CCTV snapshots, staff ID uploads
CLOUDINARY_CLOUD_NAME=oderasafe
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxx

# ─── Estate Defaults ─────────────────────────────────────────────
DEFAULT_MONTHLY_LEVY=45000
DEFAULT_ESTATE_ID=estate_odera_001
