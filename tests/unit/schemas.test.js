import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  idSchema,
  listUsersSchema,
  patchUserSchema,
  signInSchema,
  signUpSchema,
  updateProfileSchema,
  userSchema,
} from "../../src/lib/schema.js";
import { listProductsSchema, patchProductSchema, productSchema } from "../../src/lib/product.schema.js";
import { listNotesSchema, noteSchema } from "../../src/lib/note.schema.js";
import { listAuditLogsSchema } from "../../src/lib/auditLog.schema.js";

const ok = (schema, input) => {
  const result = schema.safeParse(input);
  assert.ok(result.success, JSON.stringify(result.error?.issues));
  return result.data;
};
const fails = (schema, input) => assert.equal(schema.safeParse(input).success, false);

const ID = "0123456789abcdef01234567";

describe("idSchema", () => {
  it("accepts a 24-character hex id", () => ok(idSchema, { id: ID }));
  it("rejects anything else", () => {
    fails(idSchema, { id: "123" });
    fails(idSchema, { id: "zzzzzzzzzzzzzzzzzzzzzzzz" });
    fails(idSchema, {});
  });
});

describe("signUpSchema", () => {
  const valid = { username: "ann_1", email: " Ann@Example.COM ", password: "password123" };

  it("normalises the email", () => {
    assert.equal(ok(signUpSchema, valid).email, "ann@example.com");
  });

  it("strips role so users cannot pick their own", () => {
    assert.equal(ok(signUpSchema, { ...valid, role: "admin" }).role, undefined);
  });

  it("rejects bad usernames, emails and passwords", () => {
    fails(signUpSchema, { ...valid, username: "ab" });
    fails(signUpSchema, { ...valid, username: "has space" });
    fails(signUpSchema, { ...valid, email: "not-an-email" });
    fails(signUpSchema, { ...valid, password: "short" });
    fails(signUpSchema, { ...valid, password: "x".repeat(73) });
  });
});

describe("signInSchema", () => {
  it("needs an identifier and a password", () => {
    ok(signInSchema, { identifier: "ann", password: "x" });
    fails(signInSchema, { identifier: "  ", password: "x" });
    fails(signInSchema, { identifier: "ann", password: "" });
  });
});

describe("userSchema (admin create)", () => {
  it("applies role and isActive defaults", () => {
    const data = ok(userSchema, { username: "bob", email: "bob@example.com", password: "password123" });
    assert.equal(data.role, "user");
    assert.equal(data.isActive, true);
  });

  it("rejects an unknown role", () => {
    fails(userSchema, { username: "bob", email: "bob@example.com", password: "password123", role: "root" });
  });
});

describe("patchUserSchema", () => {
  it("does not add defaults for fields that were not sent", () => {
    const data = ok(patchUserSchema, { id: ID, username: "bob" });
    assert.equal(data.role, undefined);
    assert.equal(data.isActive, undefined);
  });
});

describe("updateProfileSchema", () => {
  it("rejects role, isActive and password", () => {
    fails(updateProfileSchema, { role: "admin" });
    fails(updateProfileSchema, { isActive: false });
    fails(updateProfileSchema, { password: "password123" });
  });

  it("accepts an empty object", () => ok(updateProfileSchema, {}));
});

describe("listUsersSchema", () => {
  it("coerces paging and parses isActive", () => {
    const data = ok(listUsersSchema, { page: "2", limit: "5", isActive: "false" });
    assert.deepEqual(data, { page: 2, limit: 5, isActive: false });
  });

  it("limits page size to 100", () => fails(listUsersSchema, { limit: "101" }));
});

describe("product schemas", () => {
  it("lowercases the category", () => {
    assert.equal(ok(productSchema, { name: "Pen", price: 1, category: " Office " }).category, "office");
  });

  it("rejects a negative price", () => fails(productSchema, { name: "Pen", price: -1, category: "x" }));

  it("allows a partial patch", () => ok(patchProductSchema, { id: ID, price: 3 }));

  it("rejects minPrice above maxPrice", () => {
    fails(listProductsSchema, { minPrice: "10", maxPrice: "5" });
    ok(listProductsSchema, { minPrice: "5", maxPrice: "5" });
  });
});

describe("note schemas", () => {
  it("normalises tags", () => {
    assert.deepEqual(ok(noteSchema, { title: "T", tags: [" Work ", "HOME"] }).tags, ["work", "home"]);
  });

  it("requires a title of at most 200 characters", () => {
    fails(noteSchema, { title: "  " });
    fails(noteSchema, { title: "x".repeat(201) });
  });

  it("defaults to active notes, page 1, limit 10", () => {
    assert.deepEqual(ok(listNotesSchema, {}), { archived: "false", page: 1, limit: 10 });
  });
});

describe("listAuditLogsSchema", () => {
  it("splits a comma-separated action list", () => {
    assert.deepEqual(ok(listAuditLogsSchema, { action: "user.block, user.unblock" }).action, [
      "user.block",
      "user.unblock",
    ]);
  });

  it("rejects an unknown action", () => fails(listAuditLogsSchema, { action: "user.block,nope" }));

  it("makes a bare `to` date include the whole day", () => {
    const { from, to } = ok(listAuditLogsSchema, { from: "2026-01-31", to: "2026-01-31" });
    assert.equal(from.toISOString(), "2026-01-31T00:00:00.000Z");
    assert.equal(to.toISOString(), "2026-01-31T23:59:59.999Z");
  });

  it("keeps a full `to` date-time as given", () => {
    const { to } = ok(listAuditLogsSchema, { to: "2026-01-31T10:00:00Z" });
    assert.equal(to.toISOString(), "2026-01-31T10:00:00.000Z");
  });

  it("rejects invalid dates and from later than to", () => {
    fails(listAuditLogsSchema, { from: "yesterday-ish" });
    fails(listAuditLogsSchema, { from: "2026-02-01", to: "2026-01-01" });
  });

  it("rejects an unknown resourceType", () => fails(listAuditLogsSchema, { resourceType: "note" }));
});
