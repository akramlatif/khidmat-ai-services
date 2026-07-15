# Khidmat (خدمت) - AI-Powered Home Services App 🛠️

Khidmat is a modern, AI-orchestrated home services application built with React Native and Expo. It reimagines the booking experience by replacing complex forms with an intelligent, conversational interface powered by specialized AI agents.

## 📸 Screenshots

<div align="center">
  <img src="./assets/home_screen.png" alt="Khidmat Home Screen" width="300" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./assets/booking_screen.png" alt="Khidmat Booking Screen" width="300" />
</div>

## 🤖 The AI Agents

Khidmat uses a multi-agent orchestration pipeline to assist users:

- **FAHAM (The Parser):** Extracts intent, service type, location, and urgency from natural language (English, Urdu, or Roman Urdu).
- **DHOOND (The Discoverer):** Scans the provider network, filters by location, and builds a shortlist of available technicians.
- **BHAROSA (The Trust Scorer):** Analyzes provider reliability, community vouches, and completion rates (instead of just relying on star ratings).
- **MOL-BHAAV (The Negotiator):** Automatically negotiates with providers to ensure you get a fair price within market rates.
- **BOOK (The Executor):** Secures the time slot and finalizes the digital receipt.
- **YAAD-DAHANI (The Follow-up):** Schedules reminders and tracks service completion.

## ✨ Features

- **Conversational UI:** Just type or say what you need (e.g., "I need a plumber tomorrow").
- **Interactive Deal Making:** Review agent recommendations, manually pick a provider, or let the AI choose the best one.
- **Auto-Negotiation:** Never overpay. The app negotiates on your behalf before finalizing the booking.
- **Cross-Platform:** Beautiful, responsive UI that works on iOS, Android, and Web.

## 🚀 Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the Expo development server:
   ```bash
   npm run start
   ```
   Or to run on web specifically:
   ```bash
   npm run web
   ```

## 🛠️ Tech Stack
- **Framework:** React Native / Expo Router
- **Animations:** React Native Reanimated 
- **Language:** Typescript 
