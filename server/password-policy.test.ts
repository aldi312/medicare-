import assert from "node:assert/strict";
import { createServer } from "node:http";
import express from "express";
import test from "node:test";

import { rejectInvalidNewPassword } from "./password-policy.ts";

const endpointFields = [
  ["/api/auth/register", "password"],
  ["/api/auth/staff-claim", "passcode"],
  ["/api/auth/reset-password", "newPassword"],
  ["/api/auth/change-password", "newPassword"],
] as const;

test("backend password-creation endpoints reject short values with HTTP 400", async () => {
  const app = express();
  app.use(express.json());

  for (const [path, field] of endpointFields) {
    app.post(path, (req, res) => {
      if (rejectInvalidNewPassword(req.body?.[field], res)) return;
      res.status(204).end();
    });
  }

  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    for (const [path, field] of endpointFields) {
      for (const password of ["", "1234567"]) {
        const response = await fetch(`${baseUrl}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ [field]: password }),
        });
        assert.equal(response.status, 400, `${path} should reject ${password.length} characters`);
        assert.deepEqual(await response.json(), {
          error: "Password minimal 8 karakter.",
        });
      }

      for (const password of ["12345678", "aPasswordLongerThanEightCharacters"]) {
        const response = await fetch(`${baseUrl}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ [field]: password }),
        });
        assert.equal(response.status, 204, `${path} should accept ${password.length} characters`);
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
