import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
    user: process.env.POSTGRES_USER,
    host: process.env.POSTGRES_HOST || "db",
    database: process.env.POSTGRES_DB,
    password: process.env.POSTGRES_PASSWORD,
    port: Number(process.env.POSTGRES_PORT) || 5432
});

// Print errors that happen on idle clients
pool.on("error", (error) => {
    console.error("❌ Unexpected PostgreSQL pool error:");
    console.error(error);
});

export async function connectToDatabase() {
    let client;

    try {
        console.log("🔄 Connecting to PostgreSQL...");

        client = await pool.connect();

        console.log("✅ PostgreSQL connection established.");

        await client.query(`
            CREATE TABLE IF NOT EXISTS notifications (
                id BIGSERIAL PRIMARY KEY,
                recipient_id BIGINT NOT NULL,
                actor_id BIGINT,
                event_type VARCHAR(32) NOT NULL CHECK (event_type IN (
                    'post_created',
                    'post_updated',
                    'post_deleted',
                    'post_liked',
                    'post_reaction_updated',
                    'post_unliked',
                    'comment_created',
                    'comment_deleted',
                    'friend_request',
                    'friend_request_accepted',
                    'friend_request_rejected',
                    'friend_request_cancelled',
                    'friend_removed'
                )),
                message VARCHAR(300) NOT NULL,
                target_url VARCHAR(500) NOT NULL DEFAULT '',
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `);

        console.log("✅ Notifications table is ready.");

        await client.query(`
            CREATE INDEX IF NOT EXISTS notifications_recipient_read_created_idx
            ON notifications (recipient_id, is_read, created_at DESC)
        `);

        console.log("✅ Notifications index is ready.");

    } catch (error) {
        console.error("❌ Database initialization failed!");
        console.error("Error name:", error.name);
        console.error("Error message:", error.message);
        console.error("Error code:", error.code);
        console.error("Full error:", error);

        throw error;
    } finally {
        if (client) {
            client.release();
            console.log("🔌 PostgreSQL client released.");
        }
    }
}
