
import fastify from "fastify"
import { connectToDatabase } from "./db/DataBase.js";
import { notificationAuth, notificationIsBackendAuth } from "./middleware/notificationAuth.js";
import searchRoutes from "./search/searchRoutes.js";
import {
    createNotification,
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead
} from "./notifications/handlers.js";

const server = fastify();
server.decorateRequest("userId", null);
// server.register(searchRoutes);
server.get("/api/search/", { preHandler: notificationAuth , handler: searchRoutes });

server.get("/api/notifications", { preHandler: notificationAuth }, listNotifications);
server.get("/api/notifications/unread-count", { preHandler: notificationAuth }, getUnreadCount);
server.post("/api/notifications", { preHandler: notificationIsBackendAuth }, createNotification);
server.patch("/api/notifications/:notification_id", { preHandler: notificationAuth }, markNotificationRead);
server.post("/api/notifications/read-all", { preHandler: notificationAuth }, markAllNotificationsRead);
server.delete("/api/notifications/:notification_id", { preHandler: notificationAuth }, deleteNotification);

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
