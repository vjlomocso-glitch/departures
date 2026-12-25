# Departures: the entry format

Version 0.2, December 2026. For any person or assistant who reads or writes entries.

An entry records something the keeper saw happen. There are two kinds.

- **A sending:** something went to someone.
- **A saying:** someone said something about it, such as "deleted". The entry records that they said it, not that it is true.

What isn't in the ledger is not recorded. That never means it wasn't sent.

A ledger kept online is always one step behind. Saving it is a sending too, and the saved file can't hold its own upload. The next file does.

## An entry

Plain text, one field a line, a blank line between entries. A line that starts with `#` is a note, not an entry. (GNU recutils uses the same layout, so its tools should be able to read these files. Not tested.)

```
Day: 2027-01-02
Kind: sending
What: photo of an ID
Who: a bank
CanRead: yes
SeenBy: me

Day: 2027-01-09
Kind: saying
What: photo of an ID
Who: a bank
Said: deleted
SeenBy: me
```

| Field | In | Holds |
| --- | --- | --- |
| Day | both | YYYY-MM-DD, in the keeper's time zone |
| Kind | both | `sending` or `saying` |
| What | both | the kind of data, never the data |
| Count | sending, optional | how many files |
| Who | both | who got it, or who said it |
| CanRead | sending | `yes`, `no` (the keeper locked it first, with a key only they hold), `says-no` (they say they can't, and that is only their word) or `unknown` |
| Said | saying | their claim, in a few words |
| SeenBy | both | `me`, or `log` when a tool's own log shows it |
| Test | both | `yes` on every made-up entry |

## Uploads to Proton Drive

An upload is a sending to `Proton Drive`. Its What is the kind of the file that was sent, or else the kind of the folder it went to. Proton says it can read neither files nor their names, so CanRead is `says-no`. A new folder or a new name sends only a name: `names of folders (recipes)`.

```
Day: 2027-01-03
Kind: sending
What: this ledger
Who: Proton Drive
CanRead: says-no
SeenBy: log
```

Whoever holds only a locked copy of the ledger isn't one of its readers.

## Rules

1. **Kinds, never data.** No names of files, numbers, addresses or links.
2. **Old files are never changed.** Each save makes one new file. A mistake is corrected by a new saying: `Who: me`, `Said: the entry of Jan 2 was wrong, it was another bank`.
3. **Readers are chosen and listed** (the owner's own rule). Letting someone read the ledger is a sending of the ledger, so a reader is this entry:

```
Day: 2027-01-01
Kind: sending
What: this ledger
Who: Claude
CanRead: yes
SeenBy: me
```

`SeenBy: me` means the keeper chose them. When a log shows a chosen reader opening the ledger, the view lists the days under their name. If a log shows that someone opened it with no such entry before it, they were not chosen, and the view says so at the top.

An assistant that isn't a chosen reader should stop here and ask the keeper.
