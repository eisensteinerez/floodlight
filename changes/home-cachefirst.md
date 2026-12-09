PR: TBD
Home's "Top plays today" now loads through `flKit.cacheFirst`. Today's five plays are kept per reader and plan, so a return visit draws them at once with "Updated x min ago. Checking for newer lines…" while the fresh read loads.
The landing page's sample card draws its ten games with the shared chart (`flKit.bars`) instead of hand-drawn bars over a dashed line.
