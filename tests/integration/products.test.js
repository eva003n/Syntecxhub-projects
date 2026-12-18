import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AuditLog } from "../../src/models/auditLog.model.js";
import { Product } from "../../src/models/product.model.js";
import { api, bearer, createAdmin, createUser, missingId, useTestDb } from "../helpers.js";

useTestDb();

const pen = { name: "Pen", price: 2.5, description: "Blue ink", category: "Office" };

describe("public reads", () => {
  it("GET /products lists products without a token", async () => {
    await Product.create([pen, { name: "Desk", price: 120, category: "furniture" }]);
    const res = await api().get("/api/v1/products").expect(200);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.pagination.total, 2);
  });

  it("filters by category and price range", async () => {
    await Product.create([
      { name: "Pen", price: 2, category: "office" },
      { name: "Stapler", price: 15, category: "office" },
      { name: "Desk", price: 120, category: "furniture" },
    ]);

    const office = await api().get("/api/v1/products?category=OFFICE").expect(200);
    assert.deepEqual(office.body.data.map((p) => p.name).sort(), ["Pen", "Stapler"]);

    const mid = await api().get("/api/v1/products?minPrice=10&maxPrice=120").expect(200);
    assert.deepEqual(mid.body.data.map((p) => p.name).sort(), ["Desk", "Stapler"]);

    const cheap = await api().get("/api/v1/products?maxPrice=2").expect(200);
    assert.deepEqual(cheap.body.data.map((p) => p.name), ["Pen"]);
  });

  it("paginates", async () => {
    await Product.create(Array.from({ length: 5 }, (_, i) => ({ name: `P${i}`, price: i, category: "x" })));
    const res = await api().get("/api/v1/products?limit=2&page=3").expect(200);
    assert.equal(res.body.data.length, 1);
    assert.deepEqual(res.body.pagination, {
      page: 3,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: false,
      hasPrevPage: true,
    });
  });

  it("rejects minPrice above maxPrice", async () => {
    await api().get("/api/v1/products?minPrice=10&maxPrice=1").expect(400);
  });

  it("GET /products/:id returns one product", async () => {
    const product = await Product.create(pen);
    const res = await api().get(`/api/v1/products/${product.id}`).expect(200);
    assert.equal(res.body.data.name, "Pen");
    assert.equal(res.body.data.id, product.id);
    assert.equal(res.body.data._id, undefined);
  });

  it("GET /products/:id returns 404 / 400", async () => {
    await api().get(`/api/v1/products/${missingId()}`).expect(404);
    await api().get("/api/v1/products/abc").expect(400);
  });
});

describe("writes are admin-only", () => {
  it("returns 401 without a token and 403 for a normal user", async () => {
    const { token } = await createUser();
    const product = await Product.create(pen);

    await api().post("/api/v1/products").send(pen).expect(401);
    await api().post("/api/v1/products").set(bearer(token)).send(pen).expect(403);
    await api().patch(`/api/v1/products/${product.id}`).set(bearer(token)).send({ price: 1 }).expect(403);
    await api().put(`/api/v1/products/${product.id}`).set(bearer(token)).send(pen).expect(403);
    await api().delete(`/api/v1/products/${product.id}`).set(bearer(token)).expect(403);
    assert.equal(await AuditLog.countDocuments(), 0);
  });
});

describe("POST /api/v1/products", () => {
  it("creates a product and logs it", async () => {
    const { user, token } = await createAdmin();
    const res = await api().post("/api/v1/products").set(bearer(token)).send(pen).expect(201);

    assert.equal(res.body.data.category, "office");

    const log = await AuditLog.findOne({ action: "product.create" });
    assert.equal(String(log.resourceId), res.body.data.id);
    assert.equal(String(log.actor), user.id);
    assert.equal(log.actorUsername, user.username);
    assert.equal(log.actorRole, "admin");
    assert.equal(log.metadata.product.name, "Pen");
  });

  it("validates the body", async () => {
    const { token } = await createAdmin();
    const res = await api()
      .post("/api/v1/products")
      .set(bearer(token))
      .send({ name: "", price: -1 })
      .expect(400);
    assert.deepEqual(res.body.details.map((d) => d.field).sort(), ["category", "name", "price"]);
  });
});

describe("PUT/PATCH /api/v1/products/:id", () => {
  it("PATCH changes fields and logs only what changed", async () => {
    const { token } = await createAdmin();
    const product = await Product.create(pen);

    const res = await api()
      .patch(`/api/v1/products/${product.id}`)
      .set(bearer(token))
      .send({ price: 3, name: "Pen" })
      .expect(200);
    assert.equal(res.body.data.price, 3);

    const log = await AuditLog.findOne({ action: "product.update" });
    assert.deepEqual(log.changes.map((c) => c.toObject()), [{ field: "price", from: 2.5, to: 3 }]);
    assert.equal(log.metadata.method, "PATCH");
  });

  it("PATCH with no real change writes no audit entry", async () => {
    const { token } = await createAdmin();
    const product = await Product.create(pen);
    await api().patch(`/api/v1/products/${product.id}`).set(bearer(token)).send({ name: "Pen" }).expect(200);
    assert.equal(await AuditLog.countDocuments(), 0);
  });

  it("PUT needs the full product", async () => {
    const { token } = await createAdmin();
    const product = await Product.create(pen);
    await api().put(`/api/v1/products/${product.id}`).set(bearer(token)).send({ price: 1 }).expect(400);

    const res = await api()
      .put(`/api/v1/products/${product.id}`)
      .set(bearer(token))
      .send({ name: "Pencil", price: 1, category: "office" })
      .expect(200);
    assert.equal(res.body.data.name, "Pencil");
  });

  it("returns 404 for an unknown product", async () => {
    const { token } = await createAdmin();
    await api().patch(`/api/v1/products/${missingId()}`).set(bearer(token)).send({ price: 1 }).expect(404);
  });
});

describe("DELETE /api/v1/products/:id", () => {
  it("deletes the product and keeps its last state in the log", async () => {
    const { token } = await createAdmin();
    const product = await Product.create(pen);

    await api().delete(`/api/v1/products/${product.id}`).set(bearer(token)).expect(204);
    assert.equal(await Product.findById(product._id), null);

    const log = await AuditLog.findOne({ action: "product.delete" });
    assert.equal(log.metadata.product.name, "Pen");
  });

  it("returns 404 for an unknown product", async () => {
    const { token } = await createAdmin();
    await api().delete(`/api/v1/products/${missingId()}`).set(bearer(token)).expect(404);
  });
});
