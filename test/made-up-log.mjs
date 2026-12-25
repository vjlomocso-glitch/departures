// Log lines in the format that proton-drive-mcp 1.14.2 writes. All files in them are made up.
import { GENESIS, hashOf } from "../departures.mjs";

/** Three real lines from the first try with the real server (December 2026, files made up), kept as they were, to check the hashes against the real server. */
export const real = `{"ts":"2026-12-25T12:00:07.870Z","seq":1,"tool":"drive_list","args":{"path":"/my-files/claude-test"},"outcome":"ok","durationMs":5594,"prev":"0000000000000000000000000000000000000000000000000000000000000000","hash":"967131420395848d151a56d1c65a02a32f1e6cc82d0e525941a04898ca2799fe"}
{"ts":"2026-12-25T12:00:18.534Z","seq":2,"tool":"drive_read_content","args":{"path":"/my-files/claude-test/plain.txt"},"outcome":"ok","durationMs":9344,"prev":"967131420395848d151a56d1c65a02a32f1e6cc82d0e525941a04898ca2799fe","hash":"616dcdb1dc09be058e76970a18b172434865c92e82defc49a866f45949213e93"}
{"ts":"2026-12-25T12:00:30.819Z","seq":3,"tool":"drive_read_content","args":{"path":"/my-files/claude-test/crème brûlée ñandú.txt"},"outcome":"ok","durationMs":10815,"prev":"616dcdb1dc09be058e76970a18b172434865c92e82defc49a866f45949213e93","hash":"e0220cbcdb2aefe03131ecbca642cbfb5e7f91e570da50bb4e0eab141c38511e"}
`;

/** Made-up lines, chained the same way. */
export function makeLog(calls) {
  let prev = GENESIS;
  return calls.map(([ts, tool, args = {}, outcome = "ok", code], i) => {
    const body = { ts, seq: i + 1, tool, args, outcome, ...(code ? { code } : {}), durationMs: 4000 + i, prev };
    prev = hashOf(body);
    return JSON.stringify({ ...body, hash: prev });
  }).join("\n") + "\n";
}

const T = "/my-files/claude-test";
export const week1 = [
  ["2027-01-01T16:30:00.000Z", "drive_auth_status"],                                    // Jan 2 in Singapore
  ["2027-01-01T16:31:00.000Z", "drive_list", { path: `${T}/trips` }],
  ["2027-01-03T02:00:00.000Z", "drive_read_content", { path: `${T}/trips/one.txt` }],
  ["2027-01-03T02:01:00.000Z", "drive_read_content", { path: `${T}/trips/one.txt`, offset: 5000 }],
  ["2027-01-03T02:02:00.000Z", "drive_read_many", { paths: [`${T}/trips/two.txt`, `${T}/recipes/soup.txt`] }],
  ["2027-01-03T02:03:00.000Z", "drive_read_content", { path: "/my-files/elsewhere/x.txt" }, "refused", "roots"],
  ["2027-01-03T02:04:00.000Z", "drive_download", { remotePath: `${T}/trips/one.txt`, localPath: "/tmp/out" }],
  ["2027-01-03T02:05:00.000Z", "drive_move", { sourcePath: `${T}/trips/one.txt`, destinationPath: `${T}/recipes` }],
];
export const week2 = [
  // Saving the ledger to Drive, in the shape of lines 4 and 5 of the real log. A saved file can't hold its own upload,
  // so these lines only reach the next file.
  ["2027-01-03T02:06:00.000Z", "drive_mkdir", { path: "/my-files/Departures" }],
  ["2027-01-03T02:07:00.000Z", "drive_upload", { localPath: "/home/someone/ledger/2027-01-03.txt", remotePath: "/my-files/Departures", fileConflictStrategy: "skip" }],
  // Reading it back, as line 6 of the real log.
  ["2027-01-03T02:08:00.000Z", "drive_read_content", { path: "/my-files/Departures/2027-01-03.txt" }],
  ["2027-01-08T01:00:00.000Z", "drive_read_content", { path: `${T}/recipes/soup.txt` }],
  ["2027-01-10T01:00:00.000Z", "drive_read_content", { path: "/my-files/Departures/2027-01-03.txt" }],
];
export const anotherAi = [["2027-01-06T01:00:00.000Z", "drive_read_content", { path: "/my-files/Departures/2027-01-03.txt" }]];
