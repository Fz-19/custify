#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Instale o Node.js em https://nodejs.org e tente de novo."; read -p "Enter para sair"; exit 1; fi
(sleep 1; open http://localhost:5173) &
node scripts/serve.mjs
