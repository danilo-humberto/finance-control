FROM node:22.23.1-alpine

RUN npm install -g firebase-tools@14

WORKDIR /emulator

COPY firebase.json ./firebase.json

EXPOSE 9099

CMD ["firebase", "emulators:start", "--only", "auth", "--project", "demo-finance-control", "--import=/emulator/data", "--export-on-exit=/emulator/data"]
