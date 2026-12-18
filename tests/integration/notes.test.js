import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Note } from "../../src/models/note.model.js";
import { api, bearer, createUser, missingId, useTestDb } from "../helpers.js";

useTestDb();

const titles = (res) => res.body.data.map((n) => n.title).sort();

describe("notes need a token", () => {
  it("returns 401 without one", async () => {
    await api().get("/api/v1/notes").expect(401);
    await api().post("/api/v1/notes").send({ title: "x" }).expect(401);
  });
});

describe("POST /api/v1/notes", () => {
  it("creates a note owned by the signed-in user", async () => {
    const { user, token } = await createUser();
    const res = await api()
      .post("/api/v1/notes")
      .set(bearer(token))
      .send({ title: "  Groceries ", content: "milk", tags: ["Home", " todo "] })
      .expect(201);

    assert.equal(res.body.data.title, "Groceries");
    assert.deepEqual(res.body.data.tags, ["home", "todo"]);
    assert.equal(res.body.data.owner, user.id);
    assert.equal(res.body.data.isArchived, false);
    assert.equal(res.body.data.deletedAt, null);
  });

  it("ignores owner, isArchived and deletedAt sent by the client", async () => {
    const { user, token } = await createUser();
    const res = await api()
      .post("/api/v1/notes")
      .set(bearer(token))
      .send({ title: "x", owner: missingId(), isArchived: true, deletedAt: new Date() })
      .expect(201);
    assert.equal(res.body.data.owner, user.id);
    assert.equal(res.body.data.isArchived, false);
    assert.equal(res.body.data.deletedAt, null);
  });

  it("validates the body", async () => {
    const { token } = await createUser();
    await api().post("/api/v1/notes").set(bearer(token)).send({ content: "no title" }).expect(400);
  });
});

describe("GET /api/v1/notes", () => {
  const seed = async () => {
    const { user, token } = await createUser();
    await Note.create([
      { title: "Work plan", content: "q3 goals", tags: ["work"], owner: user._id },
      { title: "Recipe", content: "1+1 cups (flour)", tags: ["home"], owner: user._id },
      { title: "Old", tags: ["work"], owner: user._id, isArchived: true },
      { title: "Binned", owner: user._id, deletedAt: new Date() },
    ]);
    const { user: other } = await createUser();
    await Note.create({ title: "Not mine", tags: ["work"], owner: other._id });
    return token;
  };

  it("lists only the user's active notes by default", async () => {
    const token = await seed();
    const res = await api().get("/api/v1/notes").set(bearer(token)).expect(200);
    assert.deepEqual(titles(res), ["Recipe", "Work plan"]);
  });

  it("can list archived only, or everything not deleted", async () => {
    const token = await seed();
    const archived = await api().get("/api/v1/notes?archived=true").set(bearer(token)).expect(200);
    assert.deepEqual(titles(archived), ["Old"]);

    const all = await api().get("/api/v1/notes?archived=all").set(bearer(token)).expect(200);
    assert.deepEqual(titles(all), ["Old", "Recipe", "Work plan"]);
  });

  it("filters by tag and searches title and content", async () => {
    const token = await seed();
    const tagged = await api().get("/api/v1/notes?tag=WORK&archived=all").set(bearer(token)).expect(200);
    assert.deepEqual(titles(tagged), ["Old", "Work plan"]);

    const byContent = await api().get("/api/v1/notes?q=GOALS").set(bearer(token)).expect(200);
    assert.deepEqual(titles(byContent), ["Work plan"]);
  });

  it("treats regex characters in the search literally", async () => {
    const token = await seed();
    const res = await api()
      .get(`/api/v1/notes?q=${encodeURIComponent("1+1 cups (")}`)
      .set(bearer(token))
      .expect(200);
    assert.deepEqual(titles(res), ["Recipe"]);
  });

  it("paginates, newest update first", async () => {
    const { user, token } = await createUser();
    for (const title of ["first", "second", "third"]) {
      await Note.create({ title, owner: user._id });
      await new Promise((r) => setTimeout(r, 5));
    }
    const res = await api().get("/api/v1/notes?limit=2").set(bearer(token)).expect(200);
    assert.deepEqual(res.body.data.map((n) => n.title), ["third", "second"]);
    assert.equal(res.body.pagination.totalPages, 2);
    assert.equal(res.body.pagination.hasNextPage, true);
  });

  it("validates the query", async () => {
    const { token } = await createUser();
    await api().get("/api/v1/notes?archived=maybe").set(bearer(token)).expect(400);
  });
});

describe("a single note", () => {
  it("GET returns the note with its owner", async () => {
    const { user, token } = await createUser();
    const note = await Note.create({ title: "Mine", owner: user._id });

    const res = await api().get(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(200);
    assert.equal(res.body.data.title, "Mine");
    assert.equal(res.body.data.owner.username, user.username);
    assert.equal(res.body.data.owner.password, undefined);
  });

  it("another user's note looks exactly like a missing one", async () => {
    const { user: owner } = await createUser();
    const { token } = await createUser();
    const note = await Note.create({ title: "Secret", owner: owner._id });

    const theirs = await api().get(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(404);
    const missing = await api().get(`/api/v1/notes/${missingId()}`).set(bearer(token)).expect(404);
    assert.deepEqual(theirs.body, missing.body);

    await api().patch(`/api/v1/notes/${note.id}`).set(bearer(token)).send({ title: "hacked" }).expect(404);
    await api().delete(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(404);
    await api().patch(`/api/v1/notes/${note.id}/archive`).set(bearer(token)).expect(404);
    assert.equal((await Note.findById(note._id)).title, "Secret");
  });

  it("PATCH updates some fields, PUT needs a title", async () => {
    const { user, token } = await createUser();
    const note = await Note.create({ title: "Draft", content: "a", owner: user._id });

    const patched = await api()
      .patch(`/api/v1/notes/${note.id}`)
      .set(bearer(token))
      .send({ content: "b" })
      .expect(200);
    assert.equal(patched.body.data.title, "Draft");
    assert.equal(patched.body.data.content, "b");

    await api().put(`/api/v1/notes/${note.id}`).set(bearer(token)).send({ content: "c" }).expect(400);
    const put = await api()
      .put(`/api/v1/notes/${note.id}`)
      .set(bearer(token))
      .send({ title: "Final" })
      .expect(200);
    assert.equal(put.body.data.title, "Final");
  });

  it("archive and unarchive", async () => {
    const { user, token } = await createUser();
    const note = await Note.create({ title: "x", owner: user._id });

    const archived = await api().patch(`/api/v1/notes/${note.id}/archive`).set(bearer(token)).expect(200);
    assert.equal(archived.body.data.isArchived, true);
    assert.ok(archived.body.data.archivedAt);

    const restored = await api().patch(`/api/v1/notes/${note.id}/unarchive`).set(bearer(token)).expect(200);
    assert.equal(restored.body.data.isArchived, false);
    assert.equal(restored.body.data.archivedAt, null);
  });
});

describe("trash", () => {
  it("delete moves a note to the trash, restore brings it back", async () => {
    const { user, token } = await createUser();
    const note = await Note.create({ title: "x", owner: user._id });

    await api().delete(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(204);
    await api().get(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(404);
    const list = await api().get("/api/v1/notes?archived=all").set(bearer(token)).expect(200);
    assert.equal(list.body.data.length, 0);

    const trash = await api().get("/api/v1/notes/trash").set(bearer(token)).expect(200);
    assert.deepEqual(titles(trash), ["x"]);

    // A trashed note cannot be edited or trashed again
    await api().patch(`/api/v1/notes/${note.id}`).set(bearer(token)).send({ title: "y" }).expect(404);
    await api().delete(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(404);

    const restored = await api().post(`/api/v1/notes/${note.id}/restore`).set(bearer(token)).expect(200);
    assert.equal(restored.body.data.deletedAt, null);
    await api().get(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(200);

    // Restoring a live note is a 404
    await api().post(`/api/v1/notes/${note.id}/restore`).set(bearer(token)).expect(404);
  });

  it("permanent delete only works on trashed notes", async () => {
    const { user, token } = await createUser();
    const note = await Note.create({ title: "x", owner: user._id });

    await api().delete(`/api/v1/notes/${note.id}/permanent`).set(bearer(token)).expect(404);
    assert.ok(await Note.findById(note._id));

    await api().delete(`/api/v1/notes/${note.id}`).set(bearer(token)).expect(204);
    await api().delete(`/api/v1/notes/${note.id}/permanent`).set(bearer(token)).expect(204);
    assert.equal(await Note.findById(note._id), null);
  });

  it("the trash shows only the user's own deleted notes", async () => {
    const { user, token } = await createUser();
    const { user: other } = await createUser();
    await Note.create([
      { title: "mine", owner: user._id, deletedAt: new Date() },
      { title: "theirs", owner: other._id, deletedAt: new Date() },
      { title: "live", owner: user._id },
    ]);
    const res = await api().get("/api/v1/notes/trash").set(bearer(token)).expect(200);
    assert.deepEqual(titles(res), ["mine"]);
  });
});
