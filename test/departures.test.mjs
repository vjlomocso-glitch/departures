import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkEntry, format, fromLog, kindOf, looksLikeData, parse, readFolder, readLog, readers, run, save, view } from "../departures.mjs";
import { anotherAi, makeLog, real, week1, week2 } from "./made-up-log.mjs";

const settings = {
  timeZone: "Asia/Singapore", begins: null,
  kinds: { "/my-files/claude-test/trips": "travel notes", "/my-files/claude-test/recipes": "recipes", "/my-files/Departures": "this ledger" },
};
const LINES = `Day: 2027-01-01
Kind: sending
What: this ledger
Who: Claude
CanRead: yes
SeenBy: me

Day: 2027-01-02
Kind: sending
What: photo of an ID
Who: a bank
CanRead: yes
SeenBy: me
`;
const SAID = `Day: 2027-01-09
Kind: saying
What: photo of an ID
Who: a bank
Said: deleted
SeenBy: me
`;
const folder = () => mkdtempSync(join(tmpdir(), "departures-"));
const twoWeeks = () => {
  const dir = folder();
  save(dir, { today: "2027-01-03", lines: LINES, logs: [{ assistant: "Claude", text: makeLog(week1) }], settings });
  save(dir, { today: "2027-01-10", lines: SAID, logs: [{ assistant: "Claude", text: makeLog([...week1, ...week2]) }], settings });
  return dir;
};

test("an entry reads back as it was written", () => {
  assert.equal(format(parse(LINES).entries), LINES.trim());
  assert.equal(parse(SAID).entries[0].Said, "deleted");
});

test("only the two kinds exist, and each has its own fields", () => {
  assert.throws(() => parse(LINES.replace("Kind: sending", "Kind: deletion")), /Kind must be/);
  assert.throws(() => parse(SAID.replace("Said: deleted\n", "")), /Said is missing/);
  assert.throws(() => parse(LINES.replace("CanRead: yes", "Said: deleted")), /CanRead must be/);
});

test("nothing is dropped silently", () => {
  assert.throws(() => parse("Day: 2027-01-01\nhello"), /line 2: not a field/);
  assert.throws(() => parse(LINES.replace("\n\n", "\n")), /there twice/);
});

test("data is refused, kinds of data are not", () => {
  for (const bad of ["me@example.com", "https://example.com/a", "0917 555 0100", "passport 1234567", "/my-files/a/b", "scan.pdf"]) assert.ok(looksLikeData(bad), bad);
  for (const ok of ["photo of an ID", "travel notes", "mobile number", "names of files (recipes)", "2027 tax form", "a bank"]) assert.equal(looksLikeData(ok), undefined, ok);
  assert.ok(checkEntry({ ...parse(LINES).entries[1], What: "ID 12-3456789" }).length);
});

test("the real server's own lines are read, hashes included", () => {
  assert.equal(readLog(real).length, 3);
  const kinds = { "/my-files/claude-test": "test files" };
  const { entries } = fromLog(real, { assistant: "Claude", settings: { ...settings, kinds } });
  assert.deepEqual(entries.map((e) => [e.Day, e.What, e.Count]), [
    ["2026-12-25", "names of files (test files)", undefined],
    ["2026-12-25", "test files", "2"],
  ]);
  assert.throws(() => readLog(real.replace("plain.txt", "other.txt")), /line 2 was changed/);
});

test("log lines become entries: kinds, counts, the assistant's name and the day in Singapore", () => {
  const { entries } = fromLog(makeLog([...week1, ...week2]), { assistant: "Claude", settings });
  assert.deepEqual(entries.filter((e) => e.Day < "2027-01-04").map((e) => [e.Day, e.What, e.Count, e.Who, e.CanRead, e.SeenBy]), [
    ["2027-01-02", "names of files (travel notes)", undefined, "Claude", "yes", "log"],
    ["2027-01-03", "travel notes", "2", "Claude", "yes", "log"],
    ["2027-01-03", "recipes", "1", "Claude", "yes", "log"],
    ["2027-01-03", "names of folders (this ledger)", undefined, "Proton Drive", "says-no", "log"],
    ["2027-01-03", "this ledger", undefined, "Proton Drive", "says-no", "log"],
    ["2027-01-03", "this ledger", "1", "Claude", "yes", "log"],
  ]);
});

test("no file name or path from the log reaches a saved file", () => {
  const dir = twoWeeks();
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /my-files|\.txt|soup|elsewhere|\/tmp|someone/);
});

test("refused calls, downloads and moves are counted as not entries", () => {
  const { notes } = fromLog(makeLog(week1), { assistant: "Claude", settings });
  assert.match(notes.join("\n"), /1 download to the computer/);
  assert.match(notes.join("\n"), /1 call that was refused or failed/);
  assert.match(notes.join("\n"), /1 other change, such as moving a file/);
});

test("an upload is a sending to Proton Drive, by the kind of the file or else of its folder", () => {
  const up = (localPath, remotePath, fileConflictStrategy) =>
    fromLog(makeLog([["2027-01-05T01:00:00.000Z", "drive_upload", { localPath, remotePath, ...(fileConflictStrategy ? { fileConflictStrategy } : {}) }]]),
      { assistant: "Claude", settings: { ...settings, kinds: { ...settings.kinds, "/home/someone/photos": "photos" } } });
  assert.deepEqual(up("/home/someone/photos/a.jpg", "/my-files/claude-test/trips").entries.map((e) => [e.What, e.Who, e.CanRead]), [["photos", "Proton Drive", "says-no"]]);
  assert.equal(up("/tmp/a.txt", "/my-files/claude-test/trips").entries[0].What, "travel notes");
  assert.equal(up("/tmp/a.txt", "/my-files").entries[0].What, "files of a kind not named yet");
  assert.match(up("/tmp/a.txt", "/my-files", "skip").notes.join("\n"), /Not certain: 1 upload by Claude/);
  assert.match(up("/tmp/a.txt", "/my-files").notes.join("\n"), /Not certain/);
  assert.doesNotMatch(up("/tmp/a.txt", "/my-files", "rename").notes.join("\n"), /Not certain/);
});

test("a new folder or a new name sends only a name", () => {
  const log = makeLog([
    ["2027-01-05T01:00:00.000Z", "drive_mkdir", { path: "/my-files/claude-test/recipes/sweets" }],
    ["2027-01-05T01:01:00.000Z", "drive_rename", { path: "/my-files/claude-test/recipes/soup.txt", newName: "stew.txt" }],
  ]);
  assert.deepEqual(fromLog(log, { assistant: "Claude", settings }).entries.map((e) => [e.What, e.Who]),
    [["names of folders (recipes)", "Proton Drive"], ["names of files (recipes)", "Proton Drive"]]);
});

test("a sharing call is never passed over in silence", () => {
  const log = makeLog([["2027-01-05T01:00:00.000Z", "drive_share_invite", { path: "/my-files/claude-test/recipes", email: "someone@example.com", role: "viewer" }]]);
  const { entries, notes } = fromLog(log, { assistant: "Claude", settings });
  assert.equal(entries.length, 0);
  assert.match(notes.join("\n"), /1 sharing call\. Something may have gone to a person/);
  assert.doesNotMatch(notes.join("\n"), /example/);
});

test("a path with no kind yet is said to have none", () => {
  assert.equal(kindOf("/my-files/claude-test/trips-old/a", settings.kinds), "files of a kind not named yet");
  assert.equal(kindOf("/my-files/claude-test/trips", settings.kinds), "travel notes");
});

test("a log that was edited, cut in the middle or shortened is refused", () => {
  const log = makeLog(week1), lines = log.trim().split("\n");
  assert.throws(() => readLog(log.replace("one.txt", "two.txt")), /line 3 was changed/);
  assert.throws(() => readLog([...lines.slice(0, 2), ...lines.slice(3)].join("\n")), /line 3 was changed/);
  const dir = twoWeeks();
  assert.throws(() => save(dir, { today: "2027-01-17", logs: [{ assistant: "Claude", text: makeLog(week1) }], settings }), /no longer matches/);
});

test("each save makes one new file, old files stay the same, and no log line counts twice", () => {
  const dir = folder();
  const one = [{ assistant: "Claude", text: makeLog(week1) }];
  assert.equal(save(dir, { today: "2027-01-03", lines: LINES, logs: one, settings }), "2027-01-03.txt");
  const before = readFileSync(join(dir, "2027-01-03.txt"), "utf8");
  chmodSync(join(dir, "2027-01-03.txt"), 0o444);
  assert.equal(save(dir, { today: "2027-01-03", logs: one, settings }), undefined);
  assert.equal(save(dir, { today: "2027-01-03", lines: SAID, logs: one, settings }), "2027-01-03-2.txt");
  assert.equal(save(dir, { today: "2027-01-10", logs: [{ assistant: "Claude", text: makeLog([...week1, ...week2]) }], settings }), "2027-01-10.txt");
  assert.equal(readFileSync(join(dir, "2027-01-03.txt"), "utf8"), before);
  assert.equal(readFolder(dir).entries.length, 11);
});

test("every entry is a test until the list begins", () => {
  assert.ok(readFolder(twoWeeks()).entries.every((e) => e.Test === "yes"));
  const dir = folder();
  save(dir, { today: "2027-02-01", lines: LINES, settings: { ...settings, begins: "2027-02-01" } });
  assert.ok(readFolder(dir).entries.every((e) => !e.Test));
});

test("a bad entry is refused before anything is written", () => {
  const dir = folder();
  assert.throws(() => save(dir, { today: "2027-01-03", logs: [{ assistant: "bot@example.com", text: makeLog(week1) }], settings }), /looks like an address/);
  assert.deepEqual(readdirSync(dir), []);
});

test("only a chosen and listed reader gets the view", () => {
  const all = readFolder(twoWeeks());
  assert.match(view(all, "Claude"), /- Claude, since Jan 1\n  Opened it on Jan 3, Jan 10 \[log\]\n/);
  assert.match(view(all, "me"), /DEPARTURES/);
  assert.throws(() => view(all, "Another AI"), /Another AI isn't a chosen reader/);
});

test("someone who opened the ledger without being chosen shows up, and doesn't become a reader by it", () => {
  const dir = twoWeeks();
  save(dir, { today: "2027-01-10", logs: [{ assistant: "Another AI", text: makeLog(anotherAi) }], settings });
  const all = readFolder(dir);
  assert.deepEqual(readers(all.entries).chosen.map((e) => e.Who), ["Claude"]);
  assert.match(view(all, "me"), /Another AI opened this ledger on Jan 6\. You hadn't chosen Another AI/);
  assert.throws(() => view(all, "Another AI"), /isn't a chosen reader/);
});

test("a chosen reader is shown with the days a log saw it open the ledger", () => {
  const day = (d) => ({ Day: d, Kind: "sending", What: "this ledger", Who: "Claude", CanRead: "yes" });
  const log = (d) => ({ ...day(d), SeenBy: "log" });
  const show = (...e) => view({ entries: [{ ...day("2027-01-01"), SeenBy: "me" }, ...e], notes: [], files: ["x"] }, "me");
  assert.doesNotMatch(show(), /Opened it/);
  assert.match(show(log("2027-01-03"), log("2027-01-03")), /Opened it on Jan 3 \[log\]/);
  assert.match(show(...["03", "10", "17", "24"].map((d) => log(`2027-01-${d}`))), /Opened it on 4 days, last on Jan 24 \[log\]/);
});

test("Proton Drive keeps the ledger without being called a reader, and its word stays its word", () => {
  const all = readFolder(twoWeeks());
  assert.deepEqual(readers(all.entries).notChosen, []);
  assert.match(view(all, "me"), /Proton Drive \(says it can't read it\)\n- Jan 3: names of folders \(this ledger\) \[log\]\n- Jan 3: this ledger \[log\]/);
});

test("a saved file never holds its own upload, so the ledger is always one step behind", () => {
  const dir = folder();
  const all = [...week1, ...week2];
  save(dir, { today: "2027-01-03", lines: LINES, logs: [{ assistant: "Claude", text: makeLog(week1) }], settings });
  const toProton = () => readFolder(dir).entries.filter((e) => e.Who === "Proton Drive" && e.What === "this ledger").length;
  assert.equal(toProton(), 0);
  save(dir, { today: "2027-01-10", logs: [{ assistant: "Claude", text: makeLog(all) }], settings });
  assert.equal(toProton(), 1);
});

test("files saved by version 0.1 can still be read", () => {
  const dir = folder();
  writeFileSync(join(dir, "2026-12-25.txt"), "# Departures, saved 2026-12-25. Test entries only.\n# Not entries: Claude's log also has 2 other calls, such as an upload.\n\n" + LINES);
  assert.match(view(readFolder(dir), "me"), /2 other calls, such as an upload/);
});

test("the view keeps a saying as a saying", () => {
  const v = view(readFolder(twoWeeks()), "me");
  assert.match(v, /said "deleted" about the photo of an ID/);
  assert.match(v, /has only said it/);
  assert.match(v, /Test entries only/);
});

test("the commands work from start to end", () => {
  const dir = folder(), said = [];
  writeFileSync(join(dir, "settings.json"), JSON.stringify(settings));
  writeFileSync(join(dir, "mine.lines"), LINES);
  writeFileSync(join(dir, "claude.jsonl"), makeLog(week1));
  const print = (x) => said.push(x);
  run(["save", "--dir", dir, "--today", "2027-01-03", "--lines", join(dir, "mine.lines"), "--log", `Claude=${join(dir, "claude.jsonl")}`], print);
  run(["check", "--dir", dir], print);
  run(["view", "--dir", dir, "--as", "Claude"], print);
  assert.equal(said[0], "Saved 2027-01-03.txt");
  assert.match(said[1], /Files read: 1\. Entries: 5\./);
  assert.match(said[2], /A bank \(can read it\)\n- Jan 2: photo of an ID \[you\]/);
  assert.throws(() => run(["view", "--dir", dir, "--as", "Another AI"], print), /isn't a chosen reader/);
});
