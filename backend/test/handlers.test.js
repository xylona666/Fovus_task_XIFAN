import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler as makePresign } from "../src/presign.js";
import { makeHandler as makeSubmit } from "../src/submitJob.js";

const post = (body) => ({ httpMethod: "POST", body: JSON.stringify(body) });

test("presign returns a URL and a key under uploads/", async () => {
  const handler = makePresign({ s3: {}, bucket: "b", uuid: () => "u1", sign: async (_s3, cmd) => `https://signed/${cmd.input.Key}` });
  const res = await handler(post({ fileName: "data.input", contentType: "text/plain" }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { uploadUrl: "https://signed/uploads/u1/data.input", key: "uploads/u1/data.input" });
});

test("presign rejects other extensions and path tricks", async () => {
  const handler = makePresign({ s3: {}, bucket: "b", sign: async () => "x" });
  for (const fileName of ["a.txt", "../a.input", "dir\\a.input", ".input", "", 42]) {
    assert.equal((await handler(post({ fileName }))).statusCode, 400, String(fileName));
  }
});

test("presign rejects a body that is not JSON", async () => {
  const handler = makePresign({ s3: {}, bucket: "b", sign: async () => "x" });
  assert.equal((await handler({ httpMethod: "POST", body: "{oops" })).statusCode, 400);
});

test("submitJob stores the job and returns it", async () => {
  const sent = [];
  const t = new Date("2026-01-01T00:00:00Z");
  const handler = makeSubmit({ db: { send: async (c) => sent.push(c) }, table: "jobs", uuid: () => "j1", now: () => t });
  const res = await handler(post({ fullName: "  Fiona Li ", inputFilePath: "uploads/u1/data.input" }));
  assert.equal(res.statusCode, 201);
  const expected = {
    id: "j1", fullName: "Fiona Li", inputFilePath: "uploads/u1/data.input", status: "SUBMITTED",
    createdAt: "2026-01-01T00:00:00.000Z", expiresAt: t.getTime() / 1000 + 30 * 24 * 3600,
  };
  assert.deepEqual(JSON.parse(res.body).job, expected);
  assert.deepEqual(sent[0].input.Item, expected);
  assert.equal(sent[0].input.TableName, "jobs");
});

test("submitJob validates input", async () => {
  const handler = makeSubmit({ db: { send: async () => assert.fail("should not write") }, table: "jobs" });
  assert.equal((await handler(post({ fullName: "", inputFilePath: "uploads/x" }))).statusCode, 400);
  assert.equal((await handler(post({ fullName: "A", inputFilePath: "secrets/x" }))).statusCode, 400);
});

test("OPTIONS preflight gets CORS headers", async () => {
  const res = await makePresign({ s3: {}, bucket: "b", sign: async () => "x" })({ httpMethod: "OPTIONS" });
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers["Access-Control-Allow-Origin"], process.env.ALLOWED_ORIGIN || "*");
});

test("presign accepts names with spaces, parentheses and non-ASCII letters", async () => {
  const handler = makePresign({ s3: {}, bucket: "b", uuid: () => "u", sign: async () => "x" });
  for (const fileName of ["my data (1).input", "données.input", "数据.input"]) {
    assert.equal((await handler(post({ fileName }))).statusCode, 200, fileName);
  }
});
