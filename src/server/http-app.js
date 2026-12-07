const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { AUTH_COOKIE_NAME, cookieValue } = require('./socket/auth');
const ROOM_COOKIE_NAME = 'humblewood_room';

const FRONTEND_FILES = ['index.html', 'app.js', 'style.css'];
const APP_ROUTES = ['/', '/map', '/characters', '/almanac', '/jukebox', '/library', '/dice'];
const LIBRARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf',
  '.txt', '.md', '.markdown', '.json', '.csv', '.js', '.ts', '.css', '.html', '.xml', '.yaml', '.yml'
]);
const AUTH_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const AUTH_ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const AUTH_ATTEMPT_LIMIT = 12;
const MAX_TRACKED_AUTH_ADDRESSES = 10000;
const AUTH_ATTEMPT_PRUNE_INTERVAL_MS = 60 * 1000;

function authCookie(req, token, maxAge = AUTH_SESSION_MAX_AGE_SECONDS) {
  const secure = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  return [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token || '')}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : '',
    `Max-Age=${Math.max(0, Number(maxAge) || 0)}`,
    maxAge ? '' : 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ].filter(Boolean).join('; ');
}

function roomCookie(req, roomId, maxAge = AUTH_SESSION_MAX_AGE_SECONDS) {
  const secure = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  return [
    `${ROOM_COOKIE_NAME}=${encodeURIComponent(roomId || '')}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : '',
    `Max-Age=${Math.max(0, Number(maxAge) || 0)}`,
    maxAge ? '' : 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ].filter(Boolean).join('; ');
}

function frontendFile(config, filename) {
  const publicFile = path.join(config.publicDir, filename);
  const rootFile = path.join(config.rootDir, filename);
  return fs.existsSync(publicFile) ? publicFile : rootFile;
}

function humanizeTrackFilename(filename) {
  return path.basename(filename, path.extname(filename))
    .replace(/^\d{10,}-/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function safeAudioFilename(filename) {
  const extension = path.extname(filename).toLowerCase();
  const basename = path.basename(filename, extension)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 180) || 'track';
  return `${basename}.mp3`;
}

function listMp3Tracks(directory, urlPrefix, source) {
  let entries = [];
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter(entry => entry.isFile() && path.extname(entry.name).toLowerCase() === '.mp3')
    .map(entry => ({
      id: `${source}:${entry.name}`,
      title: humanizeTrackFilename(entry.name),
      url: `${urlPrefix}/${encodeURIComponent(entry.name)}`,
      source
    }));
}

function createHttpApp(config, getRoom = () => null) {
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.mkdirSync(config.musicDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, config.uploadDir),
    filename: (req, file, callback) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      callback(null, `${Date.now()}-${safeName}`);
    }
  });
  const upload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, file.mimetype.startsWith('image/') && ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(extension));
    }
  });
  const audioStorage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, config.musicDir),
    // A stable filename keeps old /music/name.mp3 playlist entries working
    // after the corresponding repository track is uploaded once.
    filename: (req, file, callback) => callback(null, safeAudioFilename(file.originalname))
  });
  const audioUpload = multer({
    storage: audioStorage,
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, extension === '.mp3' && ['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(file.mimetype));
    }
  });
  const libraryUpload = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const isText = file.mimetype.startsWith('text/') || [
        'application/json', 'application/javascript', 'application/xml',
        'application/pdf', 'application/yaml', 'application/x-yaml'
      ].includes(file.mimetype);
      const isImage = file.mimetype.startsWith('image/');
      callback(null, LIBRARY_EXTENSIONS.has(extension) && (isText || isImage));
    }
  });
  const app = express();
  const authAttempts = new Map();
  let lastAuthAttemptPruneAt = 0;

  function roomForRequest(req) {
    const selectedId = cookieValue(req.headers.cookie, ROOM_COOKIE_NAME);
    return selectedId ? getRoom(selectedId) : getRoom();
  }

  async function dmIdentity(req) {
    const identity = await tableIdentity(req);
    return identity?.role === 'dm' ? { room: roomForRequest(req), identity } : null;
  }

  async function tableIdentity(req) {
    const room = roomForRequest(req);
    const token = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
    if (!room || !token) return null;
    return room.authSessionIdentity(token);
  }

  async function requireTableSession(req, res, next) {
    try {
      if (await tableIdentity(req)) return next();
      // Keep private asset existence opaque to unauthenticated callers.
      return res.status(404).end();
    } catch (error) {
      console.error('HTTP asset authorization failed:', error.message);
      return res.status(503).end();
    }
  }

  async function requireDm(req, res, next) {
    try {
      if (await dmIdentity(req)) return next();
      return res.status(403).json({ error: 'Only the Dungeon Master can upload files.' });
    } catch (error) {
      console.error('HTTP upload authorization failed:', error.message);
      return res.status(503).json({ error: 'The upload could not be authorized right now.' });
    }
  }

  app.set('trust proxy', config.proxyTrust);
  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "base-uri 'self'",
      "connect-src 'self'",
      "font-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "frame-src 'self'",
      "img-src 'self' data:",
      "media-src 'self'",
      "object-src 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'"
    ].join('; '));
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=()');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(express.json());
  app.get('/healthz', (req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });
  app.get('/readyz', async (req, res) => {
    const room = getRoom();
    if (!room) return res.status(503).json({ ok: false, status: 'starting' });
    try {
      await room.ready;
      if (room.mysqlReady) await room.mysqlReady;
      return res.json({ ok: true, status: 'ready' });
    } catch (error) {
      console.error('Readiness check failed:', error.message);
      return res.status(503).json({ ok: false, status: 'unavailable' });
    }
  });
  app.get('/room-config.js', (req, res) => {
    const room = getRoom();
    res.type('application/javascript').send(`window.HUMBLEWOOD_DEFAULT_ROOM_ID=${JSON.stringify(room?.roomId || null)};`);
  });
  // These paths must precede publicDir: uploadDir defaults to public/uploads,
  // so the general static handler would otherwise bypass this session check.
  app.use('/uploads', requireTableSession, express.static(config.uploadDir, { fallthrough: false }));
  app.use('/music', requireTableSession, express.static(config.musicDir, { fallthrough: false }));
  app.use(express.static(config.publicDir));

  function authAttemptKey(req) {
    return String(req.ip || req.socket?.remoteAddress || 'unknown');
  }

  function pruneAuthAttempts(now) {
    if (now - lastAuthAttemptPruneAt < AUTH_ATTEMPT_PRUNE_INTERVAL_MS) return;
    lastAuthAttemptPruneAt = now;
    const cutoff = now - AUTH_ATTEMPT_WINDOW_MS;
    for (const [address, attempts] of authAttempts) {
      const recent = attempts.filter(time => time > cutoff);
      if (recent.length) authAttempts.set(address, recent);
      else authAttempts.delete(address);
    }
  }

  function tooManyAuthAttempts(req) {
    const key = authAttemptKey(req);
    const now = Date.now();
    pruneAuthAttempts(now);
    const attempts = authAttempts.get(key) || [];
    const cutoff = now - AUTH_ATTEMPT_WINDOW_MS;
    const recent = attempts.filter(time => time > cutoff);
    if (recent.length) authAttempts.set(key, recent);
    else authAttempts.delete(key);
    if (recent.length >= AUTH_ATTEMPT_LIMIT) return true;
    return !authAttempts.has(key) && authAttempts.size >= MAX_TRACKED_AUTH_ADDRESSES;
  }

  function recordAuthFailure(req) {
    const key = authAttemptKey(req);
    if (!authAttempts.has(key) && authAttempts.size >= MAX_TRACKED_AUTH_ADDRESSES) return;
    authAttempts.set(key, [...(authAttempts.get(key) || []), Date.now()].slice(-AUTH_ATTEMPT_LIMIT));
  }

  app.post('/api/auth/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (tooManyAuthAttempts(req)) {
      return res.status(429).json({ ok: false, message: 'Too many sign-in attempts. Please wait a few minutes.' });
    }
    const requestedRoomId = req.body?.roomId || cookieValue(req.headers.cookie, ROOM_COOKIE_NAME);
    let room = requestedRoomId ? getRoom(requestedRoomId) : getRoom();
    if (!room && req.body?.inviteCode) room = getRoom();
    if (requestedRoomId && !room && !req.body?.inviteCode) return res.status(403).json({ ok: false, message: 'That room is not available.' });
    if (!room) return res.status(503).json({ ok: false, message: 'The table is still waking up. Please try again.' });
    try {
      const inviteRoomId = req.body?.role === 'player' && req.body?.inviteCode
        ? await room.resolveInviteRoomId(req.body.inviteCode)
        : null;
      if (inviteRoomId && Number(inviteRoomId) !== Number(room.roomId)) {
        room = getRoom(inviteRoomId);
        if (!room) return res.status(401).json({ ok: false, message: 'That invitation code is invalid, expired, or already used.' });
      }
      const identity = await room.authenticateIdentity(req.body || {});
      if (!identity.ok) {
        recordAuthFailure(req);
        return res.status(401).json({ ok: false, message: identity.message });
      }
      authAttempts.delete(authAttemptKey(req));
      const previousToken = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
      if (previousToken) await room.revokeAuthSession(previousToken);
      const session = await room.createAuthSession(identity);
      res.setHeader('Set-Cookie', [authCookie(req, session.token), ...(room.roomId ? [roomCookie(req, room.roomId)] : [])]);
      return res.json({
        ok: true,
        role: identity.role,
        name: identity.name,
        username: identity.username || null,
        expiresAt: session.expiresAt,
        roomId: identity.roomId || room.roomId
      });
    } catch (error) {
      console.error('HTTP sign-in failed:', error.message);
      return res.status(500).json({ ok: false, message: 'The account could not be checked right now. Please try again.' });
    }
  });

  app.get('/api/auth/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const room = roomForRequest(req);
    const token = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
    if (!room || !token) return res.status(401).json({ ok: false });
    try {
      const identity = await room.authSessionIdentity(token);
      if (!identity) {
        res.setHeader('Set-Cookie', authCookie(req, '', 0));
        return res.status(401).json({ ok: false });
      }
      return res.json({ ok: true, ...identity });
    } catch (error) {
      console.error('HTTP session check failed:', error.message);
      return res.status(500).json({ ok: false });
    }
  });

  app.delete('/api/auth/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const room = roomForRequest(req);
    const token = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
    try {
      if (room && token) await room.revokeAuthSession(token);
    } catch (error) {
      console.error('Session sign-out failed:', error.message);
    }
    res.setHeader('Set-Cookie', authCookie(req, '', 0));
    return res.status(204).end();
  });

  app.get('/api/rooms', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const room = roomForRequest(req);
      const token = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
      const identity = room && token ? await room.authSessionIdentity(token) : null;
      if (!identity) return res.status(401).json({ ok: false, rooms: [] });
      return res.json({ ok: true, rooms: await room.listRoomsForUser(identity.userId, identity.role), activeRoomId: room.roomId });
    } catch (error) {
      console.error('Room list could not be loaded:', error.message);
      return res.status(503).json({ ok: false, rooms: [] });
    }
  });

  app.post('/api/rooms', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const access = await dmIdentity(req);
      if (!access) return res.status(403).json({ ok: false, message: 'Only the Dungeon Master can create rooms.' });
      if (typeof getRoom.createRoomForDm !== 'function') {
        return res.status(501).json({ ok: false, message: 'Room creation requires the MySQL runtime.' });
      }
      const created = await getRoom.createRoomForDm({ name: req.body?.name, createdBy: access.identity.userId });
      return res.status(201).json({ ok: true, room: created });
    } catch (error) {
      console.error('Room creation failed:', error.message);
      return res.status(400).json({ ok: false, message: error.message || 'That room could not be created.' });
    }
  });

  app.post('/api/rooms/active', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = cookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
    const targetRoom = getRoom(req.body?.roomId);
    if (!token || !targetRoom) return res.status(403).json({ ok: false, message: 'That room is not available.' });
    try {
      const identity = await targetRoom.authSessionIdentity(token);
      if (!identity) return res.status(403).json({ ok: false, message: 'You are not a member of that room.' });
      res.setHeader('Set-Cookie', roomCookie(req, targetRoom.roomId));
      return res.json({ ok: true, roomId: targetRoom.roomId });
    } catch (error) {
      console.error('Room selection could not be checked:', error.message);
      return res.status(503).json({ ok: false, message: 'That room could not be selected right now.' });
    }
  });

  // Keep repositories that store the three original frontend files at the
  // project root working. Files in /public still take precedence.
  FRONTEND_FILES.forEach(filename => {
    app.get(`/${filename}`, (req, res, next) => {
      const selected = frontendFile(config, filename);
      if (!fs.existsSync(selected)) return next();
      res.sendFile(selected);
    });
  });

  app.post('/api/upload', requireDm, upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file' });
    res.json({ url: `/uploads/${req.file.filename}`, name: req.file.originalname });
  });

  app.post('/api/upload/audio', requireDm, (req, res) => {
    audioUpload.single('file')(req, res, error => {
      if (error) {
        const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({ error: error.message || 'The MP3 could not be uploaded.' });
      }
      if (!req.file) return res.status(400).json({ error: 'Choose an MP3 file.' });
      return res.json({
        url: `/music/${encodeURIComponent(req.file.filename)}`,
        name: req.file.originalname
      });
    });
  });

  app.post('/api/upload/library', requireDm, (req, res) => {
    libraryUpload.single('file')(req, res, error => {
      if (error) {
        const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({ error: error.message || 'The file could not be uploaded.' });
      }
      if (!req.file) return res.status(400).json({ error: 'Choose a supported image, PDF, text or code file.' });
      return res.json({
        url: `/uploads/${req.file.filename}`,
        name: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size
      });
    });
  });

  app.get('/api/music', requireTableSession, (req, res) => {
    const stored = listMp3Tracks(config.musicDir, '/music', 'Server');
    // Tracks uploaded by older versions lived in the general uploads volume.
    // Continue listing them so existing campaigns are not broken by the move.
    const legacy = listMp3Tracks(config.uploadDir, '/uploads', 'Server (legacy)');
    res.json({ tracks: [...stored, ...legacy].sort((a, b) => a.title.localeCompare(b.title)) });
  });

  app.delete('/api/music/:source/:filename', async (req, res) => {
    try {
      const access = await dmIdentity(req);
      if (!access) return res.status(403).json({ error: 'Only the Dungeon Master can delete stored tracks.' });
      const source = req.params.source === 'music' ? 'music' : req.params.source === 'uploads' ? 'uploads' : '';
      const filename = decodeURIComponent(req.params.filename || '');
      if (!source || path.basename(filename) !== filename || path.extname(filename).toLowerCase() !== '.mp3') {
        return res.status(400).json({ error: 'That stored track cannot be deleted.' });
      }
      const directory = source === 'music' ? config.musicDir : config.uploadDir;
      const filePath = path.join(directory, filename);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'That stored track no longer exists.' });
      fs.unlinkSync(filePath);
      const url = `/${source}/${encodeURIComponent(filename)}`;
      const jukebox = access.room.state.jukebox;
      const removedIndex = jukebox.playlist.findIndex(track => track.url === url);
      jukebox.playlist = jukebox.playlist.filter(track => track.url !== url);
      if (removedIndex >= 0) {
        if (jukebox.currentIndex === removedIndex) {
          jukebox.currentIndex = jukebox.playlist.length ? Math.min(removedIndex, jukebox.playlist.length - 1) : -1;
          jukebox.isPlaying = false;
          jukebox.seek = 0;
        } else if (removedIndex < jukebox.currentIndex) {
          jukebox.currentIndex -= 1;
        }
      }
      access.room.persistState();
      access.room.broadcastToRoom('jukebox:update', jukebox);
      return res.json({ ok: true, url });
    } catch (error) {
      return res.status(500).json({ error: 'The stored track could not be deleted.' });
    }
  });

  // History API fallback for every client-side page. This makes refreshes and
  // shared links such as /characters behave like normal pages.
  app.get(APP_ROUTES, (req, res, next) => {
    const selected = frontendFile(config, 'index.html');
    if (!fs.existsSync(selected)) return next();
    res.sendFile(selected);
  });

  return app;
}

module.exports = { APP_ROUTES, createHttpApp };
