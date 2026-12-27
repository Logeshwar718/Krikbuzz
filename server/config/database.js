
import "dotenv/config";
import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing from the environment");
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,

    // Supabase PostgreSQL requires SSL.
    ssl: {
        rejectUnauthorized: false
    },

    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
});

// Handle unexpected idle-client errors
pool.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error:", error.message);
});

export default pool;
