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

## Run 2 — 0328f5f8, finished 2027-01-02 09:26 UTC (first run on v0.13.0, with notes and terms)

| Check | Result | Verdict |
| --- | --- | --- |
| Largest topic share | 10% | pass |
| Topics present or gap | all 15 news topics have news; 1 explained shortfall (architecture/FP: one story of two, nothing new on 1–2 January) | pass |
| Median news age | 13.7 h | pass |
| Repeats | 0 | pass |
| Learning tracks | 3 tracks rotated in by the planner (AI agents, architecture/FP, frontend platform), 5, 5 and 4 new concepts; nothing built on yet because each is the track's first item | pass |
| Notes and terms (morning edition) | 16 «why it matters» notes and 23 term explainers accepted by the server checks | pass |

Notes: the planner serves the three least recently served learning topics, so run 2 opened three new tracks
instead of continuing run 1's; depth within a track shows from a track's second item on (`buildsOn`).
Two checked runs pass QL-2; the heartbeat check is closed.
