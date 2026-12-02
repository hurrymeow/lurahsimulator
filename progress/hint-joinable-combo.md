# Hint skips a combo that cannot close

- `easiestCombo` no longer names a combo whose pieces all stand but can never meet (no free tile for a piece that would close the set). Before, the hint could name one for 600 weeks (hint seed 6).
- The hint reader reaches RT 3★ at a median 79 to 80 weeks instead of 98 on seeds 1 to 6; all six reach Kel3.
- The hint bot now weighs event cards (`event: 'value'`).
- Test: `tests/nextstep.test.ts`. Numbers: `decisions/hint-joinable-combo.md`.
