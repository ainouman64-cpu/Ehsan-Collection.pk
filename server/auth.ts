import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type {
  AdminPermissionMatrix,
  AdminRoleName,
  PermissionAction,
  PermissionModule,
  UserRole,
} from '../src/types.ts';
import { readDb, type StoredUser } from './db.ts';
import { hasModulePermission, resolveEffectivePermissions } from './rbac.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

export const ADMIN_SESSION_COOKIE = 'ec_admin_session';
export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes sliding idle timeout

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  return generated;
}

const SESSION_SECRET = getSessionSecret();

// Server-side sliding inactivity tracker and explicit revocation store
const activeAdminSessions = new Map<string, number>();
const revokedAdminSessions = new Set<string>();

export function touchAdminSession(jti: string): void {
  if (!jti) return;
  activeAdminSessions.set(jti, Date.now());
}

export function revokeAdminSession(jti?: string): void {
  if (!jti) return;
  activeAdminSessions.delete(jti);
  revokedAdminSessions.add(jti);
  if (revokedAdminSessions.size > 1000) {
    const first = revokedAdminSessions.values().next().value;
    if (first) revokedAdminSessions.delete(first);
  }
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  adminRole?: AdminRoleName;
  tv?: number;
  jti?: string;
  iat?: number;
  exp: number;
}

export interface AuthRequest extends Request {
  authUser?: TokenPayload;
  adminRoleName?: AdminRoleName;
  adminPermissions?: AdminPermissionMatrix;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function generateHighEntropyCode(prefix: string, groups = 3, groupLen = 4): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const parts: string[] = [];
  for (let g = 0; g < groups; g++) {
    const bytes = crypto.randomBytes(groupLen);
    let chunk = '';
    for (let i = 0; i < groupLen; i++) {
      chunk += alphabet[bytes[i] % alphabet.length];
    }
    parts.push(chunk);
  }
  return `${prefix}-${parts.join('-')}`;
}

export function signToken(payload: Omit<TokenPayload, 'exp' | 'iat'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: TokenPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!decoded.sub || !decoded.role || !decoded.exp) return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function extractCustomerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.ec_session || null;
}

function extractAdminToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[ADMIN_SESSION_COOKIE]) {
    return { token: cookies[ADMIN_SESSION_COOKIE], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function hasValidMutationOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = req.headers.origin || req.headers.referer;
  if (!expectedHost || !origin) return false;
  try {
    const parsed = new URL(String(origin));
    return parsed.host === expectedHost;
  } catch {
    return false;
  }
}

export function emitAdminSessionCookie(res: Response, token: string, ttlSeconds: number): void {
  const parts = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    `Max-Age=${Math.max(60, Math.floor(ttlSeconds))}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.append('Set-Cookie', parts.join('; '));
}

export function clearAdminSessionCookie(res: Response): void {
  const parts = [
    `${ADMIN_SESSION_COOKIE}=`,
    'Max-Age=0',
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.append('Set-Cookie', parts.join('; '));
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = extractCustomerToken(req);
  if (token) {
    const verified = verifyToken(token);
    if (verified && verified.role !== 'admin') {
      req.authUser = verified;
    }
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractCustomerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  const db = readDb();
  const dbUser = db.users.find((u) => u.id === verified.sub);
  if (dbUser && dbUser.isActive === false) {
    res.status(403).json({ error: 'This account has been deactivated.' });
    return;
  }
  req.authUser = verified;
  next();
}

export function verifyAdminRequest(req: Request): {
  ok: true;
  payload: TokenPayload;
  adminUser: StoredUser;
} | {
  ok: false;
  status: number;
  error: string;
} {
  const { token, viaCookie } = extractAdminToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Owner authentication required.' };
  }

  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!hasValidMutationOriginOrHeader(req)) {
      return { ok: false, status: 403, error: 'Cross-origin request verification failed.' };
    }
  }

  const verified = verifyToken(token);
  if (!verified) {
    return { ok: false, status: 401, error: 'Owner session expired or invalid.' };
  }
  if (verified.role !== 'admin') {
    return { ok: false, status: 403, error: 'Forbidden: Store Owner authorization required.' };
  }
  if (verified.jti && revokedAdminSessions.has(verified.jti)) {
    return { ok: false, status: 401, error: 'Owner session has been signed out.' };
  }

  // Server-side sliding inactivity timeout
  if (verified.jti) {
    const nowMs = Date.now();
    const lastSeen = activeAdminSessions.get(verified.jti);
    if (lastSeen !== undefined && nowMs - lastSeen > ADMIN_IDLE_TIMEOUT_MS) {
      activeAdminSessions.delete(verified.jti);
      revokedAdminSessions.add(verified.jti);
      return { ok: false, status: 401, error: 'Session timed out due to inactivity. Please log in again.' };
    }
    activeAdminSessions.set(verified.jti, nowMs);
  }

  const db = readDb();
  const adminUser = db.users.find((u) => u.id === verified.sub && u.role === 'admin');
  if (!adminUser) {
    return { ok: false, status: 401, error: 'Store Owner account not found.' };
  }
  if (adminUser.isActive === false) {
    return { ok: false, status: 403, error: 'Store Owner account is deactivated.' };
  }

  // Verify tokenVersion matches so changing/recovering Access Code immediately invalidates all old sessions
  const currentVersion = adminUser.tokenVersion ?? 1;
  const tokenVersion = verified.tv ?? 1;
  if (tokenVersion !== currentVersion) {
    return { ok: false, status: 401, error: 'Access Code was updated. Please sign in again.' };
  }

  return { ok: true, payload: verified, adminUser };
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const result = verifyAdminRequest(req);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const adminRoleName: AdminRoleName = result.adminUser.adminRole || 'Super Admin';
  req.authUser = result.payload;
  req.adminRoleName = adminRoleName;
  req.adminPermissions = resolveEffectivePermissions(adminRoleName, result.adminUser.permissions);
  next();
}

export function requirePermission(module: PermissionModule, action: PermissionAction) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.adminPermissions) {
      res.status(403).json({ error: 'Permission verification failed' });
      return;
    }
    if (!hasModulePermission(req.adminPermissions, module, action)) {
      res.status(403).json({
        error: `Access denied: "${req.adminRoleName}" lacks "${action}" permission on ${module}.`,
      });
      return;
    }
    next();
  };
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.adminRoleName !== 'Super Admin') {
    res.status(403).json({ error: 'Super Admin authorization is required for this operation.' });
    return;
  }
  next();
}
