import bcrypt from "bcryptjs";
import pg from "pg";

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) {
  console.error("Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) in .env");
  process.exit(1);
}

const pool = new pg.Pool();

try {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  // $1, $2, $3 keep user input separate from SQL (prevents SQL injection)
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT ((lower(email))) DO NOTHING
     RETURNING id`,
    [ADMIN_NAME, ADMIN_EMAIL.trim().toLowerCase(), passwordHash]
  );

  console.log(
    result.rowCount === 1
      ? `Admin created with id ${result.rows[0].id}`
      : "This email already exists. Nothing changed."
  );
} catch (error) {
  console.error("Could not create admin:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}