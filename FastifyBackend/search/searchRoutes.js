import { pool } from "../db/DataBase.js";

export default async function searchRoutes (request, reply) {
        const query = request.query.q?.trim();
        const searchType = request.query.type || "all";
        const sort = request.query.sort || "relevance";
        const page = Number(request.query.page || 1);
        const pageSize = Number(request.query.page_size || 10);
        const online = request.query.online;
        const author = request.query.author?.trim();

        if (typeof query !== "string" || query.length < 1 || query.length > 100) {
            return reply.code(400).send({ error: "q must contain between 1 and 100 characters." });
        }
        if (!["all", "users", "posts"].includes(searchType)) {
            return reply.code(400).send({ error: "type must be all, users, or posts." });
        }
        if (!["relevance", "newest", "oldest", "username"].includes(sort)) {
            return reply.code(400).send({ error: "Invalid sort option." });
        }
        if (searchType === "users" && ["newest", "oldest"].includes(sort)) {
            return reply.code(400).send({ error: "Use relevance or username when searching users." });
        }
        if (!Number.isSafeInteger(page) || page < 1
            || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50
            || !Number.isSafeInteger((page - 1) * pageSize)) {
            return reply.code(400).send({ error: "Invalid page or page_size." });
        }
        if (online !== undefined && online !== "true" && online !== "false") {
            return reply.code(400).send({ error: "online must be true or false." });
        }
        if (author !== undefined && (!author || author.length > 150)) {
            return reply.code(400).send({ error: "author must contain between 1 and 150 characters." });
        }

        const pattern = `%${query}%`;
        const offset = (page - 1) * pageSize;
        const paginationUrl = (targetPage) => {
            const parameters = new URLSearchParams({
                q: query,
                type: searchType,
                sort,
                page: String(targetPage),
                page_size: String(pageSize)
            });
            if (online !== undefined && searchType !== "posts") {
                parameters.set("online", online);
            }
            if (author && searchType !== "users") {
                parameters.set("author", author);
            }
            return `/api/search/?${parameters.toString()}`;
        };
        const makePage = (count, results) => ({
            count,
            next: offset + results.length < count ? paginationUrl(page + 1) : null,
            previous: page > 1 ? paginationUrl(page - 1) : null,
            results
        });

        let usersPage = makePage(0, []);
        if (searchType !== "posts") {
            const conditions = [
                "id <> $1",
                "(username ILIKE $2 OR first_name ILIKE $2 OR last_name ILIKE $2)"
            ];
            const values = [request.userId, pattern];
            if (online !== undefined) {
                values.push(online === "true");
                conditions.push(`is_online = $${values.length}`);
            }

            const where = conditions.join(" AND ");
            const countResult = await pool.query(
                `SELECT COUNT(*) AS count FROM users_user WHERE ${where}`,
                values
            );
            const count = Number(countResult.rows[0].count);
            const resultValues = [...values];
            let orderBy;
            if (sort === "username") {
                orderBy = "username, id";
            } else {
                resultValues.push(query);
                const rankParameter = `$${resultValues.length}`;
                orderBy = `CASE
                    WHEN LOWER(username) = LOWER(${rankParameter}) THEN 0
                    WHEN username ILIKE ${rankParameter} || '%' THEN 1
                    ELSE 2
                   END, username, id`;
            }
            resultValues.push(pageSize, offset);
            const result = await pool.query(
                `SELECT id, username, is_online
                 FROM users_user
                 WHERE ${where}
                 ORDER BY ${orderBy}
                 LIMIT $${resultValues.length - 1} OFFSET $${resultValues.length}`,
                resultValues
            );
            usersPage = makePage(count, result.rows.map((user) => ({
                ...user,
                id: Number(user.id)
            })));
        }

        let postsPage = makePage(0, []);
        if (searchType !== "users") {
            const conditions = ["p.content ILIKE $1"];
            const values = [pattern];
            if (author) {
                values.push(author);
                conditions.push(`LOWER(u.username) = LOWER($${values.length})`);
            }
            const where = conditions.join(" AND ");
            const from = "FROM posts_post p JOIN users_user u ON u.id = p.author_id";
            const countResult = await pool.query(
                `SELECT COUNT(*) AS count ${from} WHERE ${where}`,
                values
            );
            const count = Number(countResult.rows[0].count);
            const resultValues = [...values];
            let orderBy;
            if (sort === "newest") {
                orderBy = "p.created_at DESC, p.id DESC";
            } else if (sort === "oldest") {
                orderBy = "p.created_at ASC, p.id ASC";
            } else if (sort === "username") {
                orderBy = "u.username, p.created_at DESC, p.id DESC";
            } else {
                resultValues.push(query);
                const rankParameter = `$${resultValues.length}`;
                orderBy = `CASE
                    WHEN LOWER(p.content) = LOWER(${rankParameter}) THEN 0
                    WHEN p.content ILIKE ${rankParameter} || '%' THEN 1
                    ELSE 2
                   END, p.created_at DESC, p.id DESC`;
            }
            resultValues.push(pageSize, offset);
            const result = await pool.query(
                `SELECT p.id, p.content, p.created_at,
                        u.id AS author_id, u.username AS author_username
                 ${from}
                 WHERE ${where}
                 ORDER BY ${orderBy}
                 LIMIT $${resultValues.length - 1} OFFSET $${resultValues.length}`,
                resultValues
            );
            postsPage = makePage(count, result.rows.map((post) => ({
                id: Number(post.id),
                content: post.content,
                created_at: post.created_at,
                author: {
                    id: Number(post.author_id),
                    username: post.author_username
                }
            })));
        }

        return reply.code(200).send({
            query,
            users: usersPage,
            posts: postsPage
        });
}
