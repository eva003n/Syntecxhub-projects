import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { AUDIT_ACTIONS, AuditLog } from "../../src/models/auditLog.model.js";
import { Product } from "../../src/models/product.model.js";
import { api, bearer, createAdmin, createUser, missingId, useTestDb } from "../helpers.js";

useTestDb();

const id = () => new mongoose.Types.ObjectId();

// Inserted through the driver so createdAt can be set to any date
const insertLogs = (entries) =>
  AuditLog.collection.insertMany(
    entries.map((e) => ({ resourceType: "user", createdAt: new Date(), ...e })),
  );

describe("access", () => {
  it("is admin-only", async () => {
    const { token } = await createUser();
    await api().get("/api/v1/audit-logs").expect(401);
    await api().get("/api/v1/audit-logs").set(bearer(token)).expect(403);
    await api().get("/api/v1/audit-logs/actions").set(bearer(token)).expect(403);
  });
});

describe("GET /api/v1/audit-logs/actions", () => {
  it("lists every action", async () => {
    const { token } = await createAdmin();
    const res = await api().get("/api/v1/audit-logs/actions").set(bearer(token)).expect(200);
    assert.deepEqual(res.body.data, AUDIT_ACTIONS);
  });
});

describe("GET /api/v1/audit-logs", () => {
  it("lists entries newest first with the actor populated", async () => {
    const { user: admin, token } = await createAdmin();
    await insertLogs([
      { actor: admin._id, action: "user.create", resourceId: id(), createdAt: new Date("2026-01-01") },
      { actor: admin._id, action: "user.block", resourceId: id(), createdAt: new Date("2026-02-01") },
    ]);

    const res = await api().get("/api/v1/audit-logs").set(bearer(token)).expect(200);
    assert.deepEqual(res.body.data.map((l) => l.action), ["user.block", "user.create"]);
    assert.equal(res.body.data[0].actor.username, admin.username);
    assert.equal(res.body.data[0].actor.password, undefined);
    assert.equal(res.body.pagination.total, 2);
  });

  it("filters by actor, target and either", async () => {
    const { user: admin, token } = await createAdmin();
    const { user: other } = await createAdmin();
    const target = id();
    await insertLogs([
      { actor: admin._id, action: "user.block", resourceId: target },
      { actor: other._id, action: "user.unblock", resourceId: target },
      { actor: other._id, action: "user.promote", resourceId: admin._id },
    ]);

    const byActor = await api().get(`/api/v1/audit-logs?actor=${other.id}`).set(bearer(token)).expect(200);
    assert.deepEqual(byActor.body.data.map((l) => l.action).sort(), ["user.promote", "user.unblock"]);

    const byTarget = await api().get(`/api/v1/audit-logs?target=${target}`).set(bearer(token)).expect(200);
    assert.deepEqual(byTarget.body.data.map((l) => l.action).sort(), ["user.block", "user.unblock"]);

    const byUser = await api().get(`/api/v1/audit-logs?user=${admin.id}`).set(bearer(token)).expect(200);
    assert.deepEqual(byUser.body.data.map((l) => l.action).sort(), ["user.block", "user.promote"]);
  });

  it("filters by one or several actions and by resource type", async () => {
    const { user: admin, token } = await createAdmin();
    await insertLogs([
      { actor: admin._id, action: "user.block", resourceId: id() },
      { actor: admin._id, action: "user.unblock", resourceId: id() },
      { actor: admin._id, action: "product.create", resourceType: "product", resourceId: id() },
    ]);

    const two = await api()
      .get("/api/v1/audit-logs?action=user.block,product.create")
      .set(bearer(token))
      .expect(200);
    assert.deepEqual(two.body.data.map((l) => l.action).sort(), ["product.create", "user.block"]);

    const products = await api().get("/api/v1/audit-logs?resourceType=product").set(bearer(token)).expect(200);
    assert.deepEqual(products.body.data.map((l) => l.action), ["product.create"]);
  });

  it("filters by date, with a bare `to` covering the whole day", async () => {
    const { user: admin, token } = await createAdmin();
    await insertLogs([
      { actor: admin._id, action: "user.create", resourceId: id(), createdAt: new Date("2026-01-09T12:00:00Z") },
      { actor: admin._id, action: "user.block", resourceId: id(), createdAt: new Date("2026-01-10T23:30:00Z") },
      { actor: admin._id, action: "user.unblock", resourceId: id(), createdAt: new Date("2026-01-11T00:00:00Z") },
    ]);

    const res = await api()
      .get("/api/v1/audit-logs?from=2026-01-10&to=2026-01-10")
      .set(bearer(token))
      .expect(200);
    assert.deepEqual(res.body.data.map((l) => l.action), ["user.block"]);
  });

  it("validates the query", async () => {
    const { token } = await createAdmin();
    await api().get("/api/v1/audit-logs?action=user.explode").set(bearer(token)).expect(400);
    await api().get("/api/v1/audit-logs?actor=nope").set(bearer(token)).expect(400);
    await api().get("/api/v1/audit-logs?from=2026-02-01&to=2026-01-01").set(bearer(token)).expect(400);
    await api().get("/api/v1/audit-logs?limit=500").set(bearer(token)).expect(400);
  });
});

describe("GET /api/v1/audit-logs/:id", () => {
  it("returns the entry with the record it is about and a link to it", async () => {
    const { token } = await createAdmin();
    const created = await api()
      .post("/api/v1/products")
      .set(bearer(token))
      .send({ name: "Pen", price: 1, category: "office" })
      .expect(201);
    const log = await AuditLog.findOne({ action: "product.create" });

    const res = await api().get(`/api/v1/audit-logs/${log.id}`).set(bearer(token)).expect(200);
    assert.equal(res.body.data.id, log.id);
    assert.equal(res.body.data.resource.name, "Pen");
    assert.equal(res.body.data.resourceUrl, `/api/v1/products/${created.body.data.id}`);
    assert.equal(res.body.data.actorRole, "admin");
  });

  it("returns resource null once the record is deleted", async () => {
    const { token } = await createAdmin();
    const product = await Product.create({ name: "Pen", price: 1, category: "office" });
    await api().delete(`/api/v1/products/${product.id}`).set(bearer(token)).expect(204);
    const log = await AuditLog.findOne({ action: "product.delete" });

    const res = await api().get(`/api/v1/audit-logs/${log.id}`).set(bearer(token)).expect(200);
    assert.equal(res.body.data.resource, null);
    assert.equal(res.body.data.metadata.product.name, "Pen");
  });

  it("returns 404 / 400", async () => {
    const { token } = await createAdmin();
    await api().get(`/api/v1/audit-logs/${missingId()}`).set(bearer(token)).expect(404);
    await api().get("/api/v1/audit-logs/nope").set(bearer(token)).expect(400);
  });
});
