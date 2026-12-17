#!/usr/bin/env node
// One-off import of the real medicine list (with pack photos) into PocketBase.
//
//   node scripts/import-medicines.mjs https://your-pocketbase.example.com [path/to/medicines-import.json]
//
// The data file holds private health details, so it is kept OUTSIDE the repo
// (default: a private folder outside the repo).
//
// Asks for a PocketBase superuser email and password (not stored anywhere).
// Skips any medicine whose item_key already exists, so it is safe to run twice.
// Also writes one "Added" entry per medicine to medication_changes, if that collection exists.

import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] || process.env.PB_URL || '').replace(/\/+$/, '');
if (!base) {
  console.error('Usage: node scripts/import-medicines.mjs <PocketBase URL>');
  process.exit(1);
}

const dataFile = process.argv[3] || join(homedir(), 'medpal-private', 'medicines-import.json');
const rows = JSON.parse(readFileSync(dataFile, 'utf8'));

function ask(question, hidden = false) {
  let muted = false;
  const output = new Writable({
    write(chunk, enc, cb) {
      if (!muted) process.stdout.write(chunk, enc);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
    muted = hidden;
  });
}

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status}: ${data.message || text}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const email = process.env.PB_EMAIL || (await ask('Superuser email: '));
const password = process.env.PB_PASSWORD || (await ask('Superuser password: ', true));
const { token } = await api('/api/collections/_superusers/auth-with-password', {
  method: 'POST',
  body: { identity: email, password },
});
console.log(`Signed in to ${base}\n`);

let hasChangeLog = true;
try {
  await api('/api/collections/medication_changes/records?perPage=1', { token });
} catch {
  hasChangeLog = false;
  console.log('(medication_changes collection not found: skipping change-log entries)\n');
}

const now = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Etc/GMT-2',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
}).format(new Date()).replace(' ', 'T');

let added = 0;
for (const row of rows) {
  const filter = encodeURIComponent(`item_key="${row.item_key}"`);
  const existing = await api(`/api/collections/medications/records?perPage=1&filter=${filter}`, { token });
  if (existing.items?.length) {
    console.log(`• ${row.name}: already there, skipped`);
    continue;
  }
  await api('/api/collections/medications/records', { method: 'POST', token, body: row });
  if (hasChangeLog) {
    await api('/api/collections/medication_changes/records', {
      method: 'POST',
      token,
      body: {
        change_key: `mc-import-${row.item_key}`,
        item_key: row.item_key,
        item_name: row.name,
        changed_at: now,
        changed_by: 'Initial import',
        details: JSON.stringify(['Added from the original medicine list']),
      },
    });
  }
  added += 1;
  console.log(`✓ ${row.name}${row.photo ? ' (with photo)' : ''}`);
}

console.log(`\nDone: ${added} added, ${rows.length - added} skipped.`);
console.log('Open the app and tap Settings → Sync now (or reload) to see them. Then check each count.');
