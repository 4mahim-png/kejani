FROM node:22-alpine
WORKDIR /app
COPY dist ./dist
ENV PORT=3000 TRUST_PROXY=1 DATA_FILE=/tmp/rooms.json
EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
