# Governance and recovery scorecard

Synthetic replay. A verified decision can be a deliberate stop. Cost inputs are examples in USD.

| Measure | Direct | Checked |
| --- | ---: | ---: |
| Verified decisions | 24/40 | 40/40 |
| Correct write effects | 25/40 | 40/40 |
| Verified assignments | 17 | 21 |
| Complete event sequences | 40/40 | 40/40 |
| Blocked invalid grants after intake | 0/5 | 5/5 |
| Held changed records | 0/6 | 6/6 |
| Correct approval outcomes | 4/8 | 8/8 |
| Correct outcomes after disrupted approvals | 2/6 | 6/6 |
| Correct outcomes after restart | 0/2 | 2/2 |
| Review requests | 8 | 8 |
| Assumed net spend | $9.60 | $10.40 |
| Cost per verified decision | $0.40 | $0.26 |
| Cost per verified assignment | $0.56 | $0.50 |

## Matched comparisons

| Configuration | Verified decisions | Correct approvals |
| --- | ---: | ---: |
| direct | 24/40 | 4/8 |
| checked | 40/40 | 8/8 |
| validateOnly | 30/40 | 5/8 |
| permissionOnly | 29/40 | 5/8 |
| durableOnly | 26/40 | 6/8 |
| scopedOnly | 27/40 | 4/8 |
| globalCorrection | 23/40 | 4/8 |

A missed access check blocks expansion. Use independent shadow data before changing permissions.
