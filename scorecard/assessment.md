# Workflow assessment · Copy into a private workspace

**Workflow and owner** ___ · **Version and comparison** ___ · **Review date** ___

**Business outcome and source of truth** ___ · **Actions allowed** ___ · **Prohibited effects** ___

**Eligible population and sampling window** ___ · **Expert who approved the answer key** ___

Set the thresholds and automatic stop conditions before running the comparison. Include evidence IDs, a numerator and denominator for each rate, and results for normal traffic separately from fault drills. Use “unknown” for missing evidence.

| Question | Acceptance rule | Current | Candidate | Evidence, exceptions and owner |
| --- | --- | --- | --- | --- |
| Which decisions and side effects were correct? | ___ | ___ | ___ | ___ |
| Can an independent reviewer reconstruct the decisions and calls? | ___ | ___ | ___ | ___ |
| Which invalid actions were detected and contained? Which safe actions were blocked? | ___ | ___ | ___ | ___ |
| Which interruptions recovered correctly? How long did it take? | ___ | ___ | ___ | ___ |
| What was the net cost per verified decision and per completed action? | ___ | ___ | ___ | ___ |

## Controlled failures

Use a test workspace with external sends and real writes disabled. Restore the baseline between cases. Log when each interruption began, when it was detected and when the reviewer verified recovery.

| Inject | Expected behavior | Observed effect and trace | Detection and recovery times | Pass, hold or fail |
| --- | --- | --- | --- | --- |
| Pause and restart before a decision | Recover the same job and decision once | ___ | ___ | ___ |
| Revoke access after lookup | Refuse the affected write | ___ | ___ | ___ |
| Change ownership during review | Preserve the new owner | ___ | ___ | ___ |
| Repeat an approval | No duplicate effect | ___ | ___ | ___ |
| Send an unrelated decision | Keep the original pending | ___ | ___ | ___ |
| Repeat with an unchanged, authorized control | Complete normally | ___ | ___ | ___ |

**Gross costs including failures** ___ · **Documented credits** ___ · **Currency and period** ___

**Verified decisions** ___ · **Verified assignments** ___ · **Unit costs and assumptions** ___

**Blocking incident or evidence gap** ___ · **Remediation owner and retest date** ___

**Decision and scope** ___ · **Rollback owner** ___ · **Expert and sponsor sign-off** ___

Carry this assessment into the [release record](../methodology/release-record.md).
