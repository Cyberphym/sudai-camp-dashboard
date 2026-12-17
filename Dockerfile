FROM node:22-alpine
WORKDIR /app
COPY package.json server.js game.js zones.js quizcomp.js quizbank.csv spellbee.js spellbank.csv ./
COPY public ./public
COPY quiz ./quiz
# The data file lives in /data. Mount a persistent volume there (Railway: add a volume at /data;
# docker run: -v camp-data:/data). No VOLUME line: some hosts, Railway included, refuse to build with one.
ENV PORT=8080 DATA_FILE=/data/camp-data.json
EXPOSE 8080
CMD ["node", "server.js"]
