# App shell override — Fintrack

_Overrides `MASTER.md` for all web screens (owner direction, 2026-11-26)._

- **Typography:** the generated Caveat + Quicksand pairing is rejected. Use the
  readable system sans stack in `apps/web/src/styles.css`. Finance UI needs
  legibility, not a handwritten voice.
- **Color:** use **one** accent (`#1d4ed8`) on a light canvas (`#f8fafc`).
  The generated dark background and second green accent are rejected.
- **Income vs expense:** never color-coded. Both use the same ink color; the
  `Amount` component always shows a sign (`+` / `−`) and a visible label
  (`Pemasukan` / `Pengeluaran` / `Transfer`).
- **Numbers:** `tabular-nums` and right alignment on every amount.
- Keep from MASTER: Minimalism/Swiss style, spacious density, 4.5:1 contrast,
  visible focus, reduced-motion support, 375/768/1024/1440 breakpoints,
  no emoji icons.
