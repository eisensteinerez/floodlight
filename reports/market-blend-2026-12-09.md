# Market blend per sport, 9 December 2026

**In plain words.** On priced games, mixing our game model into the closing line never helped on games the fit had not
seen: the best share for the model was 0% in all three sports. In soccer and the NBA the market's own chance beat what
the site showed (soccer 0.9748 against 0.9813 log loss on 674 held-out games; NBA 0.5434 against 0.5448 on 522), so
the page now shows the market's chance on a priced soccer or NBA game, with the model's own chance still on its own
line ("Our team model on its own"). College basketball keeps a fitted stack that is almost the market already (gain
0.0001, inside the noise). The same holds at the opening line. Unpriced games are unchanged: they show the model's own
chance through its calibration map. The server's soccer and football forecasters (the graded record) were not part of
this test and are unchanged.

Priced games only. The newest 40% by date is held out; the blend is fitted on the older games, and its form (fitted stack or plain mix) is chosen on those older games alone. Market: the no-vig closing line. Today: what the site shows on a priced game now. Each cell: log loss / Brier (soccer three-way). Lower is better. Adopted only when the held-out log loss AND Brier both beat today, and it is no worse at the opening line.

| Sport and market | Training | Held out | Model alone | Market alone | Today | Fitted stack | Plain mix (model share) | Chosen on training games | Change in log loss vs today (90% range) | Adopted |
|---|---:|---:|---|---|---|---|---|---|---|---|
| Soccer (top five leagues), 1X2 | 1009 | 674 | 1.0193 / 0.6099 | 0.9748 / 0.5791 | 0.9813 / 0.5832 | 0.9806 / 0.5824 | 0.9748 / 0.5791 (0%) | plain mix | −0.0065 (−0.0138 to +0.0010) | yes |
| NBA moneyline | 781 | 522 | 0.5915 / 0.2024 | 0.5434 / 0.1841 | 0.5448 / 0.1844 | 0.5448 / 0.1844 | 0.5434 / 0.1841 (0%) | plain mix | −0.0014 (−0.0026 to −0.0001) | yes |
| Men's college basketball moneyline | 3766 | 2512 | 0.5831 / 0.1990 | 0.5082 / 0.1735 | 0.5081 / 0.1739 | 0.5079 / 0.1738 | 0.5082 / 0.1735 (0%) | stack | −0.0001 (−0.0005 to +0.0002) | yes |

At the opening line (held-out games where the history kept one):

| Sport | Games | Opening market | Today | Fitted blend |
|---|---:|---|---|---|
| Soccer (top five leagues), 1X2 | 674 | 0.9800 / 0.5828 | 0.9845 / 0.5854 | 0.9800 / 0.5828 |
| NBA moneyline | 522 | 0.5491 / 0.1859 | 0.5505 / 0.1863 | 0.5491 / 0.1859 |
| Men's college basketball moneyline | 2409 | 0.5323 / 0.1820 | 0.5321 / 0.1823 | 0.5320 / 0.1822 |

- Soccer (top five leagues), 1X2: the blend beat what the site shows today on the held-out games. Today: hand-set 60/40 market/model. Fitted (intercept, model, market on the logit scale): home b = -0.031, -0.169, 1.318; draw b = -0.039, -0.150, 1.057; away b = 0.127, -0.139, 1.312.
- NBA moneyline: the blend beat what the site shows today on the held-out games. Today: fitted stack. Fitted (intercept, model, market on the logit scale): b = -0.031, -0.004, 0.964.
- Men's college basketball moneyline: the blend beat what the site shows today on the held-out games. Today: fitted stack. Fitted (intercept, model, market on the logit scale): b = -0.031, -0.014, 1.113.
