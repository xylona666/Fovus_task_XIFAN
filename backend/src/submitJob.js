// POST /submitJob  { fullName, inputFilePath } -> { job }
import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { json, parseBody } from "./http.js";

export function makeHandler({
  db = DynamoDBDocumentClient.from(new DynamoDBClient({})),
  table = process.env.TABLE_NAME,
  uuid = randomUUID,
  now = () => new Date(),
} = {}) {
  return async (event) => {
    if (event.requestContext?.http?.method === "OPTIONS" || event.httpMethod === "OPTIONS") return json(204, {});

    const body = parseBody(event);
    if (!body) return json(400, { error: "Body must be JSON" });

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const { inputFilePath } = body;
    if (!fullName || fullName.length > 100) return json(400, { error: "fullName is required (max 100 characters)" });
    if (typeof inputFilePath !== "string" || !inputFilePath.startsWith("uploads/")) {
      return json(400, { error: "inputFilePath must be a key returned by /generatePresignedUrl" });
    }

    const created = now();
    // Expire the job with its input file (the bucket deletes uploads after 30 days).
    const expiresAt = Math.floor(created.getTime() / 1000) + 30 * 24 * 3600;
    const job = { id: uuid(), fullName, inputFilePath, status: "SUBMITTED", createdAt: created.toISOString(), expiresAt };
    await db.send(new PutCommand({ TableName: table, Item: job, ConditionExpression: "attribute_not_exists(id)" }));
    return json(201, { job });
  };
}

export const handler = makeHandler();
