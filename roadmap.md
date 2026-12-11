# Forex AI recreation — roadmap

## Inventory (from https://forex-ai202.base44.app)
Public: / (landing, stats, features, why, FAQ, CTA), /login, /register, /forgot-password, /reset-password, /news (AI News Center: Live/Upcoming/History), /risk-calculator.
Signed-in (AppLayout: Home, Bots, Signals, Mentorship, News, Live AI, Account; admin: Admin, Broadcast, Predictions): /bots, /signals, /mentorship, /account-management, /live-predictions, /payment.
Admin: /admin (stats, Payment Proofs, Account Mgmt, Users), /signal-broadcast, /manual-prediction.
Entities: User, Order, Product (price overrides), AccountManagement, NewsEvent, Prediction, LivePrediction, SmartSignal.
Integrations: Google + email sign-in, ForexFactory calendar sync, AI prediction generation, signal emails, WhatsApp/Telegram links, QR payment codes.
Products: Starter/Pro/Elite Bot ($30/70/100), Starter/Pro/Elite VIP Signals ($15/30/50), Forex Mastery Mentorship ($50).
Payment methods: Airtel Money, Centenary Bank, Bybit USDT TRC20, BEP20, Bitcoin.

## Added (requested, not in original)
- Paper-trading bot engine: start/stop/pause/resume, SL/TP, risk limits, trade history, logs, notifications. Live broker: not configured.

## Tasks
- [ ] Design system + landing
- [ ] Auth (email + Google), profiles, roles
- [x] DB schema
- [x] Admin email = raygreenw925@gmail.com
- [ ] Member pages + payment flow
- [ ] News/Live AI with calendar sync + AI predictions
- [ ] Admin pages
- [ ] Bot engine + market data
- [ ] Tests + browser checks
