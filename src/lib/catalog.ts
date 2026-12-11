// Product catalog, contacts and payment methods copied from the original Forex AI site.
export type ProductType = "bot" | "signal" | "mentorship";
export type Accent = "primary" | "accent" | "violet";
export interface Product {
  id: string;
  type: ProductType;
  name: string;
  tagline: string;
  price: number;
  durationMonths?: number;
  accent: Accent;
  popular?: boolean;
  features: string[];
}

export const BOTS: Product[] = [
  { id: "starter-bot", type: "bot", name: "Starter Bot", tagline: "Begin your automated trading journey", price: 30, durationMonths: 1, accent: "primary",
    features: ["1 automated trading bot", "XAU/USD & EUR/USD pairs", "Basic risk management", "Email support", "Monthly performance reports"] },
  { id: "pro-bot", type: "bot", name: "Pro Bot", tagline: "Advanced automation for serious traders", price: 70, durationMonths: 4, accent: "accent", popular: true,
    features: ["3 automated trading bots", "All major forex pairs + XAU/USD", "Advanced risk management", "Priority WhatsApp support", "Real-time performance dashboard", "Weekly strategy optimization"] },
  { id: "elite-bot", type: "bot", name: "Elite Bot", tagline: "The ultimate AI trading machine", price: 100, durationMonths: 12, accent: "violet",
    features: ["5 premium trading bots", "All forex pairs, metals & indices", "AI-powered adaptive risk management", "24/7 dedicated support", "Live performance dashboard", "Daily strategy optimization", "VIP signals included"] },
];

export const SIGNALS: Product[] = [
  { id: "starter-signals", type: "signal", name: "Starter Signals", tagline: "Daily signals to guide your trades", price: 15, durationMonths: 1, accent: "primary",
    features: ["3-5 signals per day", "Major forex pairs", "Entry, SL & TP levels", "Telegram channel access", "Basic market analysis"] },
  { id: "pro-signals", type: "signal", name: "Pro Signals", tagline: "Professional-grade trading signals", price: 30, durationMonths: 4, accent: "accent", popular: true,
    features: ["8-12 signals per day", "All major & minor forex pairs", "Entry, SL, TP1 & TP2 levels", "Premium Telegram channel", "Detailed market analysis", "Live signal notifications"] },
  { id: "elite-vip-signals", type: "signal", name: "Elite VIP Signals", tagline: "Exclusive VIP signal experience", price: 50, durationMonths: 12, accent: "violet",
    features: ["Unlimited VIP signals", "All forex pairs, metals & indices", "Full trade setup with multi-TP", "Private VIP Telegram channel", "1-on-1 signal consultation", "Live market commentary", "AI-powered confluence analysis"] },
];

export const MENTORSHIP: Product = {
  id: "forex-mastery-mentorship", type: "mentorship", name: "Forex Mastery Mentorship", tagline: "From beginner to funded trader", price: 50, accent: "violet",
  features: ["Complete Forex course", "Beginner to advanced lessons", "1-on-1 guidance with Forex AI", "Lifetime course access", "Personalized trading plan", "Risk management mastery", "Trading psychology coaching"],
};

export const ALL_PRODUCTS = [...BOTS, ...SIGNALS, MENTORSHIP];
export const findProduct = (id: string) => ALL_PRODUCTS.find((p) => p.id === id);

export const CONTACT = {
  whatsapp: "+256765560729",
  email: "nobleai90@gmail.com",
  telegram: "https://t.me/forexaicommunity2027",
  instagram: "https://www.instagram.com/financialelevationacademy",
  whatsappLink: "https://wa.me/256765560729",
};

export function whatsappProofLink(productName: string, price: number) {
  const text = `Hello Forex AI, I want to buy ${productName} ($${price}). I have made the payment. Here is my payment proof:`;
  return `https://wa.me/${CONTACT.whatsapp.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

export interface PaymentMethod {
  id: string; label: string; short: string; kind: string; fieldLabel: string; display: string;
  copyValue: string; copyLabel: string; qr: string; qrHint: string; network?: string; warning?: string;
}
export const PAYMENT_METHODS: PaymentMethod[] = [
  { id: "airtel", label: "Airtel Money", short: "Airtel Money", kind: "Mobile Money", fieldLabel: "Name / Number", display: "Jovan — 0731264482", copyValue: "0731264482", copyLabel: "Copy number", qr: "0731264482", qrHint: "Scan to pay with any mobile money app" },
  { id: "bank", label: "Centenary Bank", short: "Centenary Bank", kind: "Bank Transfer", fieldLabel: "Account / Name", display: "3204942758 — Jovan", copyValue: "3204942758", copyLabel: "Copy account", qr: "3204942758", qrHint: "Scan to pay to this account" },
  { id: "usdt", label: "Bybit USDT (TRC20)", short: "Bybit USDT", kind: "Crypto — TRON", fieldLabel: "Wallet Address", display: "TXZpWGGHp5NUihvgrHiVv2iJy2VrR1uKuK", copyValue: "TXZpWGGHp5NUihvgrHiVv2iJy2VrR1uKuK", copyLabel: "Copy address", qr: "TXZpWGGHp5NUihvgrHiVv2iJy2VrR1uKuK", qrHint: "Scan to pay with any TRC20 (TRON) compatible wallet", network: "TRC20 (TRON)", warning: "Send only USDT on the TRC20 network. Sending other coins or networks may result in loss of funds." },
  { id: "bep20", label: "BEP20 (BNB Smart Chain)", short: "BEP20", kind: "Crypto — BNB Smart Chain", fieldLabel: "Wallet Address", display: "0x7e7b25387ce5859c722f2e59c7f8159dd7c652cf", copyValue: "0x7e7b25387ce5859c722f2e59c7f8159dd7c652cf", copyLabel: "Copy address", qr: "0x7e7b25387ce5859c722f2e59c7f8159dd7c652cf", qrHint: "Scan to pay with any BEP20 / BNB Smart Chain compatible wallet", network: "BEP20 / BNB Smart Chain", warning: "Send only assets on the BEP20 / BNB Smart Chain network. Sending funds on another network may result in loss of funds." },
  { id: "btc", label: "Bitcoin (BTC)", short: "Bitcoin", kind: "Crypto — Bitcoin", fieldLabel: "Wallet Address", display: "1Cky1RLvaXW7YX9MJztbw9Qct3yKURKtS1", copyValue: "1Cky1RLvaXW7YX9MJztbw9Qct3yKURKtS1", copyLabel: "Copy address", qr: "bitcoin:1Cky1RLvaXW7YX9MJztbw9Qct3yKURKtS1", qrHint: "Scan with any Bitcoin wallet to pay", network: "Bitcoin (BTC)", warning: "Send only BTC on the Bitcoin network. Sending other coins or networks may result in loss of funds." },
];
