#!/usr/bin/env node
// Departures: a ledger of what goes out, to whom, and what they said about it later.
// Version 0.2. Needs Node 20 or later, nothing else. It never uses the network and never changes an old file.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const LEDGER = "this ledger";
const FIELDS = ["Day", "Kind", "What", "Count", "Who", "CanRead", "Said", "SeenBy", "Test"];
const CAN = { yes: "can read it", no: "can't read it, you locked it", "says-no": "says it can't read it", unknown: "not known if they can read it" };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------- entries ----------

/** The reason a text looks like data and not a kind of data, or undefined. */
export function looksLikeData(text) {
  if (/@/.test(text)) return "an address";
  if (/:\/\/|www\./i.test(text)) return "a link";
  if (/\d[\d\s().-]{3,}\d/.test(text.replace(/\b(19|20)\d\d\b/g, ""))) return "a number";
  if (/[\\/]\S*[\\/]|^[\\/]|\.[a-z0-9]{2,4}$/i.test(text)) return "a file name";
  return undefined;
}

export function checkEntry(e) {
  const bad = [];
  if (!/^\d{4}-\d\d-\d\d$/.test(e.Day ?? "") || Number.isNaN(Date.parse(e.Day))) bad.push("Day must look like 2027-01-02");
  if (e.Kind !== "sending" && e.Kind !== "saying") bad.push("Kind must be sending or saying");
  for (const f of ["What", "Who"]) if (!e[f]) bad.push(`${f} is missing`);
  if (e.Kind === "sending" && !Object.hasOwn(CAN, e.CanRead ?? "")) bad.push("CanRead must be yes, no, says-no or unknown");
  if (e.Kind === "sending" && e.Said) bad.push("a sending has no Said");
  if (e.Kind === "saying" && !e.Said) bad.push("Said is missing");
  if (e.Kind === "saying" && (e.CanRead || e.Count)) bad.push("a saying has no CanRead or Count");
  if (e.Count && !/^[1-9]\d*$/.test(e.Count)) bad.push("Count must be a whole number");
  if (e.SeenBy !== "me" && e.SeenBy !== "log") bad.push("SeenBy must be me or log");
  if (e.Test && e.Test !== "yes") bad.push("Test can only be yes");
  for (const f of ["What", "Who", "Said"]) {
    const why = e[f] && looksLikeData(e[f]);
    if (why) bad.push(`${f} looks like ${why}. Write the kind of data, never the data`);
  }
  return bad;
}

/** Reads entries and notes from text. Throws on anything it doesn't understand, so nothing is dropped silently. */
export function parse(text, name = "the text") {
  const entries = [], notes = [];
  let cur = null;
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.startsWith("#")) return void notes.push(line.slice(1).trim());
    if (!line.trim()) return void (cur = null);
    const m = /^([A-Za-z]+): (.*)$/.exec(line);
    if (!m || !FIELDS.includes(m[1])) throw new Error(`${name}, line ${i + 1}: not a field of an entry`);
    if (!cur) entries.push((cur = {}));
    if (m[1] in cur) throw new Error(`${name}, line ${i + 1}: ${m[1]} is there twice. Is a blank line missing?`);
    cur[m[1]] = m[2].trim();
  });
  entries.forEach((e, i) => {
    const bad = checkEntry(e);
    if (bad.length) throw new Error(`${name}, entry ${i + 1}: ${bad.join("; ")}`);
  });
  return { entries, notes };
}

export const format = (entries) =>
  entries.map((e) => FIELDS.filter((f) => e[f]).map((f) => `${f}: ${e[f]}`).join("\n")).join("\n\n");

// ---------- the Drive server's log (proton-drive-mcp 1.14.2, PROTON_DRIVE_AUDIT_LOG) ----------

const sha256 = (s) => createHash("sha256").update(s).digest("hex");
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
export const GENESIS = "0".repeat(64);
export const hashOf = ({ hash, ...body }) => sha256(body.prev + canonical(body));

/** Reads the log and checks that no line was edited, moved or taken out. */
export function readLog(text) {
  let prev = GENESIS;
  return text.split("\n").filter((l) => l.trim()).map((line, i) => {
    let r;
    try { r = JSON.parse(line); } catch { throw new Error(`log line ${i + 1} can't be read`); }
    if (r.seq !== i + 1 || r.prev !== prev || r.hash !== hashOf(r)) throw new Error(`log line ${i + 1} was changed, moved or taken out`);
    prev = r.hash;
    return r;
  });
}

// What reaches the assistant: the contents of files, or only their names and details.
const CONTENT = new Set(["drive_read_content", "drive_read_many", "drive_read_file", "drive_search_content"]);
const NAMES = new Set(["drive_list", "drive_info", "drive_size", "drive_tree", "drive_search", "drive_list_trash", "drive_usage",
  "drive_find_duplicates", "drive_checkup", "drive_recent_changes", "drive_refresh_index", "drive_sharing_audit",
  "drive_share_expiry_report", "drive_share_status", "drive_sync_plan"]);
// What reaches Proton Drive: files, or only a name. Proton says that it can read neither, so CanRead is "says-no".
const UPLOAD = new Set(["drive_upload", "photos_upload"]);
const NAMING = { drive_mkdir: "names of folders", drive_rename: "names of files" };
const PROTON = "Proton Drive";
const DOWNLOAD = new Set(["drive_download", "photos_download"]);
const SHARING = new Set(["drive_share_invite", "drive_share_set_url"]);
const IGNORED = new Set(["drive_auth_status", "drive_version"]);

/** The kind of data that the first known path holds, from the keeper's own list. A path itself never goes into the ledger. */
export function kindOf(paths, kinds = {}) {
  for (const path of [paths].flat()) {
    const hit = Object.keys(kinds)
      .filter((k) => path === k || String(path).startsWith(k.replace(/\/$/, "") + "/"))
      .sort((a, b) => b.length - a.length)[0];
    if (hit) return kinds[hit];
  }
  return "files of a kind not named yet";
}

/** What one log line sent, as a list of { what, who, can, file? }, or undefined when it is not a sending this version knows. */
function sendings({ tool, args }, assistant, kinds) {
  const read = { who: assistant, can: "yes" }, sent = { who: PROTON, can: "says-no" };
  if (CONTENT.has(tool)) {
    const paths = Array.isArray(args.paths) ? args.paths : [args.path ?? ""];
    return paths.map((p) => ({ ...read, what: kindOf(p, kinds), file: tool === "drive_search_content" ? undefined : p }));
  }
  if (NAMES.has(tool)) return [{ ...read, what: `names of files (${kindOf(args.path ?? args.drivePath, kinds)})` }];
  if (UPLOAD.has(tool)) return [args.localPaths ?? args.localPath].flat().map((p) => ({ ...sent, what: kindOf([p, args.remotePath], kinds) }));
  if (NAMING[tool]) return [{ ...sent, what: `${NAMING[tool]} (${kindOf(args.path, kinds)})` }];
}

const dayOf = (ts, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));

/** Turns new log lines into entries: one a day for each kind of data. `after` is the last line already saved. */
export function fromLog(text, { assistant, settings, after }) {
  const all = readLog(text);
  if (after && all[after.seq - 1]?.hash !== after.hash) throw new Error(`the log of ${assistant} no longer matches what was saved last time`);
  const lines = all.slice(after?.seq ?? 0);
  const groups = new Map();
  const left = { failed: 0, downloads: 0, sharing: 0, skips: 0, other: 0 };
  for (const r of lines) {
    if (IGNORED.has(r.tool)) continue;
    if (r.outcome !== "ok") { left.failed++; continue; }
    if (DOWNLOAD.has(r.tool)) { left.downloads++; continue; }
    if (SHARING.has(r.tool)) { left.sharing++; continue; }
    const sent = sendings(r, assistant, settings.kinds);
    if (!sent) { left.other++; continue; }
    if (UPLOAD.has(r.tool) && (r.args.fileConflictStrategy ?? r.args.conflictStrategy ?? "skip") === "skip") left.skips++;
    const Day = dayOf(r.ts, settings.timeZone);
    for (const { what, who, can, file } of sent) {
      const key = `${Day}|${who}|${what}`;
      if (!groups.has(key)) groups.set(key, { Day, Kind: "sending", What: what, Who: who, CanRead: can, SeenBy: "log", files: new Set() });
      if (file) groups.get(key).files.add(file);
    }
  }
  const entries = [...groups.values()].map(({ files, ...e }) => (files.size ? { ...e, Count: String(files.size) } : e));
  const last = all.at(-1);
  const notes = lines.length ? [`Log of ${assistant}: lines ${lines[0].seq} to ${last.seq}, last ${last.hash}`] : [];
  const n = (count, one, many = `${one}s`) => `Not entries: ${assistant}'s log also has ${count} ${count === 1 ? one : many}`;
  if (left.downloads) notes.push(`${n(left.downloads, "download")} to the computer. It can't show whether ${assistant} opened anything there.`);
  if (left.failed) notes.push(`${n(left.failed, "call that was refused or failed", "calls that were refused or failed")}.`);
  if (left.sharing) notes.push(`${n(left.sharing, "sharing call")}. Something may have gone to a person, so note it yourself.`);
  if (left.other) notes.push(`${n(left.other, "other change")}, such as moving a file.`);
  if (left.skips) notes.push(`Not certain: ${left.skips} ${left.skips === 1 ? "upload" : "uploads"} by ${assistant}. A file whose name is already in Drive is skipped, and the log doesn't say so.`);
  return { entries, notes };
}

// ---------- the folder ----------

export function readFolder(dir) {
  const files = readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d(-\d+)?\.txt$/.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const out = { files, entries: [], notes: [] };
  for (const f of files) {
    const { entries, notes } = parse(readFileSync(join(dir, f), "utf8"), f);
    out.entries.push(...entries);
    out.notes.push(...notes);
  }
  return out;
}

export function lastSaved(notes, assistant) {
  let hit;
  for (const n of notes) {
    const m = /^Log of (.+): lines \d+ to (\d+), last ([0-9a-f]{64})$/.exec(n);
    if (m && same(m[1], assistant) && (!hit || +m[2] > hit.seq)) hit = { seq: +m[2], hash: m[3] };
  }
  return hit;
}

/** Saves the new entries as one new file. Old files are never opened for writing. */
export function save(dir, { today, lines = "", logs = [], settings }) {
  const old = readFolder(dir);
  const { entries } = parse(lines, "your lines");
  const notes = [];
  for (const { assistant, text } of logs) {
    const got = fromLog(text, { assistant, settings, after: lastSaved([...old.notes, ...notes], assistant) });
    entries.push(...got.entries);
    notes.push(...got.notes);
  }
  if (!entries.length && !notes.length) return undefined;
  // Until the keeper says the list begins, every entry is marked as a test.
  if (!settings.begins) for (const e of entries) e.Test = "yes";
  for (const e of entries) {
    const bad = checkEntry(e);
    if (bad.length) throw new Error(`the entry about "${e.Kind === "saying" ? e.Who : e.What}": ${bad.join("; ")}`);
  }
  entries.sort((a, b) => a.Day.localeCompare(b.Day));
  const head = [`Departures, saved ${today}.${settings.begins ? "" : " Test entries only."}`, ...notes].map((n) => `# ${n}`).join("\n");
  let name = `${today}.txt`;
  for (let n = 2; existsSync(join(dir, name)); n++) name = `${today}-${n}.txt`;
  writeFileSync(join(dir, name), `${head}\n\n${format(entries)}\n`, { flag: "wx" });
  return name;
}

// ---------- readers (chosen and listed) and the view ----------

/** Chosen readers with the days a log saw them open the ledger, and anyone who opened it before being chosen. */
export function readers(entries) {
  const reading = entries.filter((e) => e.Kind === "sending" && same(e.What, LEDGER) && e.CanRead === "yes");
  const chosen = new Map(), notChosen = [];
  for (const e of reading.filter((e) => e.SeenBy === "me").sort((a, b) => a.Day.localeCompare(b.Day)))
    if (!chosen.has(e.Who.toLowerCase())) chosen.set(e.Who.toLowerCase(), { ...e, opened: [] });
  for (const e of reading.filter((e) => e.SeenBy === "log").sort((a, b) => a.Day.localeCompare(b.Day))) {
    const c = chosen.get(e.Who.toLowerCase());
    if (!c || c.Day > e.Day) notChosen.push(e);
    else if (!c.opened.includes(e.Day)) c.opened.push(e.Day);
  }
  return { chosen: [...chosen.values()], notChosen };
}

const niceDay = (day, year) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) }).format(new Date(`${day}T00:00:00Z`));

export function view({ entries, notes, files }, as) {
  const { chosen, notChosen } = readers(entries);
  if (!same(as, "me") && !chosen.some((e) => same(e.Who, as))) throw new Error(`${as} isn't a chosen reader. Ask the keeper first.`);
  const years = [...new Set(entries.map((e) => e.Day.slice(0, 4)))];
  const nice = (day) => niceDay(day, years.length > 1);
  const out = [years.length === 1 ? `DEPARTURES ${years[0]}` : "DEPARTURES"];
  if (entries.some((e) => e.Test)) out.push(entries.every((e) => e.Test) ? "Test entries only. Nothing here is real." : "Some entries are tests. They are marked.");
  if (notChosen.length) {
    out.push("", "LOOK AT THIS");
    for (const e of notChosen) out.push(`- ${e.Who} opened this ledger on ${nice(e.Day)}. You hadn't chosen ${e.Who} as a reader.`);
  }
  out.push("", "WHO MAY READ THIS LEDGER", "- You");
  for (const e of chosen) {
    out.push(`- ${e.Who}, since ${nice(e.Day)}`);
    const days = e.opened.map(nice);
    if (days.length) out.push(`  Opened it on ${days.length > 3 ? `${days.length} days, last on ${days.at(-1)}` : days.join(", ")} [log]`);
  }
  out.push("", "WHAT WENT OUT, AND TO WHOM", "[you] = you noted it. [log] = a log shows it.");
  const who = new Map();
  for (const e of entries) {
    if (same(e.What, LEDGER) && e.Kind === "sending" && e.CanRead === "yes") continue; // shown above, as a reader
    const k = e.Who.toLowerCase();
    if (!who.has(k)) who.set(k, { name: e.Who, list: [] });
    who.get(k).list.push(e);
  }
  const mixed = entries.some((e) => !e.Test);
  for (const { name, list } of [...who.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    const reads = new Set(list.filter((e) => e.Kind === "sending").map((e) => e.CanRead));
    const title = name[0].toUpperCase() + name.slice(1);
    out.push("", reads.size === 1 ? `${title} (${CAN[[...reads][0]]})` : title);
    for (const e of [...list].sort((a, b) => a.Day.localeCompare(b.Day))) {
      const what = `${e.What}${e.Count ? `, ${e.Count} ${e.Count === "1" ? "file" : "files"}` : ""}`;
      const can = reads.size > 1 && e.CanRead ? `. ${title} ${CAN[e.CanRead]}` : "";
      const how = e.Kind === "saying" ? "" : e.SeenBy === "log" ? " [log]" : " [you]";
      out.push(`- ${nice(e.Day)}: ${e.Kind === "saying" ? `said "${e.Said}" about the ${what}` : what}${can}${how}${mixed && e.Test ? " (test)" : ""}`);
    }
  }
  if (!who.size) out.push("- Nothing recorded yet");
  out.push("", "WHAT THIS DOESN'T SHOW", "- Anything not listed is not recorded. That doesn't mean it wasn't sent.", "- A company that says \"deleted\", or that it can't read something, has only said it.");
  for (const n of notes) if (/^Not (entries|certain): /.test(n)) out.push(`- ${n.replace("Not entries: ", "")}`);
  out.push("", `From ${files.length} saved ${files.length === 1 ? "file" : "files"}.`);
  return out.join("\n") + "\n";
}

// ---------- commands ----------

const HELP = `Departures 0.2

  node departures.mjs save  --dir FOLDER [--lines FILE] [--log NAME=FILE ...] [--today YYYY-MM-DD]
  node departures.mjs view  --dir FOLDER --as NAME      (NAME is a chosen reader, or "me")
  node departures.mjs check --dir FOLDER

FOLDER holds settings.json and the saved files.`;

export function run(argv, print = console.log) {
  const [cmd, ...rest] = argv;
  const opt = { log: [] };
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i]?.replace(/^--/, "");
    if (!["dir", "lines", "log", "today", "as"].includes(k) || rest[i + 1] === undefined) throw new Error(HELP);
    if (k === "log") opt.log.push(rest[i + 1]); else opt[k] = rest[i + 1];
  }
  if (!["save", "view", "check"].includes(cmd) || !opt.dir) throw new Error(HELP);
  const settings = JSON.parse(readFileSync(join(opt.dir, "settings.json"), "utf8"));
  if (cmd === "save") {
    const logs = opt.log.map((l) => {
      const at = l.indexOf("=");
      if (at < 1) throw new Error("--log needs NAME=FILE, so that each entry names its assistant");
      return { assistant: l.slice(0, at), text: readFileSync(l.slice(at + 1), "utf8") };
    });
    const today = opt.today ?? dayOf(Date.now(), settings.timeZone);
    const name = save(opt.dir, { today, lines: opt.lines ? readFileSync(opt.lines, "utf8") : "", logs, settings });
    return print(name ? `Saved ${name}` : "Nothing new to save");
  }
  const folder = readFolder(opt.dir);
  if (cmd === "view") { if (!opt.as) throw new Error(HELP); return print(view(folder, opt.as)); }
  const { notChosen } = readers(folder.entries);
  print(`Files read: ${folder.files.length}. Entries: ${folder.entries.length}. No mistakes found.`);
  for (const e of notChosen) print(`${e.Who} opened the ledger on ${niceDay(e.Day, true)} without being chosen.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { run(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exit(1); }
}
