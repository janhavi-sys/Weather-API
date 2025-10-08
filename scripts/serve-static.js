#!/usr/bin/env node
const express = require('express');
const compression = require('compression');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(compression());

// Set long cache headers for static assets
app.use((req, res, next) => {
  if (req.path.match(/\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Static server running at http://localhost:${PORT}`);
});
