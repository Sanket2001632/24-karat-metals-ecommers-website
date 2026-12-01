import crypto from 'node:crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { getDb } from './db.ts';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  dob: string | null;
  city: string;
  marketing_opt_in: number;
  role: string;
}

export interface RequestWithAuth extends Request {
  authSession?: {
    id: number;
    tokenHash: string;
    csrfToken: string;
    rawToken?: string;
    user: AuthUser | null;
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

const SESSION_SIGNING_KEY = String(process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

export function isSessionSecretConfigured(): boolean {
  return Boolean(String(process.env.SESSION_SECRET || '').trim());
}

export function signSessionValue(value: string): string {
  return crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(value).digest('hex');
}

export function verifySessionSignature(value: string, signature: string): boolean {
  const expected = signSessionValue(value);
  if (!signature || signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function getUserWithRole(userId: number): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.dob, COALESCE(u.city, '') AS city,
              COALESCE(u.marketing_opt_in, 1) AS marketing_opt_in, u.status,
              COALESCE(
                (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                 WHERE ur.user_id = u.id
                 ORDER BY CASE r.name WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END
                 LIMIT 1),
                'customer'
              ) AS role
       FROM users u
       WHERE u.id = ?`
    )
    .get(userId) as (AuthUser & { status: string }) | undefined;

  if (!row || row.status !== 'active') return null;
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    dob: row.dob || null,
    city: row.city || '',
    marketing_opt_in: Number(row.marketing_opt_in ?? 1),
    role: row.role,
  };
}

function getCookieOptions(req: Request): CookieOptions & { partitioned?: boolean } {
  const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  return {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  };
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  res.cookie('24km_sid', rawToken, {
    ...getCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  } as CookieOptions);
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie('24km_sid', getCookieOptions(req) as CookieOptions);
}

function shouldCreateAnonymousSession(req: Request): boolean {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const p = req.path || '';
  return p === '/csrf' || p === '/me' || p.startsWith('/me/') || p.startsWith('/admin/');
}

export function getOrCreateSession(req: Request, res: Response): {
  id: number;
  tokenHash: string;
  csrfToken: string;
  rawToken?: string;
  user: AuthUser | null;
} | undefined {
  const db = getDb();
  const cookieToken = typeof req.cookies?.['24km_sid'] === 'string' ? req.cookies['24km_sid'] : '';
  const headerToken = typeof req.get('X-Session-Token') === 'string' ? req.get('X-Session-Token')!.trim() : '';
  const candidates = [headerToken, cookieToken].filter((t, i, arr) => Boolean(t) && arr.indexOf(t) === i);

  for (const rawToken of candidates) {
    const tokenHash = hashToken(rawToken);
    const session = db
      .prepare(
        `SELECT id, user_id, csrf_token, expires_at
         FROM sessions
         WHERE token_hash = ? AND expires_at > datetime('now')`
      )
      .get(tokenHash) as
      | { id: number; user_id: number | null; csrf_token: string; expires_at: string }
      | undefined;

    if (session) {
      const user = session.user_id ? getUserWithRole(Number(session.user_id)) : null;
      return {
        id: Number(session.id),
        tokenHash,
        csrfToken: session.csrf_token,
        rawToken,
        user,
      };
    }
  }

  if (!shouldCreateAnonymousSession(req)) {
    return undefined;
  }

  const newToken = randomToken(32);
  const newHash = hashToken(newToken);
  const csrfToken = randomToken(24);
  const inserted = db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at)
       VALUES (?, NULL, ?, datetime('now', '+7 days'))`
    )
    .run(newHash, csrfToken);

  setSessionCookie(req, res, newToken);

  return {
    id: Number(inserted.lastInsertRowid),
    tokenHash: newHash,
    csrfToken,
    rawToken: newToken,
    user: null,
  };
}

export function attachSession(req: Request, res: Response, next: NextFunction): void {
  try {
    (req as RequestWithAuth).authSession = getOrCreateSession(req, res);
    next();
  } catch (err) {
    next(err);
  }
}

export function rotateSessionUser(
  req: Request,
  res: Response,
  userId: number | null
): { csrfToken: string; sessionToken: string } {
  const db = getDb();
  const current = (req as RequestWithAuth).authSession;
  if (current) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(current.id);
  }

  const newToken = randomToken(32);
  const newHash = hashToken(newToken);
  const csrfToken = randomToken(24);
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at)
     VALUES (?, ?, ?, datetime('now', '+7 days'))`
  ).run(newHash, userId, csrfToken);

  setSessionCookie(req, res, newToken);
  return { csrfToken, sessionToken: newToken };
}

export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const session = (req as RequestWithAuth).authSession;
  const headerToken = req.get('X-CSRF-Token') || '';
  if (!session || !headerToken || headerToken.length !== session.csrfToken.length) {
    res.status(403).json({
      success: false,
      error: { code: 'CSRF_INVALID', message: 'Invalid or missing CSRF token. Refresh the page and try again.' },
    });
    return;
  }
  const ok = crypto.timingSafeEqual(Buffer.from(headerToken), Buffer.from(session.csrfToken));
  if (!ok) {
    res.status(403).json({
      success: false,
      error: { code: 'CSRF_INVALID', message: 'Invalid or missing CSRF token. Refresh the page and try again.' },
    });
    return;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = (req as RequestWithAuth).authSession?.user;
  if (!user) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
    });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = (req as RequestWithAuth).authSession?.user;
  if (!user) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Administrator authentication is required.' },
    });
    return;
  }
  if (!['admin', 'super_admin'].includes(user.role)) {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'You do not have administrator permissions.' },
    });
    return;
  }
  next();
}

export function checkRateLimit(bucket: string, identifier: string, maxRequests: number, windowSeconds: number): boolean {
  const db = getDb();
  const key = `${bucket}:${identifier}`;
  const now = Math.floor(Date.now() / 1000);
  const existing = db.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').get(key) as
    | { count: number; reset_at: number }
    | undefined;

  if (!existing || existing.reset_at <= now) {
    db.prepare('INSERT OR REPLACE INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)').run(
      key,
      now + windowSeconds
    );
    return true;
  }

  if (existing.count >= maxRequests) {
    return false;
  }

  db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').run(key);
  return true;
}

export function writeAuditLog(
  actorUserId: number | null,
  action: string,
  entityType: string,
  entityId: number | null,
  metadata: Record<string, unknown> = {}
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
     VALUES (?, ?, ?, ?, ?)`
  ).run(actorUserId, action, entityType, entityId, JSON.stringify(metadata));
}
