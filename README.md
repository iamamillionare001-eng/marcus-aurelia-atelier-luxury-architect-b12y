# Aurelia Atelier – Luxury Architectural Visualization &amp; Spatial Design Studio

A **single‑page, client‑ready** website that showcases a high‑end architectural visualization studio.  
It features:

- **Full‑viewport interactive 3D pavilion** built with Three.js (brutalist concrete &amp; brass, golden‑hour rim lighting, dust particles, mouse‑parallax, scroll‑reactive rotation/zoom).  
- **Glassmorphic sticky navigation** with smooth scroll and responsive hamburger menu.  
- **Hero section** with live lighting mode switches (Golden Hour, Twilight, Studio Daylight).  
- **Project showcase grid** with 3D‑tilt cards and a modal viewer.  
- **Services breakdown** and a **consultation booking form** with instant validation.  
- **Procedural UI chimes** (Web Audio API) for hover/click feedback.  
- Elegant warm alabaster, charcoal slate, and brushed champagne‑gold palette, using **Playfair Display** for headings and **Inter** for body text.

## Project Structure

```
/
├─ index.html      # Markup, navigation, sections, and script includes
├─ style.css       # All visual styling, glassmorphism, responsive layout
├─ app.js          # (Not included) – Three.js scene, UI interactions, form validation, audio
├─ README.md
└─ vercel.json     # Vercel configuration (clean URLs)
```

## Getting Started

1. **Clone the repository**

```bash
git clone https://github.com/your-username/aurelia-atelier.git
cd aurelia-atelier
```

2. **Install a local static server (optional)**

```bash
npm i -g serve
serve .
```

3. **Open `index.html` in a modern browser** – the site works without a build step.  
   The Three.js scene is loaded from the CDN, and `app.js` (to be added) will initialise the 3D pavilion and UI logic.

## Deployment (Vercel)

The project is Vercel‑ready out of the box.

```bash
# If you have the Vercel CLI installed
vercel
```

Vercel will read `vercel.json` and enable clean URLs (`/about` instead of `/about.html`).

## Customisation

- **Colors & Typography** – edit the CSS variables in `style.css`.  
- **3D Pavilion** – modify `app.js` to change geometry, materials, or lighting presets.  
- **Project Cards** – replace placeholder images and titles in `index.html`.  
- **Audio** – add your own chime files and reference them in `app.js`.

## License

MIT – feel free to adapt, extend, and commercialise.

---

*Built with love by M.A.R.C.U.S. – Principal Web, UI, and Interactive Experience Architect.*