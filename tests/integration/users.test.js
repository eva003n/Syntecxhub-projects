import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AuditLog } from "../../src/models/auditLog.model.js";
import { Note } from "../../src/models/note.model.js";
import { User } from "../../src/models/user.model.js";
import { api, bearer, createAdmin, createUser, missingId, useTestDb } from "../helpers.js";

useTestDb();

describe("self-service /api/v1/users/me", () => {
  it("GET returns the signed-in user", async () => {
    const { user, token } = await createUser();
    const res = await api().get("/api/v1/users/me").set(bearer(token)).expect(200);
    assert.equal(res.body.data.id, user.id);
    assert.equal(res.body.data.password, undefined);
  });

  it("GET needs a token", async () => {
    await api().get("/api/v1/users/me").expect(401);
  });

  it("GET /me/notes includes live notes only", async () => {
    const { user, token } = await createUser();
    await Note.create([
      { title: "live", owner: user._id },
      { title: "archived", owner: user._id, isArchived: true },
      { title: "trashed", owner: user._id, deletedAt: new Date() },
    ]);
    const { user: other } = await createUser();
    await Note.create({ title: "someone else's", owner: other._id });

    const res = await api().get("/api/v1/users/me/notes").set(bearer(token)).expect(200);
    assert.deepEqual(res.body.data.notes.map((n) => n.title).sort(), ["archived", "live"]);
  });

  it("PATCH updates the profile and records the change", async () => {
    const { user, token } = await createUser({ phoneNumber: "111" });
    const res = await api()
      .patch("/api/v1/users/me")
      .set(bearer(token))
      .send({ phoneNumber: "222", username: user.username })
      .expect(200);
    assert.equal(res.body.data.phoneNumber, "222");

    const logs = await AuditLog.find({ action: "user.profile_update" });
    assert.equal(logs.length, 1);
    assert.equal(String(logs[0].actor), user.id);
    assert.deepEqual(
      logs[0].changes.map((c) => c.toObject()),
      [{ field: "phoneNumber", from: "111", to: "222" }],
    );
  });

  it("PATCH with no real change writes no audit entry", async () => {
    const { user, token } = await createUser();
    await api().patch("/api/v1/users/me").set(bearer(token)).send({ username: user.username }).expect(200);
    assert.equal(await AuditLog.countDocuments(), 0);
  });

  it("PATCH cannot change role, isActive or password", async () => {
    const { token } = await createUser();
    for (const body of [{ role: "admin" }, { isActive: false }, { password: "password999" }]) {
      await api().patch("/api/v1/users/me").set(bearer(token)).send(body).expect(400);
    }
  });

  it("PATCH to an email that is taken returns 409", async () => {
    await createUser({ email: "taken@example.com" });
    const { token } = await createUser();
    const res = await api()
      .patch("/api/v1/users/me")
      .set(bearer(token))
      .send({ email: "taken@example.com" })
      .expect(409);
    assert.match(res.body.error, /email/);
  });
});

describe("admin routes are admin-only", () => {
  it("returns 403 for a normal user", async () => {
    const { token } = await createUser();
    await api().get("/api/v1/users").set(bearer(token)).expect(403);
    await api().get(`/api/v1/users/${missingId()}`).set(bearer(token)).expect(403);
    await api().delete(`/api/v1/users/${missingId()}`).set(bearer(token)).expect(403);
  });

  it("returns 401 without a token", async () => {
    await api().get("/api/v1/users").expect(401);
  });
});

describe("POST /api/v1/users", () => {
  it("creates a user with defaults and logs it without the password", async () => {
    const { token } = await createAdmin();
    const res = await api()
      .post("/api/v1/users")
      .set(bearer(token))
      .send({ username: "newbie", email: "newbie@example.com", password: "password123" })
      .expect(201);

    assert.equal(res.body.data.role, "user");
    assert.equal(res.body.data.isActive, true);
    assert.equal(res.body.data.password, undefined);

    const stored = await User.findById(res.body.data.id).select("+password");
    assert.ok(await stored.comparePassword("password123"));

    const log = await AuditLog.findOne({ action: "user.create" });
    assert.equal(log.metadata.user.username, "newbie");
    assert.equal(log.metadata.user.password, undefined);
  });

  it("rejects a duplicate with 409", async () => {
    const { token } = await createAdmin();
    await createUser({ username: "newbie" });
    await api()
      .post("/api/v1/users")
      .set(bearer(token))
      .send({ username: "newbie", email: "other@example.com", password: "password123" })
      .expect(409);
  });

  it("validates the body", async () => {
    const { token } = await createAdmin();
    await api().post("/api/v1/users").set(bearer(token)).send({ username: "x" }).expect(400);
  });
});

describe("GET /api/v1/users", () => {
  it("filters by role, isActive and search, and paginates", async () => {
    const { token } = await createAdmin({ username: "boss" });
    await createUser({ username: "alice", email: "alice@example.com" });
    await createUser({ username: "alfred", email: "alfred@example.com", isActive: false });
    await createUser({ username: "bob", email: "bob@example.com" });

    const admins = await api().get("/api/v1/users?role=admin").set(bearer(token)).expect(200);
    assert.deepEqual(admins.body.data.map((u) => u.username), ["boss"]);

    const blocked = await api().get("/api/v1/users?isActive=false").set(bearer(token)).expect(200);
    assert.deepEqual(blocked.body.data.map((u) => u.username), ["alfred"]);

    const search = await api().get("/api/v1/users?q=AL").set(bearer(token)).expect(200);
    assert.deepEqual(search.body.data.map((u) => u.username).sort(), ["alfred", "alice"]);

    const page = await api().get("/api/v1/users?limit=3&page=2").set(bearer(token)).expect(200);
    assert.equal(page.body.data.length, 1);
    assert.deepEqual(page.body.pagination, {
      page: 2,
      limit: 3,
      total: 4,
      totalPages: 2,
      hasNextPage: false,
      hasPrevPage: true,
    });
  });

  it("treats regex characters in the search literally", async () => {
    const { token } = await createAdmin();
    await createUser({ username: "plain" });
    const res = await api().get("/api/v1/users?q=.*").set(bearer(token)).expect(200);
    assert.equal(res.body.data.length, 0);
  });

  it("validates the query", async () => {
    const { token } = await createAdmin();
    await api().get("/api/v1/users?role=root").set(bearer(token)).expect(400);
    await api().get("/api/v1/users?page=0").set(bearer(token)).expect(400);
  });
});

describe("GET /api/v1/users/:id", () => {
  it("returns the user, with notes when asked", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser();
    await Note.create({ title: "n1", owner: user._id });

    const plain = await api().get(`/api/v1/users/${user.id}`).set(bearer(token)).expect(200);
    assert.equal(plain.body.data.id, user.id);
    assert.equal(plain.body.data.notes, undefined);

    const withNotes = await api().get(`/api/v1/users/${user.id}?include=notes`).set(bearer(token)).expect(200);
    assert.deepEqual(withNotes.body.data.notes.map((n) => n.title), ["n1"]);
  });

  it("returns 404 for an unknown id and 400 for a malformed one", async () => {
    const { token } = await createAdmin();
    await api().get(`/api/v1/users/${missingId()}`).set(bearer(token)).expect(404);
    await api().get("/api/v1/users/not-an-id").set(bearer(token)).expect(400);
  });
});

describe("PUT/PATCH /api/v1/users/:id", () => {
  it("PATCH updates fields and logs the changes", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser({ phoneNumber: "1" });

    const res = await api()
      .patch(`/api/v1/users/${user.id}`)
      .set(bearer(token))
      .send({ phoneNumber: "2" })
      .expect(200);
    assert.equal(res.body.data.phoneNumber, "2");

    const log = await AuditLog.findOne({ action: "user.update" });
    assert.equal(log.metadata.method, "PATCH");
    assert.equal(log.changes[0].field, "phoneNumber");
  });

  it("PUT needs the full user", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser();
    await api().put(`/api/v1/users/${user.id}`).set(bearer(token)).send({ phoneNumber: "2" }).expect(400);
    await api()
      .put(`/api/v1/users/${user.id}`)
      .set(bearer(token))
      .send({ username: "renamed", email: "renamed@example.com" })
      .expect(200);
  });

  it("setting isActive keeps the block details in step", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser();

    const blocked = await api()
      .patch(`/api/v1/users/${user.id}`)
      .set(bearer(token))
      .send({ isActive: false })
      .expect(200);
    assert.ok(blocked.body.data.blockedAt);

    await User.findByIdAndUpdate(user._id, { blockedReason: "spam" });
    const unblocked = await api()
      .patch(`/api/v1/users/${user.id}`)
      .set(bearer(token))
      .send({ isActive: true })
      .expect(200);
    assert.equal(unblocked.body.data.blockedAt, null);
    assert.equal(unblocked.body.data.blockedReason, null);
  });

  it("an admin cannot change their own role or block themselves", async () => {
    const { user, token } = await createAdmin();
    await api().patch(`/api/v1/users/${user.id}`).set(bearer(token)).send({ role: "user" }).expect(403);
    await api().patch(`/api/v1/users/${user.id}`).set(bearer(token)).send({ isActive: false }).expect(403);
    // Sending their current role is not a change
    await api().patch(`/api/v1/users/${user.id}`).set(bearer(token)).send({ role: "admin" }).expect(200);
  });

  it("returns 404 for an unknown user", async () => {
    const { token } = await createAdmin();
    await api().patch(`/api/v1/users/${missingId()}`).set(bearer(token)).send({ phoneNumber: "1" }).expect(404);
  });
});

describe("DELETE /api/v1/users/:id", () => {
  it("deletes the user and all their notes, and logs it", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser();
    await Note.create([
      { title: "a", owner: user._id },
      { title: "b", owner: user._id, deletedAt: new Date() },
    ]);
    const { user: other } = await createUser();
    await Note.create({ title: "kept", owner: other._id });

    await api().delete(`/api/v1/users/${user.id}`).set(bearer(token)).expect(204);

    assert.equal(await User.findById(user._id), null);
    assert.equal(await Note.countDocuments({ owner: user._id }), 0);
    assert.equal(await Note.countDocuments({ owner: other._id }), 1);

    const log = await AuditLog.findOne({ action: "user.delete" });
    assert.equal(log.metadata.notesDeleted, 2);
    assert.equal(log.metadata.user.username, user.username);
  });

  it("an admin cannot delete themselves", async () => {
    const { user, token } = await createAdmin();
    await api().delete(`/api/v1/users/${user.id}`).set(bearer(token)).expect(403);
    assert.ok(await User.findById(user._id));
  });

  it("returns 404 for an unknown user", async () => {
    const { token } = await createAdmin();
    await api().delete(`/api/v1/users/${missingId()}`).set(bearer(token)).expect(404);
  });
});

describe("block / unblock / promote / demote", () => {
  it("block disables the account, stores the reason and kills existing tokens", async () => {
    const { token } = await createAdmin();
    const { user, token: userToken } = await createUser();

    const res = await api()
      .patch(`/api/v1/users/${user.id}/block`)
      .set(bearer(token))
      .send({ reason: "spam" })
      .expect(200);
    assert.equal(res.body.data.isActive, false);
    assert.equal(res.body.data.blockedReason, "spam");
    assert.ok(res.body.data.blockedAt);

    await api().get("/api/v1/users/me").set(bearer(userToken)).expect(403);

    const log = await AuditLog.findOne({ action: "user.block" });
    assert.equal(log.metadata.reason, "spam");
  });

  it("block twice returns 409", async () => {
    const { token } = await createAdmin();
    const { user } = await createUser({ isActive: false });
    await api().patch(`/api/v1/users/${user.id}/block`).set(bearer(token)).expect(409);
  });

  it("unblock restores the account", async () => {
    const { token } = await createAdmin();
    const { user, token: userToken } = await createUser({
      isActive: false,
      blockedAt: new Date(),
      blockedReason: "spam",
    });

    const res = await api().patch(`/api/v1/users/${user.id}/unblock`).set(bearer(token)).expect(200);
    assert.equal(res.body.data.isActive, true);
    assert.equal(res.body.data.blockedReason, null);
    await api().get("/api/v1/users/me").set(bearer(userToken)).expect(200);

    await api().patch(`/api/v1/users/${user.id}/unblock`).set(bearer(token)).expect(409);
  });

  it("promote and demote change the role and invalidate old tokens", async () => {
    const { token } = await createAdmin();
    const { user, token: userToken } = await createUser();

    const promoted = await api().patch(`/api/v1/users/${user.id}/promote`).set(bearer(token)).expect(200);
    assert.equal(promoted.body.data.role, "admin");
    await api().get("/api/v1/users/me").set(bearer(userToken)).expect(401);
    await api().patch(`/api/v1/users/${user.id}/promote`).set(bearer(token)).expect(409);

    const demoted = await api().patch(`/api/v1/users/${user.id}/demote`).set(bearer(token)).expect(200);
    assert.equal(demoted.body.data.role, "user");
    await api().patch(`/api/v1/users/${user.id}/demote`).set(bearer(token)).expect(409);

    const actions = (await AuditLog.find().sort({ _id: 1 })).map((l) => l.action);
    assert.deepEqual(actions, ["user.promote", "user.demote"]);
  });

  it("an admin cannot act on their own account", async () => {
    const { user, token } = await createAdmin();
    for (const action of ["block", "unblock", "promote", "demote"]) {
      await api().patch(`/api/v1/users/${user.id}/${action}`).set(bearer(token)).expect(403);
    }
  });

  it("returns 404 for an unknown user", async () => {
    const { token } = await createAdmin();
    await api().patch(`/api/v1/users/${missingId()}/block`).set(bearer(token)).expect(404);
  });
});
