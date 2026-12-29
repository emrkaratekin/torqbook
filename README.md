<div align="center">

<img src="public/favicon.svg" width="72" alt="">

# Torqbook

**Repair shop management for cars and motorcycles, built around an interactive 3D vehicle.**

[**Open the live demo**](https://emrkaratekin.github.io/torqbook/) &nbsp;·&nbsp; [Download for Windows](https://github.com/emrkaratekin/torqbook/releases/latest) &nbsp;·&nbsp; [How it is built](#how-it-is-built)

[![CI](https://github.com/emrkaratekin/torqbook/actions/workflows/ci.yml/badge.svg)](https://github.com/emrkaratekin/torqbook/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![React](https://img.shields.io/badge/React-19-149eca)
![three.js](https://img.shields.io/badge/three.js-WebGL-0b2a33)
![Electron](https://img.shields.io/badge/Electron-Windows-47848f)
![Licence](https://img.shields.io/badge/licence-PolyForm%20Strict-d9431a)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.webp">
  <img src="docs/dashboard.webp" alt="Torqbook dashboard with three needle gauges for bay load, monthly takings and paid bills">
</picture>

</div>

A small repair shop often runs on a paper notebook. Torqbook replaces it with one screen: click the part of the vehicle you worked on, choose the job, and the price, the stock and the service history follow.

It runs in the browser and as a Windows app. There is no account and no server, and the shop's records stay on its own computer.

The demo opens with an invented garage, so you can try everything straight away.

## What makes it different

### The vehicle shows its own wear

Every replaced part starts a wear forecast. Torqbook estimates today's odometer from past visits, compares it with typical service intervals, and paints the 3D vehicle green, amber or red.

![A motorcycle whose engine is red because its oil change is due, next to the wear forecast](docs/wear.webp)

### Parts leave the shelf when the job is saved

For the mechanic who also sells the parts. Pick a stocked part on a job and Torqbook fills in the price with your margin, takes it off the shelf and warns you at the reorder point. Remove it from the job and it goes back.

![Parts stock with level bars, reorder marks and suggested order quantities](docs/parts.webp)

### The job clock turns minutes into labour

Start the clock when you pick up the spanner. When you stop, one click books the time at your hourly rate. It keeps counting if you close the app.

![A job card with a scooter in 3D and a running job clock](docs/job.webp)

### It remembers what you usually charge

When you add a job you have done before, Torqbook shows your usual price, so the same work does not cost something different every week.

## Everything else

- **Jobs:** waiting, in progress, ready and handed over, with photos, part payments and a printable receipt
- **Vehicles:** numbered visits, so a bike that returns a month later has two clear entries
- **3D models:** saloon, hatchback, SUV, van, motorcycle and scooter, with a mechanical and a body view
- **Catalogue:** 94 car makes and 61 motorcycle makes, with an A to Z picker
- **Customers:** balances, contact details and Excel export
- **Reminders:** service and inspection dates, with a ready message for WhatsApp, SMS or email
- **Languages:** English, German, Polish, Russian and Turkish, including the plural rules of each
- **Also:** light and dark themes, phone layout, keyboard support

## Data and privacy

| | Browser | Windows app |
|---|---|---|
| Stored in | this browser (IndexedDB) | `Documents\Torqbook` |
| Backups | one downloaded file | one file, plus automatic daily copies |
| Works offline | after the page has loaded | always |

One backup file holds the whole shop, photos included. It opens in both versions, so moving to a new computer means moving one file.

The records are not encrypted. Anyone who can use the computer can read them.

## How it is built

```mermaid
flowchart LR
  UI["React screens"] --> Core["Core: rules and selectors<br>pure TypeScript"]
  UI --> Stage["three.js stage"]
  Core --> Port["Storage interface"]
  Port --> Web["Browser<br>IndexedDB"]
  Port --> Desk["Electron<br>JSON files and daily backups"]
```

- **One set of rules.** `src/core` holds every business rule as pure functions. The browser and the desktop process run the same code, so stock and payments cannot behave differently between them.
- **Safe with two tabs open.** Writes go through a Web Lock and the other tabs update at once.
- **Own 3D models.** The vehicles are generated geometry, quantised into small binary files. Each part belongs to a clickable zone.
- **Careful desktop shell.** Context isolation and the sandbox are on, the page has no Node access, and it loads from a private protocol.
- **Tests** cover the rules, all five languages and the desktop store.

```
src/core       rules, selectors, wear forecast, catalogues
src/three      3D stage, model loading, lighting
src/screens    one file per screen
src/storage    browser and desktop storage
src/i18n       five languages
electron       desktop app and installer script
```

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev        # browser version with live reload
npm run desktop    # desktop app
npm test           # tests
npm run package    # Windows installer, needs NSIS (makensis) on the PATH
```

## Good to know

- The wear forecast uses typical intervals. It is a guide and does not replace the manufacturer's schedule.
- The receipt is for information. It is not a tax invoice.
- The Windows installer is not code signed, so SmartScreen may ask you to confirm it.

## Licence

Copyright © 2026 [Emir Karatekin](https://github.com/emrkaratekin).

The source is public so you can read it, learn from it and try it. It is **not** open source. The [PolyForm Strict licence](LICENSE) allows noncommercial use, and does not allow redistribution, modified versions or commercial use. To use Torqbook in a business, please [contact me](https://emirkaratekin.pl).

Third-party work is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
