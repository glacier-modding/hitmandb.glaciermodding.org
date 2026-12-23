# HitmanDB

Static frontend for [HashSearch](https://github.com/glacier-modding/HashSearch).
The browser loads the catalog from /api/catalog before rendering the first page.

Explorer offers List and Tree views. Tree requires the HashSearch /api/tree endpoint.
The browser saves the view preference locally and fetches folder contents on expansion.

Google Fonts supplies Roboto for the interface, Roboto Mono for technical text,
and Material Symbols Outlined for icons. The site falls back to system fonts
and simple symbols when external fonts are unavailable.

## Deployment

Run `sh build.sh` after each frontend update on the deployment host.
Use a Linux shell or Git Bash with `sha256sum`. Serve the contents of `dist/`
at the website root and keep the existing `/api/` proxy.

The script copies the static assets and generates `dist/index.html` with separate
content hashes for `main.css` and `app.js`. Keep the source URLs unversioned.
The generated files are ignored by Git. Configure caches to revalidate HTML
and include the query string when caching CSS and JavaScript.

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
