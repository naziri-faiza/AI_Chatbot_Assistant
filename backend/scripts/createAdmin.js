/**
 * Controlled CLI script to create or promote an initial administrator account.
 * Usage:
 *   node scripts/createAdmin.js --email admin@example.com --name "Admin User" --password "StrongPassword123!"
 * Or via environment variables: ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD
 */
require("dotenv").config();
const bcrypt = require("bcryptjs");
const pool = require("../db");

function getArg(flag) {
    const idx = process.argv.indexOf(flag);
    if (idx !== -1 && process.argv[idx + 1]) {
        return process.argv[idx + 1];
    }
    return null;
}

async function run() {
    const email = (getArg("--email") || process.env.ADMIN_EMAIL || "")
        .trim()
        .toLowerCase();
    const name = (getArg("--name") || process.env.ADMIN_NAME || "Administrator").trim();
    const password = getArg("--password") || process.env.ADMIN_PASSWORD || "";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        console.error("Valid --email (or ADMIN_EMAIL) is required.");
        process.exit(1);
    }

    if (!password || password.length < 8) {
        console.error("A password of at least 8 characters (--password or ADMIN_PASSWORD) is required.");
        process.exit(1);
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const existing = await pool.query(
            `SELECT id FROM users WHERE email = $1 LIMIT 1`,
            [email]
        );

        if (existing.rows.length > 0) {
            const updated = await pool.query(
                `UPDATE users
                 SET name = $1, password_hash = $2, role = 'admin', is_active = true, updated_at = NOW()
                 WHERE email = $3
                 RETURNING id, name, email, role`,
                [name, passwordHash, email]
            );
            console.log("Existing user promoted to admin:", updated.rows[0]);
        } else {
            const inserted = await pool.query(
                `INSERT INTO users (name, email, password_hash, role, is_active)
                 VALUES ($1, $2, $3, 'admin', true)
                 RETURNING id, name, email, role`,
                [name, email, passwordHash]
            );
            console.log("Admin user created:", inserted.rows[0]);
        }
    } catch (error) {
        console.error("Failed to create admin:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

run();
