import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { diff, recordAudit, snapshot } from "../../src/lib/audit.js";
import { Product } from "../../src/models/product.model.js";

describe("diff", () => {
  it("lists only the fields whose value changed", () => {
    const before = { name: "Pen", price: 2, category: "office" };
    const changes = diff(before, { name: "Pen", price: 3 });
    assert.deepEqual(changes, [{ field: "price", from: 2, to: 3 }]);
  });

  it("ignores undefined values", () => {
    assert.deepEqual(diff({ name: "Pen" }, { name: undefined }), []);
  });

  it("never includes the password", () => {
    assert.deepEqual(diff({ password: "old" }, { password: "new" }), []);
  });

  it("reports a missing old value as null", () => {
    assert.deepEqual(diff({}, { phoneNumber: "123" }), [
      { field: "phoneNumber", from: null, to: "123" },
    ]);
  });

  it("compares arrays and objects by value", () => {
    assert.deepEqual(diff({ tags: ["a", "b"] }, { tags: ["a", "b"] }), []);
    assert.equal(diff({ tags: ["a"] }, { tags: ["a", "b"] }).length, 1);
  });

  it("accepts a Mongoose document", () => {
    const doc = new Product({ name: "Pen", price: 2, category: "office" });
    assert.deepEqual(diff(doc, { price: 5 }), [{ field: "price", from: 2, to: 5 }]);
  });

  it("treats a missing `before` as empty", () => {
    assert.deepEqual(diff(undefined, { a: 1 }), [{ field: "a", from: null, to: 1 }]);
  });
});

describe("snapshot", () => {
  it("removes the password and notes from a plain object", () => {
    const data = snapshot({ username: "ann", password: "secret", notes: [1] });
    assert.deepEqual(data, { username: "ann" });
  });

  it("uses toJSON on a document", () => {
    const doc = new Product({ name: "Pen", price: 2, category: "Office" });
    const data = snapshot(doc);
    assert.equal(data.name, "Pen");
    assert.equal(data.category, "office");
    assert.ok(data.id);
    assert.equal(data._id, undefined);
  });

  it("does not modify the input object", () => {
    const input = { password: "secret" };
    snapshot(input);
    assert.equal(input.password, "secret");
  });
});

describe("recordAudit", () => {
  it("never throws, even when the entry cannot be written", async () => {
    // No req.user: building the entry fails, which must only be logged
    await assert.doesNotReject(recordAudit({}, { action: "product.create" }));
  });
});
