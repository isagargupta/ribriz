import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import './db.js';
import { seedIfEmpty, ensureDemoTeam } from './seed.js';
import { loadUser } from './auth.js';
import publicRoutes from './routes/public.js';
import appRoutes from './routes/applications.js';
import adminRoutes from './routes/admin.js';
import caseRoutes from './routes/cases.js';
import workspaceRoutes from './routes/workspace.js';
import { emailMode } from './email.js';
import { HttpError } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
seedIfEmpty();
ensureDemoTeam();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(loadUser);

// CSRF mitigation: state-changing API calls must come from our own origin (same-site cookie + JSON/fetch).
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin && new URL(origin).host !== req.get('host') && !process.env.ALLOWED_ORIGIN?.split(',').includes(origin)) {
    return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', publicRoutes);
app.use('/api/applications', appRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Serve the built client in production
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 15 MB).' : err.message });
  }
  const status = err.status || 500;
  const expose = err instanceof HttpError || status < 500; // our own errors carry user-safe messages
  if (!expose) console.error(err);
  res.status(status).json({ error: expose ? err.message : 'Something went wrong. Please try again.' });
});

const PORT = Number(process.env.API_PORT || process.env.PORT) || 4000;
app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT} · email: ${emailMode()}`));
