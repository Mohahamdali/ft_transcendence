
import fastify from "fastify"
import { connectToDatabase, pool } from "./DataBase.js";
import { notificationAuth, notificationIsBackendAuth } from "./middleware/notificationAuth.js";

const server = fastify();
server.decorateRequest("userId", null);



server.get("/api/notifications", {preHandler: notificationAuth},async (request, reply) => {

    
    const values = [request.userId];
    let query = `
        SELECT id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at
        FROM notifications
        WHERE recipient_id = $1 ORDER BY created_at DESC
    `;

    const result = await pool.query(query, values);
    
    return reply.code(200).send(result.rows);
});



server.get("/api/notifications/unread-count", {/// 
    preHandler: notificationAuth
}, async (request, reply) => {
    const result = await pool.query(
        "SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = $1 AND is_read = FALSE",
        [request.userId]
    );
    return reply.code(200).send(result.rows[0]);
});

server.post("/api/notifications", {
    preHandler: notificationIsBackendAuth
}, async (request, reply) => {
    const { recipient_id, event_type, message, target_url = "" } = request.body;
    const result = await pool.query(
        `INSERT INTO notifications (recipient_id, actor_id, event_type, message, target_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at`,
        [recipient_id, request.userId, event_type, message, target_url]
    );
    return reply.code(201).send(result.rows[0]);
});

server.patch("/api/notifications/:notification_id", { 
    preHandler: notificationAuth
}, async (request, reply) => {
    const result = await pool.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = $2 AND recipient_id = $3
         RETURNING id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at`,
        [ request.params.notification_id, request.userId]
    );

    if (result.rowCount === 0) {
        return reply.code(404).send({ error: "Notification not found." });
    }
    return reply.code(200).send(result.rows[0]);
});

server.post("/api/notifications/read-all", {
    preHandler: notificationAuth
}, async (request, reply) => {
    const result = await pool.query(
        "UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1 AND is_read = FALSE",
        [request.userId]
    );
    return reply.code(200).send({ updated: result.rowCount });
});

/// localhost:6060/api/notifications/7

server.delete("/api/notifications/:notification_id", {preHandler: notificationAuth}, 
    async (request, reply) => {
        const notificationId = request.params.notification_id;
        const result = await pool.query(
            `DELETE FROM notifications WHERE id = $1 AND recipient_id = $2`,
            [notificationId, request.userId]
        );
        return reply.code(200).send({ deleted: result.rowCount });
    }

);

async function start() {
    try {
        await connectToDatabase();

        await server.listen({
            port: 80,
            host: "0.0.0.0"
        });

        console.log("Notification API server is running on port 80");
    } catch (error) {
        server.log.error(error);
        process.exit(1);
    }
}


start();

console.log("Notification API server is running on port 80");
