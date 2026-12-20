// POST /generatePresignedUrl  { fileName, contentType } -> { uploadUrl, key }
import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { json, parseBody } from "./http.js";

const URL_TTL_SECONDS = 300;
// Any name ending in .input, up to 200 characters, without path separators or control characters.
const SAFE_NAME = /^[^/\\\u0000-\u001f]{1,194}\.input$/iu;

export function makeHandler({ s3 = new S3Client({}), sign = getSignedUrl, bucket = process.env.BUCKET_NAME, uuid = randomUUID } = {}) {
  return async (event) => {
    if (event.requestContext?.http?.method === "OPTIONS" || event.httpMethod === "OPTIONS") return json(204, {});

    const body = parseBody(event);
    if (!body) return json(400, { error: "Body must be JSON" });

    const { fileName, contentType = "application/octet-stream" } = body;
    if (typeof fileName !== "string" || !SAFE_NAME.test(fileName) || fileName.startsWith(".")) {
      return json(400, { error: "fileName must end with .input and must not contain / or \\" });
    }

    // A random prefix keeps two uploads with the same name from overwriting each other.
    const key = `uploads/${uuid()}/${fileName}`;
    const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType });
    const uploadUrl = await sign(s3, command, { expiresIn: URL_TTL_SECONDS });
    return json(200, { uploadUrl, key });
  };
}

export const handler = makeHandler();
