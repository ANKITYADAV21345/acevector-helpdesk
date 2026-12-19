import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { AppError, asyncHandler } from './error.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export async function loadRolePermissions(role) {
  if (role === 'ADMIN') {
    const [rows] = await pool.query('SELECT permission_key FROM role_permissions WHERE role = ? AND enabled = 1', [role]);
    const perms = new Set(rows.map((r) => r.permission_key));
    // Core admin governance permissions are always enforced for safety
    perms.add('admin.users');
    perms.add('admin.permissions');
    perms.add('admin.audit');
    return Array.from(perms);
  }
  try {
    const [rows] = await pool.query('SELECT permission_key FROM role_permissions WHERE role = ? AND enabled = 1', [role]);
    return rows.map((r) => r.permission_key);
  } catch {
    return [];
  }
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const queryToken = req.query.token ? String(req.query.token) : null;
  const token = bearer || queryToken;
  if (!token) throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'Invalid or expired session token.', 'INVALID_TOKEN');
  }

  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.department, u.job_title, u.team_id,
            u.preferred_locale, u.is_active, u.is_demo_account, u.last_login_at,
            t.name AS team_name, t.category_key AS team_category
       FROM users u LEFT JOIN teams t ON t.id = u.team_id WHERE u.id = ? LIMIT 1`,
    [decoded.sub]
  );
  if (!rows.length) throw new AppError(401, 'Account no longer exists.', 'UNAUTHORIZED');
  if (rows[0].is_active === 0) throw new AppError(403, 'Your account has been deactivated by an administrator.', 'ACCOUNT_DISABLED');

  const permissions = await loadRolePermissions(rows[0].role);
  req.user = { ...rows[0], is_active: Boolean(rows[0].is_active), permissions };
  next();
});

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action.', 'FORBIDDEN'));
    }
    next();
  };
}

export function requirePermission(permissionKey) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    if (req.user.role === 'ADMIN' && ['admin.users', 'admin.permissions', 'admin.audit'].includes(permissionKey)) {
      return next();
    }
    if (!Array.isArray(req.user.permissions) || !req.user.permissions.includes(permissionKey)) {
      return next(new AppError(403, `Missing required permission: ${permissionKey}`, 'PERMISSION_DENIED'));
    }
    next();
  };
}

export function hasPermission(user, permissionKey) {
  if (!user) return false;
  if (user.role === 'ADMIN' && ['admin.users', 'admin.permissions', 'admin.audit'].includes(permissionKey)) return true;
  return Array.isArray(user.permissions) && user.permissions.includes(permissionKey);
}
