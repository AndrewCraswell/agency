# Analytics in the local sandbox

## Check coverage and posting times

Open **Analytics**, choose a client and period, then open **Data sources and freshness**. Coverage counts a post once for each channel that confirmed the current version. Missing measurements leave a gap. The oldest reading and latest import help distinguish stale data from a recent refresh.

If Facebook succeeds and LinkedIn fails, Facebook comments and measurements can arrive right away. The report counts the Facebook delivery. The whole post counts as published once all destinations succeed. Retrying LinkedIn leaves the Facebook receipt and results intact. A saved report keeps the results available when you created it.

The suggested posting hour compares engagement divided by reach. It needs at least two measured posts in each of two different hours. The calculation uses the client’s time zone and counts a cross-posted item once toward the sample size.

## Compare months

Pick a month in **Performance**. Outstand compares it with the previous calendar month when measurements exist. Choose an earlier measured month to compare nonconsecutive periods. The comparison uses the current workspace and channel filters. A missing month stays empty until you change the dates. A measured zero remains zero.

## How the local worker refreshes measurements

While the development server runs, the worker checks signed-in client profiles hourly. It reads the [Zernio post metrics](https://docs.zernio.com/v2/metrics/get-post-metrics.md) and [account metrics](https://docs.zernio.com/v2/metrics/get-account-metrics.md) response formats through a local simulator. The simulator derives sample measurements from recorded publication receipts. It makes no provider requests.

The first run records the change cursor before reading up to 366 calendar days of published posts. Subsequent runs page through changes. A checkpoint older than six days triggers a fresh baseline. The checkpoint and queued measurements commit together. Each reading must match the client profile, connected account, platform and publication. Newer totals replace the same account’s previous observation. Earlier observations remain available at `GET /api/local/observations`.

Reach from a lifetime reading contributes to totals only. The app does not assign that total to a day. Rows missing a required metric stay outside the measured count. The simulator leaves Google Business posts unmeasured. It generates hourly observations for the first seven days after a simulated publication. The sample workspace also supports dated JSON imports and manual sample refreshes.

See [local simulation](simulation.md) for the sandbox controls. Live analytics access and paid reach reconciliation still need provider verification.
