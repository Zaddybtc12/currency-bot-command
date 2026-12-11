# Forex AI recreation — implementation status

## Reference inventory
Reference: https://forex-ai202.base44.app

Public routes: landing, login, registration, password recovery, news calendar and risk calculator.
Signed-in routes: home, bots, signals, mentorship, account management, live AI predictions, payment and notifications.
Admin routes: admin review, signal broadcast and manual predictions.

Products: Starter/Pro/Elite Bot ($30/$70/$100), Starter/Pro/Elite VIP Signals ($15/$30/$50), Forex Mastery Mentorship ($50).

## Implemented
- [x] Landing page and email authentication / password recovery.
- [x] Profile and role-aware navigation.
- [x] Product catalog, admin price editing and manual crypto payment submission.
- [x] Admin review of payment orders and account-management requests.
- [x] Signal broadcast with subscriber notifications.
- [x] Manual prediction publishing and live AI prediction interface.
- [x] ForexFactory high-impact USD calendar sync.
- [x] User notification inbox.
- [x] Forex position-size and risk calculator.
- [x] Paper-trading bots with start/stop/pause/resume, SL/TP, daily loss limits, logs and trade history.
- [x] Duplicate tick / trade-close protection and server-side input checks.
- [x] GitHub Actions build and unit-test workflow.
- [x] Unit tests for core market calculations.

## Not yet complete / external requirements
- [ ] Exact visual and workflow comparison against every page of the original Base44 site; the reference site was not accessible to the automated review.
- [ ] Admin user-management and full platform analytics.
- [ ] Scheduled background execution for bots. The protected engine endpoint exists, but no scheduler has been configured.
- [ ] Live broker execution. Bots remain paper-only until a broker integration is configured, secured and tested.
- [ ] End-to-end browser testing of authentication, payments, admin approvals and bot controls.
- [ ] Configure and verify Lovable AI gateway credits for AI prediction generation.
- [ ] Update the live database policy on `public.predictions`: the current SELECT policy still permits anonymous reads. The intended policy is authenticated-user read access only. Apply this through Lovable's database/schema workflow, not by editing migration files.
- [ ] Review legacy `account_requests.mt5_investor_password` storage. The current form no longer collects or stores passwords, and the admin list does not fetch that column; legacy values, if any, still require a secure database cleanup.

## Safety notes
- Paper trades and P/L are simulations, not broker executions or real account profits.
- Verify blockchain payments independently before approving an order.
- Never collect a customer's MT5 master password or broker authentication codes.
