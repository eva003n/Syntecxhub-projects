import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { User } from "../../src/models/user.model.js";
import {
  api,
  bearer,
  createUser,
  DEFAULT_PASSWORD,
  tokenFor,
  useTestDb,
} from "../helpers.js";

useTestDb();

describe("POST /api/v1/auth/sign-up", () => {
  const body = { username: "ann", email: "Ann@Example.com", password: "password123" };

  it("creates a user with a hashed password and returns a token", async () => {
    const res = await api().post("/api/v1/auth/sign-up").send(body).expect(201);

    assert.equal(res.body.data.username, "ann");
    assert.equal(res.body.data.email, "ann@example.com");
    assert.equal(res.body.data.role, "user");
    assert.equal(res.body.data.password, undefined);
    assert.ok(res.body.data.id);
    assert.equal(typeof res.body.token, "string");

    const stored = await User.findById(res.body.data.id).select("+password");
    assert.notEqual(stored.password, body.password);
    assert.ok(await stored.comparePassword(body.password));
  });

  it("ignores a role sent by the client", async () => {
    const res = await api()
      .post("/api/v1/auth/sign-up")
      .send({ ...body, role: "admin" })
      .expect(201);
    assert.equal(res.body.data.role, "user");
  });

  it("returns a token that works on /me", async () => {
    const { body: signUp } = await api().post("/api/v1/auth/sign-up").send(body).expect(201);
    const res = await api().get("/api/v1/auth/me").set(bearer(signUp.token)).expect(200);
    assert.equal(res.body.data.username, "ann");
  });

  it("rejects a taken email with 409", async () => {
    await createUser({ email: "ann@example.com" });
    const res = await api().post("/api/v1/auth/sign-up").send(body).expect(409);
    assert.match(res.body.error, /email/);
  });

  it("rejects a taken username with 409", async () => {
    await createUser({ username: "ann" });
    const res = await api().post("/api/v1/auth/sign-up").send(body).expect(409);
    assert.match(res.body.error, /username/);
  });

  it("validates the body", async () => {
    const res = await api()
      .post("/api/v1/auth/sign-up")
      .send({ username: "a", email: "nope", password: "1" })
      .expect(400);
    assert.equal(res.body.error, "Validation failed");
    assert.deepEqual(res.body.details.map((d) => d.field).sort(), ["email", "password", "username"]);
  });
});

describe("POST /api/v1/auth/sign-in", () => {
  it("signs in with the email, case-insensitively", async () => {
    await createUser({ username: "ann", email: "ann@example.com" });
    const res = await api()
      .post("/api/v1/auth/sign-in")
      .send({ identifier: "ANN@example.com", password: DEFAULT_PASSWORD })
      .expect(200);

    assert.equal(res.body.data.username, "ann");
    assert.equal(res.body.data.password, undefined);
    assert.equal(typeof res.body.token, "string");
  });

  it("signs in with the username", async () => {
    await createUser({ username: "ann" });
    await api()
      .post("/api/v1/auth/sign-in")
      .send({ identifier: "ann", password: DEFAULT_PASSWORD })
      .expect(200);
  });

  it("gives the same 401 for a wrong password and an unknown user", async () => {
    await createUser({ username: "ann" });
    const wrong = await api()
      .post("/api/v1/auth/sign-in")
      .send({ identifier: "ann", password: "wrong-password" })
      .expect(401);
    const unknown = await api()
      .post("/api/v1/auth/sign-in")
      .send({ identifier: "nobody", password: DEFAULT_PASSWORD })
      .expect(401);
    assert.equal(wrong.body.error, "Invalid credentials");
    assert.equal(unknown.body.error, wrong.body.error);
  });

  it("refuses a blocked user with 403", async () => {
    await createUser({ username: "ann", isActive: false });
    const res = await api()
      .post("/api/v1/auth/sign-in")
      .send({ identifier: "ann", password: DEFAULT_PASSWORD })
      .expect(403);
    assert.equal(res.body.error, "Account is disabled");
  });

  it("validates the body", async () => {
    await api().post("/api/v1/auth/sign-in").send({}).expect(400);
  });
});

describe("GET /api/v1/auth/me (requireAuth)", () => {
  it("returns the signed-in user", async () => {
    const { user, token } = await createUser();
    const res = await api().get("/api/v1/auth/me").set(bearer(token)).expect(200);
    assert.equal(res.body.data.id, user.id);
  });

  it("needs a token", async () => {
    const res = await api().get("/api/v1/auth/me").expect(401);
    assert.equal(res.body.error, "Authentication required");
  });

  it("needs the Bearer scheme", async () => {
    const { token } = await createUser();
    await api().get("/api/v1/auth/me").set("Authorization", `Token ${token}`).expect(401);
  });

  it("rejects a token signed with another secret", async () => {
    const { user } = await createUser();
    const jwt = (await import("jsonwebtoken")).default;
    const forged = jwt.sign({ sub: user.id, role: "user" }, "not-the-secret");
    const res = await api().get("/api/v1/auth/me").set(bearer(forged)).expect(401);
    assert.equal(res.body.error, "Invalid token");
  });

  it("rejects an expired token", async () => {
    const { user } = await createUser();
    const expired = tokenFor(user, { exp: Math.floor(Date.now() / 1000) - 10 }, {});
    const res = await api().get("/api/v1/auth/me").set(bearer(expired)).expect(401);
    assert.equal(res.body.error, "Token expired");
  });

  it("rejects the token of a deleted user", async () => {
    const { user, token } = await createUser();
    await User.findByIdAndDelete(user._id);
    await api().get("/api/v1/auth/me").set(bearer(token)).expect(401);
  });

  it("rejects the token of a blocked user with 403", async () => {
    const { user, token } = await createUser();
    await User.findByIdAndUpdate(user._id, { isActive: false });
    const res = await api().get("/api/v1/auth/me").set(bearer(token)).expect(403);
    assert.equal(res.body.error, "Account is disabled");
  });

  it("rejects a token whose role is out of date", async () => {
    const { user, token } = await createUser({ role: "admin" });
    await User.findByIdAndUpdate(user._id, { role: "user" });
    const res = await api().get("/api/v1/auth/me").set(bearer(token)).expect(401);
    assert.match(res.body.error, /role has changed/);
  });
});

describe("app-level handling", () => {
  it("returns 404 for unknown routes", async () => {
    const res = await api().get("/api/v1/nope").expect(404);
    assert.equal(res.body.message, "Resource not found");
  });

  it("returns 400 for malformed JSON", async () => {
    const res = await api()
      .post("/api/v1/auth/sign-in")
      .set("Content-Type", "application/json")
      .send("{not json")
      .expect(400);
    assert.equal(res.body.error, "Invalid JSON body");
  });
});
