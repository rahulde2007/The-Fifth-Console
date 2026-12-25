<div align="center">

<img src="public/ps5-icon.png" alt="The Fifth Console logo" width="128" height="128" />

# The Fifth Console

**An interactive 3D showcase of a DualSense controller, built with Three.js and Vite.**

*Scroll through liquid visuals, haptic-style demos, and a playable match, all in the browser.*

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=three.js&logoColor=white)](https://threejs.org)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?logo=javascript&logoColor=222)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Deploy](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com)
[![License](https://img.shields.io/badge/License-see%20LICENSE-lightgrey)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/rahulde2007/The-Fifth-Console?style=social)](https://github.com/rahulde2007/The-Fifth-Console.git)

[Live Demo](https://your-project.vercel.app) · [Report Bug](https://github.com/rahulde2007/The-Fifth-Console/issues) · [Request Feature](https://github.com/rahulde2007/The-Fifth-Console/issues)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Available Scripts](#available-scripts)
- [Project Structure](#project-structure)
- [Deployment](#deployment)
- [Credits](#credits)
- [Disclaimer](#disclaimer)
- [License](#license)
- [Author](#author)

---

## Overview

The Fifth Console is a single-page, scroll-driven showcase. A 3D DualSense controller sits at the centre of the experience, and each section reveals a different part of the device through liquid transitions, animated sections, and small interactive demos.

## Features

- **3D DualSense controller** rendered with Three.js, with a scroll-linked transformation.
- **Liquid visual effects** for section transitions.
- **Interactive demos** covering adaptive triggers, touchpad, motion sensing, and microphone input.
- **Playable football match** on desktop, with a video experience on mobile.
- **Responsive layout** with separate desktop and mobile behaviour.
- **Accessible markup** with ARIA labels and real text alongside the canvas.

## Tech Stack

| Layer | Technology |
|---|---|
| Build tool | Vite |
| 3D rendering | Three.js |
| Language | Vanilla JavaScript, HTML, CSS |
| Hosting | Vercel |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) **20.19+** or **22.12+** (required by Vite 8)
- npm (comes with Node.js)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/rahulde2007/The-Fifth-Console.git

# 2. Move into the project folder
cd The-Fifth-Console

# 3. Install dependencies
npm install

# 4. Start the development server
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the local development server |
| `npm run build` | Build the production site into `dist/` |
| `npm run preview` | Preview the production build locally |

## Project Structure

```
the-fifth-console/
├── index.html        # Page markup and social links
├── public/           # Static assets (3D models, images)
├── src/              # Application source code
│   ├── main.js       # Entry point and startup
│   ├── controller.js # DualSense controller scene
│   ├── match.js      # Interactive match section
│   ├── title.js      # Canvas title glyphs
│   └── ...
├── tools/            # Model generation scripts
├── vercel.json       # Vercel deployment settings
└── package.json
```

## Deployment

This project is set up for [Vercel](https://vercel.com).

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Vercel detects Vite automatically. Confirm these settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**.

## Credits

- **Original project:** The base showcase was created by **Binit Barui**.
- **3D character model:** Microsoft Rocketbox, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `public/shelf/CREDITS.txt` for details.

## Disclaimer

This is an **unofficial fan project** and is not affiliated with, endorsed by, or sponsored by Sony Interactive Entertainment. PlayStation and DualSense are trademarks of Sony Interactive Entertainment.

## License

This project is licensed under the MIT License in the [LICENSE](LICENSE) file. Third-party assets remain subject to their own licenses, as listed above and in their respective license files.

## Author

<p align="center"><strong>RAHUL DE</strong></p>

<p align="center"><strong>Created with ❤️ by RAHUL DE</strong></p>

</div>