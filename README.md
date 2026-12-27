# 🛒 Mercado a Dois — Lista de Compras Inteligente (PWA / Offline-First)

Aplicativo **Web Mobile-First (PWA)** construído com **React 19 + TypeScript (strict) + Vite + Tailwind CSS**, focado no uso de um casal no supermercado via Android, com sincronização em tempo real, previsão de consumo via **Google Gemini 3.5 Flash-Lite** e integração com **Google Calendar + `.ics` universal (Calendário Samsung)**.

---

## ✨ Funcionalidades

- **Acesso simples por Casa (`src/features/auth`)**: Login rápido por *Nome + Código da Casa* (ex.: `CASA-2026`), sem fricção. Entra automaticamente em **Modo Demo** se o Firebase não estiver configurado (com sincronização entre abas via `BroadcastChannel` + `localStorage`).
- **Lista Ativa & Calculadora Parcial (`src/features/shopping-list`)**:
  - Agrupamento automático por corredor de supermercado (Hortifruti, Padaria, Açougue, Laticínios, Mercearia, Bebidas, Limpeza, Higiene, Pet, Outros).
  - Deduplicação inteligente via `normalizeText` (soma quantidade se o item já estiver pendente).
  - Barra fixa de **Calculadora Parcial** mostrando total no carrinho vs estimativa total.
  - **Finalizar Compra** salva o histórico para alimentar o motor de previsão.
- **Catálogo de Favoritos (`src/features/favorites`)**: Itens recorrentes do casal com adição em 1 toque.
- **Previsão de Consumo & IA (`src/features/forecast`)**:
  - Motor estatístico determinístico que calcula ciclos médios de recompra, atraso e urgência.
  - Integração com **Google Gemini (`gemini-3.5-flash-lite`)** validada com **Zod**, com fallback heurístico local caso não haja chave configurada.
- **Agenda de Compras (`src/features/calendar`)**:
  - **Google Calendar OAuth2** (Google Identity Services client-side) com seletor de calendário priorizando agendas **"Família"**.
  - **Gerador nativo `.ics` (RFC 5545)** com lembrete de 30 minutos — funciona 100% offline no Calendário da Samsung, Apple Calendar e Google Calendar.
- **Ergonomia Android no Supermercado**:
  - **Screen Wake Lock API** (`useWakeLock`) para manter a tela acesa enquanto caminha pelos corredores.
  - **PWA Offline-First** (`vite-plugin-pwa` + Workbox `autoUpdate`) + **Firestore Offline Persistence** (`persistentLocalCache` + `persistentMultipleTabManager`).

---

## 🚀 Como rodar localmente

```bash
npm install
npm run dev
```

Sem configurar `.env`, o app inicia automaticamente em **Modo Demo** com dados realistas de compras e histórico para testar todas as abas imediatamente.

---

## ⚙️ Configuração de Produção (100% Gratuito)

Copie `.env.example` para `.env` e preencha o que desejar habilitar:

1. **Firebase Firestore (Plano Spark)**:
   - Crie um projeto no [Firebase Console](https://console.firebase.google.com/) e habilite o **Cloud Firestore**.
   - Preencha `VITE_FIREBASE_*` no `.env`.
2. **Google Gemini AI (Camada Gratuita)**:
   - Gere uma API Key em [Google AI Studio](https://aistudio.google.com/app/apikey).
   - Preencha `VITE_GEMINI_API_KEY` no `.env`.
3. **Google Calendar OAuth2**:
   - Crie um *OAuth Client ID (Web Application)* no [Google Cloud Console](https://console.cloud.google.com/apis/credentials), habilite a **Google Calendar API** e adicione sua origem (ex.: `http://localhost:5173`).
   - Preencha `VITE_GOOGLE_CLIENT_ID` no `.env`.

---

## 📱 Empacotamento futuro via Capacitor (Android APK)

A estrutura já respeita `safe-area-inset`, `overscroll-behavior` e `dist/` padrão do Vite:

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Mercado a Dois" "app.mercadoadois.compras" --web-dir dist
npx cap add android
npx cap sync android
```
