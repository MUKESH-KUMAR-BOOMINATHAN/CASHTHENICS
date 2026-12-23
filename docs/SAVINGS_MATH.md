# Salary-cycle savings correction

A target is a plan. A contribution records money set aside. The budget reserves the larger of the target and positive net contributions across all goals this cycle. Additional savings cannot exceed salary minus fixed costs, logged expenses and that cycle's already allocated money. Withdrawals remain possible up to the goal balance. Real expenses can still leave a deficit.

Monthly and annual Wrapped compare spending with the available plan even at zero or below. The calculation uses the profile salary as the cycle's assumed income. It cannot verify bank balances.

Local checks on main passed with 63 backend tests and 18 frontend tests plus the PWA build. The two savings tests were rerun after exposing the reserved amount. PostgreSQL concurrency and device UX were not exercised.
