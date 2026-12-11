export async function notificationAuth(request, reply) {

    console.log("Notification Auth Middleware Invoked");

    let userId;
    try{
        const response = await fetch("http://backend:8000/api/users/me/", {headers:{
            "cookie": request.headers.cookie || ""
        }});
        if (!response.ok) {
            throw new Error("Failed to fetch user data");
        }
        // console.log("User data:", await response.json());
        const userData = await response.json();
        userId = userData.id;
    }catch(err){
       /// console.error("Error fetching user data:", err);
        return reply.code(401).send({ error: "Notification identity is not configured." });
    }


    request.userId = userId;
}



export async function notificationIsBackendAuth(request, reply) {
    const secret = process.env.NOTIFICATION_SERVICE_SECRET;
    const requestSecret = request.headers["x-notification-service-secret"];
    if (!secret || typeof requestSecret !== "string" || secret !== requestSecret) {
        return reply.code(401).send({ error: "Unauthorized" });
    }

    const actorId = Number(request.body?.actor_id);
    if (!Number.isSafeInteger(actorId) || actorId < 1) {
        return reply.code(400).send({ error: "A valid actor_id is required." });
    }

    request.userId = actorId;
}

