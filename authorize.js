const fs = require('fs').promises;
const path = require('path');
const {authenticate} = require('@google-cloud/local-auth');
const {google} = require('googleapis');

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const TOKEN_PATH = path.join(__dirname, 'token.json');
const CREDENTIALS_PATH = path.join(__dirname, 'credentials.json');

async function authorize() {
  const client = await authenticate({
    scopes: SCOPES,
    keyfilePath: CREDENTIALS_PATH,
  });
  if (client.credentials) {
    await fs.writeFile(TOKEN_PATH, JSON.stringify(client.credentials));
    console.log('Token saved to', TOKEN_PATH);
  }
  return client;
}

authorize().then(() => console.log("Authorization successful!")).catch(console.error);
