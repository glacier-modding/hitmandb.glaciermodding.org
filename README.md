# HitmanDB

Static frontend for [HashSearch](https://github.com/glacier-modding/HashSearch).
Publish index.html, main.css, app.js, favicon.ico and social-preview.png at the website root. No build step
is required. The browser loads the catalog from /api/catalog before rendering the first page.

Explorer offers List and Tree views. Tree requires the HashSearch /api/tree endpoint.
The browser saves the view preference locally and fetches folder contents on expansion.

Google Fonts supplies Roboto for the interface, Roboto Mono for technical text,
and Material Symbols Outlined for icons. The site falls back to system fonts
and simple symbols when external fonts are unavailable.

## Routing

Serve /api/ through an HTTP reverse proxy to the HashSearch container.
Keep the full path and query string. The site uses same-origin requests.
The old FastCGI POST /search endpoint cannot serve this frontend.

Example for Nginx with the backend mapped to localhost port 8047:

    location /api/ {
        proxy_pass http://127.0.0.1:8047;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
