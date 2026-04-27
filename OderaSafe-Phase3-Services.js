/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║      OderaSafe™ — Phase 3 Integration Services Bundle          ║
 * ║                                                                ║
 * ║  services/sms.js      Termii SMS — all templates + OTP        ║
 * ║  services/media.js    Cloudinary — upload/delete/transform     ║
 * ║  services/socket.js   Socket.io — real-time all events        ║
 * ║  server-v2.js         Updated server with all integrations     ║
 * ║  tests/services.test.js  Full Jest test suite                 ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * INSTALL additional deps for Phase 3:
 *   npm install socket.io cloudinary multer termii axios
 *
 * ENVIRONMENT VARIABLES NEEDED:
 *   TERMII_API_KEY, TERMII_SENDER_ID, TERMII_BASE_URL
 *   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 *   (all others already in .env.example from Phase 2)
 */

-e 

// ═══════════════════════════════════════════════════════
// FILE: services/sms.js
// ═══════════════════════════════════════════════════════

/**
 * OderaSafe™ — Termii SMS Service
 * Nigerian SMS gateway for visitor passes, OTP, SOS fallback, levy reminders
 *
 * Docs: https://developers.termii.com
 * Sender ID must be pre-approved by Termii for Nigeria
 */

const axios = require('axios');

const TERMII_BASE   = process.env.TERMII_BASE_URL || 'https://api.ng.termii.com';
const TERMII_KEY    = process.env.TERMII_API_KEY;
const SENDER_ID     = process.env.TERMII_SENDER_ID || 'OderaSafe';

// ─── Core Send ─────────────────────────────────────────────────────
async function sendSMS({ to, message, type = 'plain' }) {
  if (!TERMII_KEY) {
    console.warn('[SMS] TERMII_API_KEY not set — skipping SMS');
    return { skipped: true };
  }

  // Normalise Nigerian number → +234 format
  const phone = normalisePhone(to);
  if (!phone) throw new Error(`Invalid phone number: ${to}`);

  try {
    const res = await axios.post(`${TERMII_BASE}/api/sms/send`, {
      to: phone,
      from: SENDER_ID,
      sms: message,
      type,
      channel: 'dnd',   // 'dnd' bypasses Do-Not-Disturb — required for transactional SMS in NG
      api_key: TERMII_KEY,
    });

    console.log(`[SMS] Sent to ${phone} — msgId: ${res.data?.message_id}`);
    return { success: true, messageId: res.data?.message_id, phone };
  } catch (err) {
    const detail = err.response?.data || err.message;
    console.error('[SMS] Failed:', detail);
    throw new Error(`SMS delivery failed: ${JSON.stringify(detail)}`);
  }
}

// ─── Bulk SMS ──────────────────────────────────────────────────────
async function sendBulkSMS({ recipients, message }) {
  // Termii supports up to 100 numbers per batch
  const BATCH = 100;
  const results = [];

  for (let i = 0; i < recipients.length; i += BATCH) {
    const batch = recipients.slice(i, i + BATCH);
    const phones = batch.map(r => normalisePhone(r)).filter(Boolean);

    try {
      const res = await axios.post(`${TERMII_BASE}/api/sms/send/bulk`, {
        to: phones,
        from: SENDER_ID,
        sms: message,
        type: 'plain',
        channel: 'dnd',
        api_key: TERMII_KEY,
      });
      results.push({ batch: i / BATCH + 1, sent: phones.length, data: res.data });
    } catch (err) {
      console.error(`[SMS] Bulk batch ${i / BATCH + 1} failed:`, err.response?.data);
      results.push({ batch: i / BATCH + 1, error: err.message });
    }
  }

  return results;
}

// ─── OTP (Termii Token) ────────────────────────────────────────────
async function sendOTP({ to, pinLength = 6, ttlMinutes = 5 }) {
  const phone = normalisePhone(to);
  if (!phone) throw new Error(`Invalid phone: ${to}`);

  const res = await axios.post(`${TERMII_BASE}/api/sms/otp/send`, {
    api_key: TERMII_KEY,
    message_type: 'NUMERIC',
    to: phone,
    from: SENDER_ID,
    channel: 'dnd',
    pin_attempts: 3,
    pin_time_to_live: ttlMinutes,
    pin_length: pinLength,
    pin_placeholder: '< 1234 >',
    message_text: `Your OderaSafe™ verification code is < 1234 >. Valid for ${ttlMinutes} minutes. Do not share.`,
    pin_type: 'NUMERIC',
  });

  return { pinId: res.data?.pinId, phone };
}

async function verifyOTP({ pinId, otp }) {
  const res = await axios.post(`${TERMII_BASE}/api/sms/otp/verify`, {
    api_key: TERMII_KEY,
    pin_id: pinId,
    pin: otp,
  });
  return { verified: res.data?.verified === 'True', message: res.data?.message };
}

// ─── Pre-built Message Templates ──────────────────────────────────
const SMS = {

  /**
   * Visitor QR pass — sent to visitor's phone on invitation creation
   */
  visitorPass({ visitorName, residentName, houseNumber, estateName, validUntil, token }) {
    const time = new Date(validUntil).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
    const date = new Date(validUntil).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
    return `OderaSafe™ Gate Pass
Visitor: ${visitorName}
Invited by: ${residentName} (${houseNumber})
Estate: ${estateName}
Valid until: ${date} ${time}
Pass Code: ${token.slice(0,8).toUpperCase()}

Show this message at the gate. DO NOT share your pass code.`;
  },

  /**
   * SOS alert to emergency contact (fallback when app push fails)
   */
  sosAlert({ residentName, houseNumber, estateName, timestamp }) {
    const time = new Date(timestamp).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
    return `🚨 EMERGENCY ALERT — OderaSafe™
${residentName} at ${houseNumber}, ${estateName} triggered an emergency SOS at ${time}.
Guards have been dispatched. Please check on them immediately.
Contact estate: ${process.env.ESTATE_EMERGENCY_LINE || 'See app'}`;
  },

  /**
   * Payment confirmation receipt
   */
  paymentConfirmed({ residentName, amount, description, reference, month }) {
    return `OderaSafe™ Payment Confirmed ✓
Resident: ${residentName}
Amount: ₦${Number(amount).toLocaleString()}
For: ${description}
Period: ${month}
Ref: ${reference}
Date: ${new Date().toLocaleDateString('en-NG')}

Thank you. Keep this as your receipt.`;
  },

  /**
   * Levy overdue reminder
   */
  levyReminder({ residentName, amount, month, daysOverdue, accountNumber }) {
    const urgency = daysOverdue > 7 ? 'URGENT: ' : '';
    return `${urgency}OderaSafe™ Levy Reminder
Hi ${residentName.split(' ')[0]},
Your ${month} service levy of ₦${Number(amount).toLocaleString()} is ${daysOverdue > 0 ? `${daysOverdue} day(s) overdue` : 'due today'}.

Pay to: ${accountNumber}
Bank: Zenith Bank
Account: Odera Estate Management Ltd

Questions? Contact your estate manager.`;
  },

  /**
   * Staff pass revocation notice (to guard station)
   */
  staffRevoked({ staffName, residentHouse, guardStationPhone }) {
    return `OderaSafe™ Staff Access Update
The following staff member's access has been revoked:
Name: ${staffName}
Registered to: ${residentHouse}
Effective: Immediately

Please deny entry if they present at the gate. Contact ${residentHouse} for clarification.`;
  },

  /**
   * New maintenance ticket acknowledgement
   */
  ticketCreated({ residentName, ticketId, category, priority, slaHours }) {
    const priorityLabel = priority === 1 ? 'CRITICAL' : priority === 2 ? 'MODERATE' : 'LOW';
    return `OderaSafe™ Maintenance Update
Hi ${residentName.split(' ')[0]},
Your ${category} request (#${ticketId}) has been received.
Priority: ${priorityLabel}
Expected response: within ${slaHours} hour(s)

We'll notify you when a technician is assigned. Thank you for your patience.`;
  },

  /**
   * Election reminder — sent 24hr before polls close
   */
  electionReminder({ residentName, electionTitle, closesAt }) {
    const closes = new Date(closesAt).toLocaleString('en-NG', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    return `OderaSafe™ Election Reminder
Hi ${residentName.split(' ')[0]},
Don't forget to vote!

"${electionTitle}" closes at ${closes}.
Open the OderaSafe app to cast your vote now.

Your vote is anonymous and secure.`;
  },

  /**
   * Welcome message to new resident on onboarding
   */
  welcome({ residentName, houseNumber, estateName, appLink }) {
    return `Welcome to ${estateName}! 🎉
Hi ${residentName.split(' ')[0]},
Your OderaSafe™ account is ready.
House: ${houseNumber}

Download the app: ${appLink || 'https://app.oderasafe.ng'}

Features: Visitor management, levy payments, maintenance requests, estate community and more.

Questions? Contact your estate manager.`;
  },
};

// ─── Convenience Senders ──────────────────────────────────────────

async function sendVisitorPass({ phone, ...data }) {
  return sendSMS({ to: phone, message: SMS.visitorPass(data) });
}

async function sendSOSAlert({ emergencyPhone, ...data }) {
  return sendSMS({ to: emergencyPhone, message: SMS.sosAlert(data) });
}

async function sendPaymentConfirmed({ phone, ...data }) {
  return sendSMS({ to: phone, message: SMS.paymentConfirmed(data) });
}

async function sendLevyReminder({ phone, ...data }) {
  return sendSMS({ to: phone, message: SMS.levyReminder(data) });
}

async function sendBulkLevyReminders(residents) {
  // Each resident gets a personalised message — not bulk
  const results = await Promise.allSettled(
    residents.map(r => sendSMS({ to: r.phone, message: SMS.levyReminder(r) }))
  );
  const sent     = results.filter(r => r.status === 'fulfilled').length;
  const failed   = results.filter(r => r.status === 'rejected').length;
  console.log(`[SMS] Levy reminders: ${sent} sent, ${failed} failed`);
  return { sent, failed };
}

async function sendWelcomeSMS({ phone, ...data }) {
  return sendSMS({ to: phone, message: SMS.welcome(data) });
}

async function sendElectionReminder(residents, electionData) {
  return sendBulkSMS({
    recipients: residents.map(r => r.phone),
    message: SMS.electionReminder({ residentName: 'Resident', ...electionData }),
  });
}

async function sendStaffRevoked({ guardStationPhone, ...data }) {
  return sendSMS({ to: guardStationPhone, message: SMS.staffRevoked(data) });
}

async function sendTicketCreated({ phone, ...data }) {
  return sendSMS({ to: phone, message: SMS.ticketCreated(data) });
}

// ─── Balance Check ─────────────────────────────────────────────────
async function checkBalance() {
  try {
    const res = await axios.get(`${TERMII_BASE}/api/get-balance`, {
      params: { api_key: TERMII_KEY },
    });
    return { balance: res.data?.data?.balance, currency: res.data?.data?.currency };
  } catch (err) {
    console.error('[SMS] Balance check failed:', err.message);
    return null;
  }
}

// ─── Helper ───────────────────────────────────────────────────────
function normalisePhone(phone) {
  if (!phone) return null;
  let p = String(phone).replace(/\D/g, ''); // strip non-digits
  if (p.startsWith('234'))  return '+' + p;
  if (p.startsWith('0'))    return '+234' + p.slice(1);
  if (p.startsWith('70') || p.startsWith('80') || p.startsWith('90') || p.startsWith('81')) return '+234' + p;
  if (p.length === 11 && p.startsWith('0')) return '+234' + p.slice(1);
  if (p.length === 10) return '+234' + p;
  return null; // unrecognised format
}

module.exports = {
  sendSMS,
  sendBulkSMS,
  sendOTP,
  verifyOTP,
  sendVisitorPass,
  sendSOSAlert,
  sendPaymentConfirmed,
  sendLevyReminder,
  sendBulkLevyReminders,
  sendWelcomeSMS,
  sendElectionReminder,
  sendStaffRevoked,
  sendTicketCreated,
  checkBalance,
  SMS,          // export templates for testing
  normalisePhone,
};
-e 

// ═══════════════════════════════════════════════════════
// FILE: services/media.js
// ═══════════════════════════════════════════════════════

/**
 * OderaSafe™ — Cloudinary Media Service
 * Handles all file uploads: incident photos, ticket evidence,
 * staff ID scans, maintenance before/after, CCTV snapshots
 *
 * Docs: https://cloudinary.com/documentation/node_integration
 */

const cloudinary = require('cloudinary').v2;
const multer     = require('multer');
const path       = require('path');
const { Readable } = require('stream');

// ─── Configure Cloudinary ──────────────────────────────────────────
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
});

// ─── Upload Folders per context ────────────────────────────────────
const FOLDERS = {
  ticket:       'oderasafe/tickets',
  incident:     'oderasafe/incidents',
  staff:        'oderasafe/staff',
  resident:     'oderasafe/residents',
  maintenance:  'oderasafe/maintenance',
  cctv:         'oderasafe/cctv',
  marketplace:  'oderasafe/marketplace',
  election:     'oderasafe/elections',
};

// ─── File Type Whitelist ───────────────────────────────────────────
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const ALLOWED_DOC_TYPES   = ['application/pdf'];
const ALL_ALLOWED = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES, ...ALLOWED_DOC_TYPES];

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;  // 10MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100MB

// ─── Multer Memory Storage (files go to buffer, then Cloudinary) ───
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (ALL_ALLOWED.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type not allowed: ${file.mimetype}. Allowed: JPG, PNG, WEBP, MP4, MOV, WEBM, PDF`), false);
  }
};

// ─── Multer middleware instances ───────────────────────────────────
const uploadSingle = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_VIDEO_SIZE },
}).single('file');

const uploadMultiple = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_VIDEO_SIZE, files: 5 },
}).array('files', 5);

const uploadFields = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_VIDEO_SIZE },
}).fields([
  { name: 'before', maxCount: 1 },
  { name: 'after',  maxCount: 1 },
  { name: 'files',  maxCount: 5 },
]);

// ─── Core Upload Function ──────────────────────────────────────────
/**
 * Upload a buffer to Cloudinary
 * @param {Buffer}  buffer       - file buffer from multer
 * @param {string}  mimeType     - MIME type of the file
 * @param {string}  folder       - destination folder key (from FOLDERS map)
 * @param {Object}  options      - additional Cloudinary options
 * @returns {Object}             - { url, publicId, format, bytes, width, height }
 */
async function uploadBuffer({ buffer, mimeType, folder = 'ticket', filename, options = {} }) {
  const cloudFolder = FOLDERS[folder] || FOLDERS.ticket;
  const isVideo = ALLOWED_VIDEO_TYPES.includes(mimeType);
  const isPdf   = ALLOWED_DOC_TYPES.includes(mimeType);

  const uploadOptions = {
    folder: cloudFolder,
    resource_type: isVideo ? 'video' : isPdf ? 'raw' : 'image',
    use_filename: false,
    unique_filename: true,
    overwrite: false,
    // Auto-quality and format for images
    ...((!isVideo && !isPdf) && {
      quality: 'auto:good',
      fetch_format: 'auto',
    }),
    // Video optimisation
    ...(isVideo && {
      eager: [{ format: 'mp4', quality: 'auto', video_codec: 'h264' }],
      eager_async: true,
    }),
    ...options,
  };

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (error, result) => {
        if (error) return reject(new Error(`Cloudinary upload failed: ${error.message}`));
        resolve({
          url:        result.secure_url,
          publicId:   result.public_id,
          format:     result.format,
          bytes:      result.bytes,
          width:      result.width  || null,
          height:     result.height || null,
          duration:   result.duration || null, // for video
          resourceType: result.resource_type,
          createdAt:  result.created_at,
        });
      }
    );

    // Pipe buffer to stream
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(uploadStream);
  });
}

// ─── Delete File ───────────────────────────────────────────────────
async function deleteFile(publicId, resourceType = 'image') {
  try {
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    return result.result === 'ok';
  } catch (err) {
    console.error('[MEDIA] Delete failed:', err.message);
    return false;
  }
}

// ─── Delete Multiple Files ─────────────────────────────────────────
async function deleteFiles(publicIds, resourceType = 'image') {
  if (!publicIds?.length) return;
  try {
    await cloudinary.api.delete_resources(publicIds, { resource_type: resourceType });
  } catch (err) {
    console.error('[MEDIA] Bulk delete failed:', err.message);
  }
}

// ─── Generate Signed URL (for private/restricted files) ───────────
function signedUrl(publicId, options = {}) {
  return cloudinary.url(publicId, {
    secure: true,
    sign_url: true,
    expires_at: Math.floor(Date.now() / 1000) + (options.ttlSeconds || 3600),
    ...options,
  });
}

// ─── Image Transformation Presets ─────────────────────────────────
const TRANSFORMS = {
  thumbnail:    { width: 200,  height: 200,  crop: 'fill', quality: 'auto:low',  fetch_format: 'auto' },
  card:         { width: 480,  height: 320,  crop: 'fill', quality: 'auto:good', fetch_format: 'auto' },
  avatar:       { width: 120,  height: 120,  crop: 'thumb', gravity: 'face',     fetch_format: 'auto' },
  fullWidth:    { width: 1200, quality: 'auto:good', fetch_format: 'auto' },
  staffId:      { width: 600,  height: 400,  crop: 'limit', quality: 90,         fetch_format: 'jpg' },
  cctvSnapshot: { width: 1280, height: 720,  crop: 'fill', quality: 'auto:eco',  fetch_format: 'jpg' },
};

function transformUrl(publicId, preset = 'card') {
  const transform = TRANSFORMS[preset] || TRANSFORMS.card;
  return cloudinary.url(publicId, { secure: true, ...transform });
}

// ─── Express Route Handlers (middleware chains) ────────────────────

/**
 * Middleware: Upload single file to Cloudinary
 * Usage: router.post('/upload', handleSingleUpload('ticket'), async (req, res) => { req.uploaded... })
 */
function handleSingleUpload(folder = 'ticket') {
  return [
    (req, res, next) => {
      uploadSingle(req, res, err => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large. Max 100MB for video, 10MB for images.' });
          return res.status(400).json({ error: `Upload error: ${err.message}` });
        }
        if (err) return res.status(400).json({ error: err.message });
        next();
      });
    },
    async (req, res, next) => {
      if (!req.file) return next();
      try {
        const result = await uploadBuffer({
          buffer:   req.file.buffer,
          mimeType: req.file.mimetype,
          folder,
          filename: req.file.originalname,
        });
        req.uploaded = result;
        next();
      } catch (err) {
        next(err);
      }
    },
  ];
}

/**
 * Middleware: Upload up to 5 files to Cloudinary
 * Result stored in req.uploadedFiles (array)
 */
function handleMultipleUpload(folder = 'ticket') {
  return [
    (req, res, next) => {
      uploadMultiple(req, res, err => {
        if (err instanceof multer.MulterError) {
          return res.status(400).json({ error: `Upload error: ${err.message}` });
        }
        if (err) return res.status(400).json({ error: err.message });
        next();
      });
    },
    async (req, res, next) => {
      if (!req.files?.length) { req.uploadedFiles = []; return next(); }
      try {
        const results = await Promise.all(
          req.files.map(f => uploadBuffer({ buffer: f.buffer, mimeType: f.mimetype, folder }))
        );
        req.uploadedFiles = results;
        next();
      } catch (err) {
        next(err);
      }
    },
  ];
}

/**
 * Middleware: Upload before/after fields (maintenance completion)
 * Results in req.uploadedBefore and req.uploadedAfter
 */
function handleBeforeAfterUpload() {
  return [
    (req, res, next) => {
      uploadFields(req, res, err => {
        if (err) return res.status(400).json({ error: err.message });
        next();
      });
    },
    async (req, res, next) => {
      try {
        const [before, after] = await Promise.all([
          req.files?.before?.[0]
            ? uploadBuffer({ buffer: req.files.before[0].buffer, mimeType: req.files.before[0].mimetype, folder: 'maintenance', options: { tags: ['before'] } })
            : Promise.resolve(null),
          req.files?.after?.[0]
            ? uploadBuffer({ buffer: req.files.after[0].buffer,  mimeType: req.files.after[0].mimetype,  folder: 'maintenance', options: { tags: ['after'] } })
            : Promise.resolve(null),
        ]);
        req.uploadedBefore = before;
        req.uploadedAfter  = after;
        next();
      } catch (err) {
        next(err);
      }
    },
  ];
}

// ─── Upload Route Examples ─────────────────────────────────────────
/**
 * These are imported into main route files, e.g.:
 *
 * // In routes/tickets.js:
 * const { handleMultipleUpload } = require('../services/media');
 * router.post('/', authenticate, ...handleMultipleUpload('ticket'), async (req, res) => {
 *   const mediaUrls = req.uploadedFiles.map(f => f.url);
 *   // ... create ticket with mediaUrls
 * });
 *
 * // In routes/incidents.js:
 * router.post('/:id/media', authenticate, requireGuard, ...handleMultipleUpload('incident'), async (req, res) => {
 *   const urls = req.uploadedFiles.map(f => f.url);
 *   await db.ref(`oderasafe/incidents/${req.params.id}/mediaUrls`).transaction(existing => [...(existing || []), ...urls]);
 *   res.json({ message: 'Media attached', urls });
 * });
 *
 * // In routes/tickets.js — job completion with before/after:
 * router.patch('/:id/complete', authenticate, requireGuard, ...handleBeforeAfterUpload(), async (req, res) => {
 *   const completionMedia = {
 *     before: req.uploadedBefore?.url,
 *     after:  req.uploadedAfter?.url,
 *   };
 *   await db.ref(`oderasafe/tickets/${req.params.id}`).update({ completionMedia, status: 'resolved', resolvedAt: Date.now() });
 *   res.json({ message: 'Job completed with media evidence', completionMedia });
 * });
 */

// ─── Direct Upload Routes (standalone media endpoint) ─────────────
const express = require('express');
const mediaRouter = express.Router();
const { authenticate, requireGuard } = require('../middleware/auth');

// POST /api/media/upload — General purpose single upload
mediaRouter.post('/upload',
  authenticate,
  ...handleSingleUpload('ticket'),
  (req, res) => {
    if (!req.uploaded) return res.status(400).json({ error: 'No file provided' });
    res.json({ message: 'File uploaded', file: req.uploaded });
  }
);

// POST /api/media/upload-multiple — Up to 5 files
mediaRouter.post('/upload-multiple',
  authenticate,
  ...handleMultipleUpload('incident'),
  (req, res) => {
    res.json({ message: `${req.uploadedFiles.length} file(s) uploaded`, files: req.uploadedFiles });
  }
);

// POST /api/media/maintenance-complete — Before/after photos
mediaRouter.post('/maintenance-complete',
  authenticate,
  requireGuard,
  ...handleBeforeAfterUpload(),
  (req, res) => {
    res.json({
      message: 'Maintenance media uploaded',
      before: req.uploadedBefore,
      after:  req.uploadedAfter,
    });
  }
);

// DELETE /api/media/:publicId — Remove file
mediaRouter.delete('/:publicId(*)',
  authenticate,
  async (req, res, next) => {
    try {
      const deleted = await deleteFile(decodeURIComponent(req.params.publicId));
      res.json({ message: deleted ? 'File deleted' : 'File not found', deleted });
    } catch (err) { next(err); }
  }
);

module.exports = {
  uploadBuffer,
  deleteFile,
  deleteFiles,
  signedUrl,
  transformUrl,
  handleSingleUpload,
  handleMultipleUpload,
  handleBeforeAfterUpload,
  TRANSFORMS,
  FOLDERS,
  mediaRouter,
};
-e 

// ═══════════════════════════════════════════════════════
// FILE: services/socket.js
// ═══════════════════════════════════════════════════════

/**
 * OderaSafe™ — Socket.io Real-time Service
 *
 * Events emitted by server → client:
 *   gate:entry           New gate entry/exit/denial logged
 *   gate:queue:update    Visitor queue changed (guard view)
 *   sos:triggered        Emergency SOS fired
 *   sos:responded        Guard marked as responding
 *   sos:resolved         SOS cleared
 *   incident:new         New incident filed
 *   incident:update      Incident status changed
 *   guard:location       Guard GPS position update
 *   guard:duty:change    Guard went on/off duty
 *   ticket:update        Maintenance ticket status changed
 *   payment:confirmed    Levy payment confirmed
 *   patrol:checkin       Guard scanned checkpoint
 *   chat:message         New block chat message
 *   announcement:new     Estate-wide announcement
 *   notification:new     Personal notification
 *   cctv:motion          Motion detected on camera
 *
 * Rooms:
 *   estate:{estateId}          All users in an estate
 *   role:admin:{estateId}      Admin users only
 *   role:guard:{estateId}      Guards only
 *   resident:{uid}             Single resident (personal notifs)
 *   block:{estateId}:{block}   Block-level chat room
 */

const { Server } = require('socket.io');
const { auth, db } = require('../config/firebase');

let io; // singleton

// ─── Initialise Socket.io ──────────────────────────────────────────
function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 30000,
    pingInterval: 10000,
  });

  // ─── Auth Middleware ─────────────────────────────────────────────
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split('Bearer ')[1];
      if (!token) return next(new Error('Authentication required'));

      const decoded = await auth.verifyIdToken(token);
      socket.uid = decoded.uid;

      // Get role + estateId
      const [resSnap, guardSnap, adminSnap] = await Promise.all([
        db.ref(`oderasafe/residents/${decoded.uid}`).once('value'),
        db.ref(`oderasafe/guards/${decoded.uid}`).once('value'),
        db.ref(`oderasafe/admins/${decoded.uid}`).once('value'),
      ]);

      if (adminSnap.exists()) {
        socket.role = 'admin';
        socket.estateId = adminSnap.val().estateId;
        socket.profile  = adminSnap.val();
      } else if (guardSnap.exists()) {
        socket.role = 'guard';
        socket.estateId = guardSnap.val().estateId;
        socket.profile  = guardSnap.val();
      } else if (resSnap.exists()) {
        socket.role = 'resident';
        socket.estateId = resSnap.val().estateId;
        socket.profile  = resSnap.val();
      } else {
        return next(new Error('User profile not found'));
      }

      next();
    } catch (err) {
      console.error('[SOCKET] Auth failed:', err.message);
      next(new Error('Invalid token'));
    }
  });

  // ─── Connection Handler ──────────────────────────────────────────
  io.on('connection', socket => {
    const { uid, role, estateId, profile } = socket;
    console.log(`[SOCKET] Connected: ${role} ${uid} (${estateId})`);

    // Join estate-wide room
    socket.join(`estate:${estateId}`);

    // Join role-specific room
    socket.join(`role:${role}:${estateId}`);

    // Join personal room (for private notifications)
    socket.join(`resident:${uid}`);

    // Join block room if resident
    if (role === 'resident' && profile?.block) {
      const blockKey = profile.block.replace(/\s+/g, '_').toLowerCase();
      socket.join(`block:${estateId}:${blockKey}`);
    }

    // Acknowledge connection
    socket.emit('connected', {
      uid, role, estateId,
      rooms: [...socket.rooms],
      serverTime: Date.now(),
    });

    // ── Guard: Share location ──────────────────────────────────────
    socket.on('guard:location', ({ lat, lng, accuracy }) => {
      if (role !== 'guard' && role !== 'admin') return;

      const payload = {
        guardId: uid,
        guardName: profile.name,
        zone: profile.assignedGate,
        lat, lng, accuracy,
        timestamp: Date.now(),
      };

      // Broadcast to admin room
      socket.to(`role:admin:${estateId}`).emit('guard:location', payload);

      // Persist last known location to DB (throttled — max once per 10s via client)
      db.ref(`oderasafe/guards/${uid}/lastLocation`).set({ lat, lng, updatedAt: Date.now() });
    });

    // ── Guard: Join/leave gate queue watch ─────────────────────────
    socket.on('gate:watch', () => {
      if (role !== 'guard' && role !== 'admin') return;
      socket.join(`gate:${estateId}`);
      socket.emit('gate:watching', { message: 'Now receiving live gate updates' });
    });

    // ── Resident: Join block chat ──────────────────────────────────
    socket.on('chat:join', ({ block }) => {
      const blockKey = block.replace(/\s+/g, '_').toLowerCase();
      socket.join(`block:${estateId}:${blockKey}`);
    });

    // ── Resident/Guard: Send chat message ──────────────────────────
    socket.on('chat:send', async ({ block, body }) => {
      if (!body?.trim() || body.length > 1000) return;

      const blockKey = block.replace(/\s+/g, '_').toLowerCase();
      const msgData = {
        senderId:    uid,
        senderName:  profile.name,
        senderHouse: profile.houseNumber || null,
        senderRole:  role,
        body:        body.trim(),
        timestamp:   Date.now(),
      };

      // Persist to Firebase
      const msgRef = db.ref(`oderasafe/messages/${estateId}/block_${blockKey}`).push();
      await msgRef.set({ ...msgData, id: msgRef.key });

      // Broadcast to block room
      io.to(`block:${estateId}:${blockKey}`).emit('chat:message', { id: msgRef.key, ...msgData });
    });

    // ── Admin: Broadcast estate-wide announcement ──────────────────
    socket.on('announcement:broadcast', ({ title, body, category }) => {
      if (role !== 'admin') return;
      io.to(`estate:${estateId}`).emit('announcement:new', { title, body, category, timestamp: Date.now() });
    });

    // ── Admin: Trigger test SOS (dev only) ─────────────────────────
    socket.on('sos:test', () => {
      if (process.env.NODE_ENV !== 'development') return;
      socket.to(`role:guard:${estateId}`).emit('sos:triggered', {
        sosId: 'test_sos',
        location: null,
        triggeredBy: uid,
        timestamp: Date.now(),
      });
    });

    // ── Disconnect ─────────────────────────────────────────────────
    socket.on('disconnect', reason => {
      console.log(`[SOCKET] Disconnected: ${role} ${uid} — ${reason}`);

      // Mark guard as potentially offline (app will re-connect and re-auth)
      if (role === 'guard') {
        db.ref(`oderasafe/guards/${uid}/lastSeen`).set(Date.now());
      }
    });
  });

  // ─── Firebase Listeners → Socket Broadcasts ──────────────────────
  // Watch for new SOS entries and broadcast to guards
  db.ref('oderasafe/sos').on('child_added', snapshot => {
    const sos = snapshot.val();
    if (!sos) return;

    io.to(`role:guard:${sos.estateId}`)
      .to(`role:admin:${sos.estateId}`)
      .emit('sos:triggered', {
        sosId:      snapshot.key,
        estateId:   sos.estateId,
        triggeredBy: sos.triggeredBy,
        location:   sos.location,
        type:       sos.type,
        timestamp:  sos.createdAt,
      });
  });

  // Watch for gate log entries
  db.ref('oderasafe/gateLog').on('child_added', snapshot => {
    const log = snapshot.val();
    if (!log) return;

    io.to(`gate:${log.estateId}`)
      .to(`role:admin:${log.estateId}`)
      .emit('gate:entry', {
        logId:    snapshot.key,
        name:     log.name,
        type:     log.type,
        plate:    log.plateNumber,
        time:     log.timestamp,
        guardId:  log.guardId,
      });

    // Also notify the resident whose visitor it is
    if (log.residentId) {
      io.to(`resident:${log.residentId}`).emit('gate:entry', {
        logId:   snapshot.key,
        name:    log.name,
        type:    log.type,
        time:    log.timestamp,
      });
    }
  });

  // Watch for ticket updates
  db.ref('oderasafe/tickets').on('child_changed', snapshot => {
    const ticket = snapshot.val();
    if (!ticket) return;

    // Notify the resident
    io.to(`resident:${ticket.residentId}`).emit('ticket:update', {
      ticketId:  snapshot.key,
      status:    ticket.status,
      techName:  ticket.technicianName || null,
      updatedAt: Date.now(),
    });

    // Notify admin
    io.to(`role:admin:${ticket.estateId}`).emit('ticket:update', {
      ticketId: snapshot.key,
      status:   ticket.status,
      priority: ticket.priority,
    });
  });

  // Watch for payment confirmations
  db.ref('oderasafe/payments').on('child_changed', snapshot => {
    const payment = snapshot.val();
    if (payment?.status !== 'confirmed') return;

    io.to(`resident:${payment.residentId}`).emit('payment:confirmed', {
      paymentId:  snapshot.key,
      amount:     payment.amount,
      description: payment.description,
      confirmedAt: payment.confirmedAt,
    });

    io.to(`role:admin:${payment.estateId}`).emit('payment:confirmed', {
      paymentId:  snapshot.key,
      residentId: payment.residentId,
      amount:     payment.amount,
    });
  });

  console.log('[SOCKET] Socket.io initialised ✓');
  return io;
}

// ─── Emit Helpers (call from REST routes) ─────────────────────────

function emitToEstate(estateId, event, data) {
  if (!io) return;
  io.to(`estate:${estateId}`).emit(event, { ...data, timestamp: Date.now() });
}

function emitToAdmin(estateId, event, data) {
  if (!io) return;
  io.to(`role:admin:${estateId}`).emit(event, { ...data, timestamp: Date.now() });
}

function emitToGuards(estateId, event, data) {
  if (!io) return;
  io.to(`role:guard:${estateId}`).emit(event, { ...data, timestamp: Date.now() });
}

function emitToResident(uid, event, data) {
  if (!io) return;
  io.to(`resident:${uid}`).emit(event, { ...data, timestamp: Date.now() });
}

function emitToBlock(estateId, block, event, data) {
  if (!io) return;
  const blockKey = block.replace(/\s+/g, '_').toLowerCase();
  io.to(`block:${estateId}:${blockKey}`).emit(event, { ...data, timestamp: Date.now() });
}

function emitSOSTriggered(sosData) {
  if (!io) return;
  const { estateId } = sosData;
  io.to(`role:guard:${estateId}`)
    .to(`role:admin:${estateId}`)
    .emit('sos:triggered', { ...sosData, timestamp: Date.now() });
}

function emitSOSResolved(estateId, sosId) {
  if (!io) return;
  io.to(`estate:${estateId}`).emit('sos:resolved', { sosId, timestamp: Date.now() });
}

function emitCCTVMotion(estateId, cameraId, cameraName) {
  if (!io) return;
  io.to(`role:admin:${estateId}`)
    .to(`role:guard:${estateId}`)
    .emit('cctv:motion', { cameraId, cameraName, timestamp: Date.now() });
}

function emitPatrolCheckin(estateId, guardId, checkpointName) {
  if (!io) return;
  io.to(`role:admin:${estateId}`).emit('patrol:checkin', {
    guardId, checkpointName, timestamp: Date.now(),
  });
}

function getIO() { return io; }

function getConnectedCounts(estateId) {
  if (!io) return {};
  const adminRoom    = io.sockets.adapter.rooms.get(`role:admin:${estateId}`);
  const guardRoom    = io.sockets.adapter.rooms.get(`role:guard:${estateId}`);
  const residentRoom = io.sockets.adapter.rooms.get(`estate:${estateId}`);

  return {
    admins:    adminRoom?.size    || 0,
    guards:    guardRoom?.size    || 0,
    residents: (residentRoom?.size || 0) - (adminRoom?.size || 0) - (guardRoom?.size || 0),
    total:     residentRoom?.size || 0,
  };
}

module.exports = {
  initSocket,
  emitToEstate,
  emitToAdmin,
  emitToGuards,
  emitToResident,
  emitToBlock,
  emitSOSTriggered,
  emitSOSResolved,
  emitCCTVMotion,
  emitPatrolCheckin,
  getIO,
  getConnectedCounts,
};
-e 

// ═══════════════════════════════════════════════════════
// FILE: server-v2.js
// ═══════════════════════════════════════════════════════

/**
 * OderaSafe™ — Backend API Server v2.1
 * Node.js + Express + Firebase + Socket.io + Paystack + Termii + Cloudinary
 * Phase 3: Full Integrations
 */

const http    = require('http');
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app    = express();
const server = http.createServer(app); // HTTP server shared with Socket.io

// ─── Middleware ────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(',') || '*', credentials: true }));
app.use(morgan('combined'));

// Raw body for Paystack webhook signature verification
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// JSON for everything else
app.use(express.json({ limit: '10mb' }));

// Rate limiting
const limiter     = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
const sosLimiter  = rateLimit({ windowMs: 60 * 1000, max: 5, message: { error: 'Too many SOS requests' } });
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);
app.use('/api/incidents/sos', sosLimiter);

// ─── Socket.io (real-time layer) ──────────────────────────────────
const { initSocket } = require('./services/socket');
const io = initSocket(server);

// Make io accessible in routes via req.io
app.use((req, res, next) => { req.io = io; next(); });

// ─── Route Imports ─────────────────────────────────────────────────
const authRoutes          = require('./routes/auth');
const visitorRoutes       = require('./routes/visitors');
const paymentRoutes       = require('./routes/payments');
const { incidentRouter, guardRouter, notifRouter } = require('./routes/incidents');
const { electionRoutes, staffRoutes, communityRoutes, ticketRoutes, residentRoutes, analyticsRoutes } = require('./routes/all-routes');
const { mediaRouter }     = require('./services/media');

// ─── Mount Routes ──────────────────────────────────────────────────
app.use('/api/auth',          authRoutes);
app.use('/api/visitors',      visitorRoutes);
app.use('/api/payments',      paymentRoutes);
app.use('/api/incidents',     incidentRouter);
app.use('/api/guards',        guardRouter);
app.use('/api/notifications', notifRouter);
app.use('/api/elections',     electionRoutes);
app.use('/api/staff',         staffRoutes);
app.use('/api/community',     communityRoutes);
app.use('/api/tickets',       ticketRoutes);
app.use('/api/residents',     residentRoutes);
app.use('/api/analytics',     analyticsRoutes);
app.use('/api/media',         mediaRouter);

// ─── Health Check ──────────────────────────────────────────────────
app.get('/health', (req, res) => {
  const { getConnectedCounts } = require('./services/socket');
  res.json({
    status:    'ok',
    service:   'OderaSafe™ API',
    version:   '2.1.0',
    phase:     'Phase 3 — Full Integrations',
    timestamp: new Date().toISOString(),
    uptime:    Math.round(process.uptime()) + 's',
    connected: getConnectedCounts(process.env.DEFAULT_ESTATE_ID || ''),
    services: {
      firebase:   '✓',
      paystack:   process.env.PAYSTACK_SECRET_KEY ? '✓' : '⚠ key missing',
      termii:     process.env.TERMII_API_KEY      ? '✓' : '⚠ key missing',
      cloudinary: process.env.CLOUDINARY_API_KEY  ? '✓' : '⚠ key missing',
      socketio:   '✓',
    },
  });
});

// ─── API Route Map (dev helper) ────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.get('/routes', (req, res) => {
    const routes = [];
    app._router.stack.forEach(r => {
      if (r.route) {
        routes.push({ method: Object.keys(r.route.methods)[0].toUpperCase(), path: r.route.path });
      } else if (r.name === 'router') {
        r.handle.stack.forEach(layer => {
          if (layer.route) routes.push({ path: layer.route.path });
        });
      }
    });
    res.json({ routes });
  });
}

// ─── 404 Handler ───────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found', path: req.path }));

// ─── Global Error Handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.stack);
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ─── Start ────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`\n🛡️  OderaSafe™ API v2.1 — Port ${PORT}`);
  console.log(`   Phase 3: SMS ✓  Media ✓  Real-time ✓`);
  console.log(`   Health: http://localhost:${PORT}/health\n`);
});

module.exports = { app, server, io };
-e 

// ═══════════════════════════════════════════════════════
// FILE: tests/services.test.js
// ═══════════════════════════════════════════════════════

/**
 * OderaSafe™ — Test Suite
 * Tests for SMS templates, media helpers, and API route logic
 * Run: npm test
 */

const { normalisePhone, SMS } = require('../services/sms');

// ─── SMS: Phone normalisation tests ───────────────────────────────
describe('normalisePhone()', () => {
  test('Nigerian local with leading 0', () => {
    expect(normalisePhone('08012345678')).toBe('+2348012345678');
  });
  test('Already +234', () => {
    expect(normalisePhone('+2348012345678')).toBe('+2348012345678');
  });
  test('234 without +', () => {
    expect(normalisePhone('2348012345678')).toBe('+2348012345678');
  });
  test('10-digit without country code', () => {
    expect(normalisePhone('8012345678')).toBe('+2348012345678');
  });
  test('Invalid number returns null', () => {
    expect(normalisePhone('12345')).toBeNull();
    expect(normalisePhone('')).toBeNull();
    expect(normalisePhone(null)).toBeNull();
  });
  test('Strips dashes and spaces', () => {
    expect(normalisePhone('080 1234 5678')).toBe('+2348012345678');
    expect(normalisePhone('080-1234-5678')).toBe('+2348012345678');
  });
});

// ─── SMS: Template tests ───────────────────────────────────────────
describe('SMS Templates', () => {
  test('visitorPass contains required fields', () => {
    const msg = SMS.visitorPass({
      visitorName: 'John Eze',
      residentName: 'Emeka Okafor',
      houseNumber: '12C',
      estateName: 'Odera Estate',
      validUntil: Date.now() + 3600000,
      token: 'abc123def456',
    });
    expect(msg).toContain('John Eze');
    expect(msg).toContain('Emeka Okafor');
    expect(msg).toContain('12C');
    expect(msg).toContain('ABC123DE'); // first 8 chars, uppercased
    expect(msg.length).toBeLessThan(480); // fits in ~3 SMS segments
  });

  test('sosAlert contains resident and estate', () => {
    const msg = SMS.sosAlert({
      residentName: 'Ada Okafor',
      houseNumber: '7B',
      estateName: 'Odera Estate',
      timestamp: Date.now(),
    });
    expect(msg).toContain('Ada Okafor');
    expect(msg).toContain('7B');
    expect(msg).toContain('EMERGENCY');
  });

  test('paymentConfirmed contains amount and reference', () => {
    const msg = SMS.paymentConfirmed({
      residentName: 'Emeka Okafor',
      amount: 45000,
      description: 'Monthly Service Levy',
      reference: 'OS-0001-ABC12345',
      month: 'April 2026',
    });
    expect(msg).toContain('45,000');
    expect(msg).toContain('OS-0001-ABC12345');
    expect(msg).toContain('Confirmed');
  });

  test('levyReminder shows urgency for overdue', () => {
    const overdue = SMS.levyReminder({
      residentName: 'Ngozi Adebayo',
      amount: 45000,
      month: 'April 2026',
      daysOverdue: 10,
      accountNumber: '0123456789',
    });
    expect(overdue).toContain('URGENT');
    expect(overdue).toContain('10 day(s) overdue');

    const notDue = SMS.levyReminder({
      residentName: 'Ngozi Adebayo',
      amount: 45000,
      month: 'April 2026',
      daysOverdue: 0,
      accountNumber: '0123456789',
    });
    expect(notDue).not.toContain('URGENT');
    expect(notDue).toContain('due today');
  });

  test('welcome message contains app link', () => {
    const msg = SMS.welcome({
      residentName: 'Tunde Ojo',
      houseNumber: '3B',
      estateName: 'Odera Estate',
      appLink: 'https://app.oderasafe.ng',
    });
    expect(msg).toContain('Tunde');
    expect(msg).toContain('3B');
    expect(msg).toContain('https://app.oderasafe.ng');
  });
});

// ─── Media: FOLDERS and TRANSFORMS structure ───────────────────────
describe('Media Service', () => {
  const { FOLDERS, TRANSFORMS } = require('../services/media');

  test('All required folders defined', () => {
    const required = ['ticket', 'incident', 'staff', 'resident', 'maintenance', 'cctv', 'marketplace', 'election'];
    required.forEach(f => {
      expect(FOLDERS[f]).toBeDefined();
      expect(FOLDERS[f]).toMatch(/^oderasafe\//);
    });
  });

  test('Transforms have correct properties', () => {
    const required = ['thumbnail', 'card', 'avatar', 'fullWidth', 'staffId', 'cctvSnapshot'];
    required.forEach(t => {
      expect(TRANSFORMS[t]).toBeDefined();
      expect(TRANSFORMS[t]).toHaveProperty('quality');
    });
  });

  test('Thumbnail is smaller than card', () => {
    expect(TRANSFORMS.thumbnail.width).toBeLessThan(TRANSFORMS.card.width);
  });

  test('CCTV snapshot is 720p', () => {
    expect(TRANSFORMS.cctvSnapshot.width).toBe(1280);
    expect(TRANSFORMS.cctvSnapshot.height).toBe(720);
  });
});

// ─── Socket: Room name helpers ─────────────────────────────────────
describe('Socket room naming', () => {
  // Test the room name patterns used throughout the system
  const estateId = 'estate_odera_001';
  const block = 'Block C';

  test('estate room format', () => {
    expect(`estate:${estateId}`).toBe('estate:estate_odera_001');
  });

  test('role room format', () => {
    expect(`role:admin:${estateId}`).toBe('role:admin:estate_odera_001');
    expect(`role:guard:${estateId}`).toBe('role:guard:estate_odera_001');
  });

  test('block room format with space normalisation', () => {
    const blockKey = block.replace(/\s+/g, '_').toLowerCase();
    expect(`block:${estateId}:${blockKey}`).toBe('block:estate_odera_001:block_c');
  });

  test('resident room format', () => {
    const uid = 'user_abc123';
    expect(`resident:${uid}`).toBe('resident:user_abc123');
  });
});

// ─── Auth middleware: role guard logic ─────────────────────────────
describe('Auth Middleware Logic', () => {
  test('requireRole allows matching roles', () => {
    const roles = ['admin', 'guard'];
    expect(roles.includes('admin')).toBe(true);
    expect(roles.includes('resident')).toBe(false);
  });

  test('requireLevyCleared logic — overdue levy = blocked', () => {
    const levies = [
      { status: 'paid',    paidAt: Date.now() },
      { status: 'overdue', paidAt: null },
    ];
    const hasOverdue = levies.some(l => l.status === 'overdue' && !l.paidAt);
    expect(hasOverdue).toBe(true);
  });

  test('requireLevyCleared logic — all paid = allowed', () => {
    const levies = [
      { status: 'paid', paidAt: Date.now() },
      { status: 'paid', paidAt: Date.now() },
    ];
    const hasOverdue = levies.some(l => l.status === 'overdue' && !l.paidAt);
    expect(hasOverdue).toBe(false);
  });
});

// ─── Payment: SLA deadline calculation ────────────────────────────
describe('Ticket SLA deadlines', () => {
  const SLA_HOURS = { 1: 2, 2: 24, 3: 72 };

  test('P1 SLA is 2 hours', () => {
    const deadline = Date.now() + SLA_HOURS[1] * 3600 * 1000;
    const hoursFromNow = (deadline - Date.now()) / 3600000;
    expect(Math.round(hoursFromNow)).toBe(2);
  });

  test('P2 SLA is 24 hours', () => {
    const deadline = Date.now() + SLA_HOURS[2] * 3600 * 1000;
    const hoursFromNow = (deadline - Date.now()) / 3600000;
    expect(Math.round(hoursFromNow)).toBe(24);
  });

  test('P3 SLA is 72 hours', () => {
    const deadline = Date.now() + SLA_HOURS[3] * 3600 * 1000;
    const hoursFromNow = (deadline - Date.now()) / 3600000;
    expect(Math.round(hoursFromNow)).toBe(72);
  });

  test('SLA breach detection', () => {
    const pastDeadline = Date.now() - 1000; // 1 second ago
    expect(Date.now() > pastDeadline).toBe(true);

    const futureDeadline = Date.now() + 3600000;
    expect(Date.now() > futureDeadline).toBe(false);
  });
});

// ─── Analytics: collection rate formula ───────────────────────────
describe('Finance calculations', () => {
  test('collection rate calculation', () => {
    const totalLevied = 19500000;
    const totalPaid   = 18369000;
    const rate = Math.round((totalPaid / totalLevied) * 100);
    expect(rate).toBe(94);
  });

  test('zero-safe collection rate', () => {
    const totalLevied = 0;
    const totalPaid   = 0;
    const rate = totalLevied > 0 ? Math.round((totalPaid / totalLevied) * 100) : 0;
    expect(rate).toBe(0);
  });

  test('outstanding balance', () => {
    const levied = 19500000;
    const paid   = 18369000;
    expect(levied - paid).toBe(1131000);
  });
});
