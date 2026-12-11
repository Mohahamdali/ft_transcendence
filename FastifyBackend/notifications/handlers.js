import { pool } from "../db/DataBase.js";

export async function listNotifications(request, reply) {
    const result = await pool.query(
        `SELECT id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at
         FROM notifications
         WHERE recipient_id = $1
         ORDER BY created_at DESC`,
        [request.userId]
    );

    return reply.code(200).send(result.rows);
}

export async function getUnreadCount(request, reply) {
    const result = await pool.query(
        "SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = $1 AND is_read = FALSE",
        [request.userId]
    );

    return reply.code(200).send(result.rows[0]);
}

export async function createNotification(request, reply) {
    const { recipient_id, event_type, message, target_url = "" } = request.body;
    const result = await pool.query(
        `INSERT INTO notifications (recipient_id, actor_id, event_type, message, target_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at`,
        [recipient_id, request.userId, event_type, message, target_url]
    );

    return reply.code(201).send(result.rows[0]);
}

export async function markNotificationRead(request, reply) {
    const result = await pool.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = $1 AND recipient_id = $2
         RETURNING id, recipient_id, actor_id, event_type, message, target_url, is_read, created_at`,
        [request.params.notification_id, request.userId]
    );

    if (result.rowCount === 0) {
        return reply.code(404).send({ error: "Notification not found." });
    }

    return reply.code(200).send(result.rows[0]);
}

export async function markAllNotificationsRead(request, reply) {
    const result = await pool.query(
        "UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1 AND is_read = FALSE",
        [request.userId]
    );

    return reply.code(200).send({ updated: result.rowCount });
}

export async function deleteNotification(request, reply) {
    const result = await pool.query(
        "DELETE FROM notifications WHERE id = $1 AND recipient_id = $2",
        [request.params.notification_id, request.userId]
    );

    return reply.code(200).send({ deleted: result.rowCount });
}
