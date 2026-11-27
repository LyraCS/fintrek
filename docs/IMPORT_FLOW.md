# Statement import flow — Phase 0 spike + Phase 4 implementation

_Last updated 2026-11-27._

## Goal

Upload a **text-based** BCA e-Statement PDF → extract text → parse rows → review/edit →
confirm → save. Nothing is written to disk or the database before confirmation.

## Supported format (Phase 0)

One format only: text-based BCA e-Statement in the structure supplied by the project owner
(fictional values, real layout). The parser understands:

- header block with `PERIODE : <BULAN> <TAHUN>` (used to resolve `dd/mm` dates)
- table header `TANGGAL KETERANGAN CBG MUTASI SALDO`
- `SALDO AWAL` opening row and the last-page summary block
  (`SALDO AWAL :`, `MUTASI CR :`, `MUTASI DB :`, `SALDO AKHIR :`)
- multi-line transaction rows: a `dd/mm` start line plus continuation lines;
  the amount line carries `DB` for debit or no marker for credit
- repeated headers and `Bersambung ke halaman berikut` page breaks

## Pipeline (spike version)

```
PDF buffer in memory
  -> pdf-parse getText()          (password passed in memory only)
  -> RawLine[]                     (page text split on newlines)
  -> BcaSpikeExtractor.extract()   (groups lines into candidate rows)
  -> SpikeResult { rows, unparsed, warnings, balances }
  -> /api/imports/parse             (Phase 4: validated response rows)
   -> review screen in browser       (Phase 4)
   -> /api/imports/confirm           (Phase 4: one Prisma transaction)
```

## Failure modes learned in the spike

These were observed by running `spike:real` on the redacted example and by generating three
fictional PDFs from the pasted layout:

1. **Line order is not table order.** `TANGGAL :30/09` and reference lines can appear
   *before* the amount line; grouping by `dd/mm` start line is required.
2. **Page breaks repeat the whole header.** A transaction can start on page N and end on
   page N+1. Header lines must be skipped **without** ending the open transaction.
3. **Amount-looking detail lines are not transactions**: `34000.00` and
   `00000.00Azquatic P` are merchant/reference details. Rule adopted: accept an amount
   token only if it has comma thousands, a `DB`/`CR` marker, or a second amount (balance).
4. **Debit vs credit**: `20,500.00 DB 798,825.86` is a debit; `100,000.00 484,588.86`
   (no marker) is a credit.
5. **Text extraction can insert spaces inside capitals** (`K C P P O N D O K ...`,
   `C A T A T A N :`). The parser therefore identifies the table by its start line, not by
   matching header words.
6. **Non-zero decimals exist in real statements** (e.g. `39,212.25`, closing balance
   `... .40`). IDR is stored as integer rupiah, so transaction amounts with non-zero
   decimals are rounded to the nearest whole rupiah (`>= .50` rounds up) and imported
   normally. Non-zero decimals on a balance emit a warning.
7. **`TRSF E-BANKING` is a transfer candidate, not proof of an own-account transfer.**
   The parser marks it for review; the user chooses TRANSFER and a destination account.
8. **Summary labels differ from the naive guess**: the real last page uses
   `MUTASI CR` / `MUTASI DB`, not `TOTAL DEBET` / `TOTAL KREDIT`.

## Balance reconciliation

When both balances are found:

```
opening + sum(credits) - sum(debits) == closing
```

Rows with a non-integer amount are excluded from the sum and produce a warning. A missing
balance, non-zero decimal balances, or a mismatch produce a visible warning in `SpikeResult`.
Phase 4 shows this warning in a prominent `role="alert"` banner in the review UI; a mismatch
does not block the user from editing and confirming, because a skipped/unparsed row may explain it.

## Duplicate handling — decision made before Phase 1

Original plan: unique index on `(userId, accountId, date, amount, normalizedDescription)`.
**Changed to a soft `possibleDuplicate` flag** with a plain (non-unique) index.

- Why: two legitimate identical same-day expenses (e.g. two Rp 25.000 coffee purchases)
  must not be rejected. An occurrence counter would keep a hard index but would need an
  ordinal per duplicate and a lock/retry to avoid two concurrent confirms picking the same
  ordinal.
- How: `/parse` flags rows matching existing DB rows or earlier rows in the same file;
  `/confirm` skips flagged rows by default unless the user explicitly keeps them.
- Trade-off: duplicate safety moves from the database to application logic. This is a
  deliberate deviation from the original unique-index requirement and will be documented in
  `DATABASE.md` in Phase 1.

## Local-only commands

```sh
npm run spike:import                      # parse the 3 fictional fixtures, print rows/warnings
npm test                                  # 47 tests in 12 files (Phase 4), fixtures only
npm run spike:real -- example/<file>.pdf  # print extracted lines to stdout; writes nothing
npm run import:check-real -- example/<file>.pdf
                                          # print ONLY aggregate counts + schema/reconciliation pass/fail
```

`spike:real` and `import:check-real` only accept paths inside a gitignored folder (`example/` or
`fixtures-real/`) and check the `%PDF-` magic bytes. `import:check-real` never prints file paths,
file names, passwords, error messages, Zod issue values, or row contents — only aggregate counts
and status/error codes. If a PDF needs a password, set `IMPORT_PDF_PASSWORD` (or
`SPIKE_PDF_PASSWORD`) in the shell only; the value is never printed or stored.

## Fixture policy

Every name, branch, merchant, account/card number and amount in
`apps/api/src/import/fixtures/fictionalStatements.ts` is invented. `example/` is gitignored
and is never used by tests or the demo. No real bank statement is committed anywhere.

## Phase 4 implementation (2026-11-27)

The spike pipeline is now behind three authenticated endpoints:

- `GET /api/imports/sample` returns a fictional one-page PDF byte-for-byte from memory;
  `apps/api/src/import/sampleStatement.ts` stores base64 generated from the fixture so
  `pdf-lib` stays a dev-only dependency.
- `POST /api/imports/parse` is multipart (`file`, `accountId`, optional `password`). It checks
  `%PDF-` magic bytes **and** a 10 MB `multer` memory limit, rejects anything else with 400,
  verifies the account belongs to the signed-in user, and extracts text with the password held
  only in function scope. A wrong password returns `400 PDF_PASSWORD_WRONG`, a missing password
  on a protected PDF returns `400 PDF_PASSWORD_REQUIRED`; neither echoes the password. The
  route is rate-limited to 5 requests / 15 minutes per IP because parsing is CPU-heavy.
  Nothing is written to disk.
- The parse response is validated with `parsedImportSchema`. Amounts and balances are decimal
  strings (`amount: "75000"`, `null` for a non-integer row). Each row carries `needsAttention`,
  `needsReview`, `possibleDuplicate` and `selected` (false for attention/duplicate rows).
  Keyword rules of the matching kind suggest `categoryId`; `TRSF E-BANKING` rows start with
  `needsReview = true` so the user can switch to TRANSFER and choose a destination.
  `warnings` includes balance reconciliation failures and non-integer balances;
  `unparsedCount` counts lines that could not be parsed.
- Duplicates are counted, not boolean existence: if the DB already has N rows with the same
  `(accountId, date, amount, normalizedDescription)` and the statement has M, only the first
  min(N, M) rows are flagged. A non-integer amount is never fingerprinted.
- `POST /api/imports/confirm` re-validates every row with `confirmRowSchema` (`amount > 0`),
  verifies the source/destination account and category ownership, re-counts duplicates against
  the DB using each row's `parsedExistingCount` baseline (so a legitimate 2nd identical same-day
  row is saved, while concurrent imports or an accidental double-submit of the exact same
  confirm payload are skipped), and inserts the selected rows (plus an optional `statementSummary`
  upsert for `SALDO AWAL`/`AKHIR` and `MUTASI CR/DB`) in one `prisma.$transaction`.
  Empty `rows` is a valid no-op (`{"created":0,"skipped":0}`), so re-importing the same statement
  twice is idempotent. A bad row anywhere in the batch fails before any row is inserted.

The review screen (`apps/web/src/pages/ImportsPage.tsx`) keeps the draft only in React state:
editing, row deletion, re-categorisation, type change and destination selection do not hit the
API until confirm. It says plainly that refreshing discards the draft. Warnings and
needs-attention rows are visible without relying on color; controls have labels/`aria-label`s
and the table scrolls horizontally on narrow screens.

## Known limitations

- `dd/mm` dates assume the period's year and month; December→January rollover is not handled.
- Scanned/image PDFs are unsupported (no text layer).
- Only one bank format is supported; other banks need another parser behind the interface.
- Reconciliation is informational, not a correctness gate.
- Phase 4 accepts the PDF password as an optional multipart field and holds it only in memory;
  the exact encrypted-file path is still verified only at the route boundary (see below).

## Adding an LLM/vision extractor later (not now)

`StatementExtractor` is the seam: a future `VisionStatementExtractor` could take a screenshot,
call a vision model, and return the same validated rows, so the review UI stays unchanged.

| Trade-off | Text parser (now) | Vision LLM (later) |
|---|---|---|
| Cost | free | per-image API cost |
| Accuracy | deterministic on one known layout | better on varied layouts, but can hallucinate amounts |
| Privacy | file never leaves the server | image sent to a third party; consent needed |
| Testing | exact fixtures | probabilistic; needs sampling and human review |

Do not build this until the MVP is deployed and real demand exists.
