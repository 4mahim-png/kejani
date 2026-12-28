#!/bin/sh
# Rebuild dist/ from source (needs: npm install)
set -e
cd "$(dirname "$0")"
ESB=${ESBUILD:-./node_modules/.bin/esbuild}
mkdir -p dist/public
$ESB client/App.tsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=dist/public/app.js --legal-comments=eof
$ESB server/index.ts --bundle --platform=node --target=node18 --external:bufferutil --external:utf-8-validate --outfile=dist/server.js --legal-comments=eof
cp client/index.html client/style.css dist/public/
