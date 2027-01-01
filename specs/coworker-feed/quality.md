# Feed quality on real runs (QL-2)

Thresholds: no topic above 25% of news, every news topic present or an explained gap, median news age under 36 h,
zero repeats across runs, every learning item adds at least one new concept.

## Run 1 — e47cec6b, finished 2027-01-01 20:18 UTC (first production run, owner's 15 news topics)

| Check | Result | Verdict |
| --- | --- | --- |
| Largest topic share | 10% (2 of ~27 stories per topic at most) | pass |
| Topics present or gap | 14 topics with news; 1 gap (engineering topic: no dated release or publication on New Year's Day) | pass |
| Median news age | 10.5 h | pass |
| Repeats | 0 | pass |
| Learning tracks | 3 tracks (infrastructure stacks, passkeys/WebAuthn, product analytics), 5 new concepts each, nothing built on yet (first run) | pass |

Notes: four topics got 1 story instead of 2 (New Year's Day); the quota of 2 is a ceiling.
