# Why keep a ledger of what goes out

A design note from December 2026, shortened and with the personal parts taken out.

**Both halves of this idea existed already, but nothing we found joined them.** Some products keep a list of which companies hold your data and whether they say they deleted it. Some tools log each file an AI opens. Departures puts both in one plain-text ledger that you keep yourself.

## What an entry is

An entry records something you saw happen. Two kinds are enough.

- **A sending:** "a photo of my ID went to this bank on this day." An AI opening a file is one too, because the file goes to the company that runs the AI, unless the AI runs on your own machine.
- **A saying:** "this bank said it deleted the photo on that day." You saw them say it, and that is all you saw.

Letting someone read the ledger needs no third kind. It is a sending of the ledger. So anyone may read it, as long as you chose them and they are listed in it.

Everything else is silence, and silence only means "not recorded". Let $L$ be the sendings in the ledger, and $S$ all the sendings there really were, including those a company makes after you:

$$L \subseteq S, \qquad x \notin L \nRightarrow x \notin S, \qquad x \notin L \nRightarrow x \in S$$

**The ledger is always one step behind.** Saving it online is a sending too, and the saved file can't hold its own upload. Only the next one can.

**"Deleted" never rises above a saying.** The same email would come whether or not it is true, so even a true "deleted" is believed by luck. It is also a hard limit: ordinary data can be copied, so its deletion [can't be certified](https://arxiv.org/pdf/1910.03551).

## What already existed

| Tool | What it does | What it doesn't do |
| --- | --- | --- |
| [DÆTRAX](https://daetrax.com/) | a ledger of companies, your requests and their answers, with a status called "deletion claimed" | it sits on their server, which can read it; no log of what an AI opened |
| [Privacy Ledger](https://github.com/huffy0/privacy-ledger) | a Chrome extension that records which kinds of data you gave each site, never the data | web forms only |
| [Data Track](https://dx.doi.org/10.1007/978-3-319-41354-9_1), research, 2016 | the closest ancestor: what you sent, to whom, for what purpose | no maintained version found |
| [Permission Slip](https://innovation.consumerreports.org/how-does-permission-slip-work/) | sends deletion requests for you and shows their status | it starts from requests, so it doesn't know what you sent |
| [MyTerms](https://myterms.info/faqs/) | you offer the terms, and both sides keep the same record | the company has to join |

Also near: [OTrace](https://arxiv.org/pdf/2503.09823), [consent receipts](https://w3c-cg.github.io/dpv/guides/consent-27560.html), Apple's [App Privacy Report](https://support.apple.com/102188), [Solid's audit log](https://docs.inrupt.com/security/auditing/) and [Vanish](https://homes.cs.washington.edu/~levy/vanish.pdf). These pages were read in December 2026.

## Choices, and why

- **Kinds, never data.** One file that ties your accounts to one person helps privacy and hurts anonymity. Leave out any account that should stay anonymous.
- **One new file a week, never changed.** Changing one file for every line counts as overwriting, which needs an approval each time. A mistake is corrected by a new line, as in a paper ledger.
- **"Says it can't read it" is its own answer.** A storage service that encrypts for you may say it can't open your files. That is its word, so the ledger keeps it as one. A plain "no" is for what you locked yourself with a key only you hold.
- **The name.** It shows what left and never what arrived. "Gateway" would promise a control the ledger doesn't have.

## Risks

- **Reading it is also a sending.** An AI that reads the ledger learns the whole pattern.
- **A reader you didn't choose shows up only if a log caught it.**
- **Upkeep.** Researchers noted that [people seldom use such tools](https://swits.hotell.kau.se/AnnualSeminars/Swits-16/SWITS_karegar.pdf).
- **What a key can't do.** A company can store what is locked with your key. One that must read the data can also copy it.
