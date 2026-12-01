import { initDb } from './db.ts';
import { hashPassword } from './auth.ts';

const [, , emailArg, passwordArg, nameArg] = process.argv;

if (!emailArg || !passwordArg) {
  console.error('Usage: npx tsx src/setup-admin.ts <email> <password> [name]');
  process.exit(1);
}

if (passwordArg.length < 10) {
  console.error('Password must be at least 10 characters long.');
  process.exit(1);
}

const db = initDb();
const email = emailArg.trim().toLowerCase();
const name = (nameArg || 'Store administrator').trim();

const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
let userId: number;

if (existing) {
  db.prepare(
    `UPDATE users SET name = ?, password_hash = ?, email_verified_at = COALESCE(email_verified_at, datetime('now')), status = 'active', updated_at = datetime('now')
     WHERE id = ?`
  ).run(name, hashPassword(passwordArg), existing.id);
  userId = Number(existing.id);
} else {
  const res = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, email_verified_at, status)
       VALUES (?, ?, ?, datetime('now'), 'active')`
    )
    .run(name, email, hashPassword(passwordArg));
  userId = Number(res.lastInsertRowid);
}

const adminRole = db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get() as { id: number };
db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, adminRole.id);

console.log(`Administrator account ready for ${email} (user #${userId}).`);
