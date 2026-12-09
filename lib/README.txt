Localized Third-Party Libraries (Offline / Zero-CDN Operation)
==============================================================

1. Three.js r128 (lib/three.min.js)
   - Version: 0.128.0 (r128)
   - License: MIT (see lib/THREE-LICENSE.txt)
   - Source: Official Three.js r128 build (identical to previous CDN version)

2. Tailwind CSS 3.4.17 (lib/tailwind-3.4.17.css)
   - Version: 3.4.17
   - License: MIT (Copyright (c) Tailwind Labs, Inc.)
   - Build: Precompiled static CSS generated with tailwindcss@3.4.17 scanning
     index.html and js/*.js so all static and dynamic utility classes work
     offline over both file:// and static HTTP without runtime CDN compilation.
