# Departures

> Small AI experiment, released into the public domain (Unlicense). Made by one person working with AI assistants. Anyone may reuse, fork or adapt it. No guarantee of usability, correctness, stability or maintenance. Archived: not accepting changes.
> **Status: Partial**, the tool works and its tests pass on made-up entries; nobody has kept a real ledger with it yet.

A ledger of what goes out, to whom, and what they said about it later.

It answers a question most of us can't: *who have I given what?* An entry is one line of bookkeeping: on this day, a photo of an ID went to a bank; on that day, the bank said it deleted it. Files that an AI opens count too, because they go to the company that runs the AI.

| Path | What it is |
| --- | --- |
| [FORMAT.md](FORMAT.md) | what an entry is. Any person or assistant should read this first |
| `departures.mjs` | the tool. Needs Node 20 or later and nothing else. No network, no installs |
| `examples/` | made-up input, two saved files, and `view.txt`, the view made from them |
| `test/` | 24 tests: `node --test test/departures.test.mjs` |
| [docs/why.md](docs/why.md) | the idea, what already existed, and what a ledger can't do |

**Tried so far.** Version 0.1 ran once on a laptop against a real log with made-up files. It read the log without any change, and the two saved files went into a test account's Drive as new files. Version 0.2 has read those same log lines, but hasn't been used with a live server. Every entry here is made up and marked `Test: yes`.

## Use

A folder holds `settings.json` (time zone, which folder holds which kind of data, and `begins`) and the saved files.

```
node departures.mjs save  --dir FOLDER --lines MY-LINES --log Claude=audit.jsonl
node departures.mjs view  --dir FOLDER --as me
node departures.mjs check --dir FOLDER
```

`save` makes one new file named by date and never changes an old one. In Drive that means nothing is overwritten, so the server below doesn't stop to ask for approval.

## Keep the log private

The log and `settings.json` hold full paths and file names in plain text. The ledger holds only kinds of data. So the log and the settings stay on your computer: don't upload them, paste them into a chat or put them on GitHub. Any other assistant on that computer can open them.

## What it does with the Drive server's log

Filling in entries from a log is optional. The one log it can read is the one that [proton-drive-mcp](https://github.com/googlarz/proton-drive-mcp) 1.14.2 (MIT, by googlarz) writes when `PROTON_DRIVE_AUDIT_LOG` is set. It doesn't name the assistant, so `--log NAME=FILE` does, with one log for each assistant.

| In the log | In the ledger |
| --- | --- |
| File contents opened | A sending to the assistant, one a day for each kind, with a count |
| Listings and searches | A sending to the assistant: "names of files" |
| Uploads | A sending to Proton Drive, `says-no` |
| New folders and new names | A sending to Proton Drive: only the names |
| Downloads, moves, sharing, refused calls | Not entries. They are counted, so nothing is passed over in silence |

- A folder with no kind in `settings.json` is written as "files of a kind not named yet".
- Each save notes the last log line it used, so no line counts twice, and an edited or shortened log is refused.

Why `says-no`: [Proton's page](https://proton.me/drive/privacy-policy) (read December 25, 2026) says it can't open files or see their names. That is Proton's word, so it is kept as one. The same page says Proton does have the times, the owner, who has access and the size of the locked file.

## Known limits

1. An upload whose file name is already in Drive is skipped, and the log doesn't say so. The view marks such uploads as not certain.
2. An upload has no file count, because the log shows the call and not the files.
3. A download to the computer is counted but isn't an entry, because the log can't show whether the assistant then opened it.
4. Sharing is only counted.
5. `SeenBy: me` isn't proof. Whoever writes the file can type it, an assistant included.
6. `view --as NAME` turns away unlisted readers who use the tool. It can't stop anyone who opens the files themselves.
7. A reader can't be taken off the list yet.
8. Only an assistant that goes through the Drive server leaves a log. Other assistants, phone uploads and web forms need an entry by hand.
9. Nothing joins this tool to the server. You turn the log on yourself, with `PROTON_DRIVE_AUDIT_LOG`, and run `save` yourself. The [one-folder-drive](https://github.com/vjlomocso-glitch/one-folder-drive) plugin passes that setting on.

## If you carry on from here

- Join the two, so that one request to an assistant saves the week's entries as a new file.
- Write a reader for another log, such as a browser's or another assistant's. `departures.mjs` has one section for the Drive server's log; a second one can sit beside it.
- Keep a real ledger for two weeks, then ask one question: did it change any decision? If it didn't, drop it.

## Licence

Public domain, under [the Unlicense](UNLICENSE).
