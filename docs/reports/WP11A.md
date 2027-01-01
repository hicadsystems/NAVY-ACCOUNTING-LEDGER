# WP11A: the old chart, loan set-up and school records

Branch `data-import`, from `main` of 01/01/2027 (`ccbf4cd`). No pull request. Migration `20270101_250000`.

**Under way.** What is below is what is decided so far; the checks are added when they are run.

## Working choices

| | Choice |
|---|---|
| What a claim's rows are | The old procedures write two kinds of row in `sr_ClaimRecord`: the claim itself (no voucher, nothing to date) and each fee taken from it (a voucher, or an amount to date). `ClaimAmount` of the student is what is left. So the claim is what is left and what was used together |
