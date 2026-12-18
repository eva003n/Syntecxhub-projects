import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import z from "zod";
import { validate } from "../../src/middleware/validate.middleware.js";
import { errorHandler, log } from "../../src/middleware/error.middleware.js";
import { requireRole } from "../../src/middleware/auth.middleware.js";
import { notFound } from "../../src/middleware/404.middleware.js";
import { asyncHandler } from "../../src/utils/asynchandler.js";
import { ApiError } from "../../src/utils/error.js";

// A minimal stand-in for Express's res
const fakeRes = () => {
  const res = {
    statusCode: undefined,
    body: undefined,
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(body) {
      res.body = body;
      return res;
    },
  };
  return res;
};

describe("validate", () => {
  const schema = z.object({ id: z.string(), page: z.coerce.number(), name: z.string() });

  it("merges body, params and query into req.validated", () => {
    const req = { body: { name: "Pen" }, params: { id: "1" }, query: { page: "2" } };
    let called = false;
    validate(schema)(req, fakeRes(), () => (called = true));

    assert.ok(called);
    assert.deepEqual(req.validated, { name: "Pen", id: "1", page: 2 });
  });

  it("responds 400 with per-field details on failure", () => {
    const res = fakeRes();
    let called = false;
    validate(schema)({ body: {}, params: {}, query: {} }, res, () => (called = true));

    assert.equal(called, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, "Validation failed");
    assert.deepEqual(res.body.details.map((d) => d.field).sort(), ["id", "name", "page"]);
  });

  it("copes with a request that has no body", () => {
    const req = { params: { id: "1" }, query: { page: "1", name: "x" } };
    validate(schema)(req, fakeRes(), () => {});
    assert.equal(req.validated.id, "1");
  });
});

describe("errorHandler", () => {
  const handle = (err) => {
    const res = fakeRes();
    errorHandler(err, {}, res, () => {});
    return res;
  };

  it("turns malformed JSON into 400", () => {
    const res = handle({ type: "entity.parse.failed" });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, "Invalid JSON body");
  });

  it("turns a duplicate key into 409 naming the field", () => {
    const res = handle({ code: 11000, keyValue: { email: "a@b.c" } });
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.error, "A record with that email already exists");
  });

  it("turns Mongoose validation and cast errors into 400", () => {
    assert.equal(handle({ name: "ValidationError", message: "bad" }).statusCode, 400);
    assert.equal(handle({ name: "CastError", message: "bad" }).statusCode, 400);
  });

  it("uses the status of an ApiError", () => {
    const res = handle(new ApiError(418, "teapot"));
    assert.equal(res.statusCode, 418);
    assert.equal(res.body.error, "teapot");
  });

  it("defaults to 500", () => {
    const spy = mock.method(log, "error", () => {});
    try {
      assert.equal(handle(new Error("boom")).statusCode, 500);
    } finally {
      spy.mock.restore();
    }
  });

  // Number of times errorHandler logged while handling `err`
  const logCalls = (err) => {
    const spy = mock.method(log, "error", () => {});
    try {
      handle(err);
      return spy.mock.callCount();
    } finally {
      spy.mock.restore();
    }
  };

  it("logs server errors", () => {
    assert.equal(logCalls(new Error("database down")), 1);
    assert.equal(logCalls(new ApiError(503, "unavailable")), 1);
  });

  it("does not log client errors", () => {
    assert.equal(logCalls(new ApiError(401, "Authentication required")), 0);
    assert.equal(logCalls(new ApiError(404, "Not found")), 0);
    assert.equal(logCalls({ type: "entity.parse.failed" }), 0);
  });
});

describe("requireRole", () => {
  const run = (auth, ...roles) => {
    let error = "not called";
    requireRole(...roles)({ auth }, {}, (err) => (error = err));
    return error;
  };

  it("lets an allowed role through", () => {
    assert.equal(run({ role: "admin" }, "admin"), undefined);
  });

  it("rejects other roles with 403", () => {
    const err = run({ role: "user" }, "admin");
    assert.ok(err instanceof ApiError);
    assert.equal(err.status, 403);
  });

  it("rejects a request that was not authenticated", () => {
    assert.equal(run(undefined, "admin").status, 403);
  });
});

describe("notFound", () => {
  it("responds 404", () => {
    const res = fakeRes();
    notFound({}, res, () => {});
    assert.equal(res.statusCode, 404);
  });
});

describe("asyncHandler", () => {
  it("passes a rejected promise to next", async () => {
    const boom = new Error("boom");
    const received = await new Promise((resolve) =>
      asyncHandler(async () => {
        throw boom;
      })({}, {}, resolve),
    );
    assert.equal(received, boom);
  });

  it("passes a synchronous throw to next", async () => {
    const boom = new Error("boom");
    const received = await new Promise((resolve) =>
      asyncHandler(() => {
        throw boom;
      })({}, {}, resolve),
    );
    assert.equal(received, boom);
  });

  it("does not call next when the handler succeeds", async () => {
    let nextCalled = false;
    await asyncHandler(async () => {})({}, {}, () => (nextCalled = true));
    assert.equal(nextCalled, false);
  });
});
