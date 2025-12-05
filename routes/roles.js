const express = require('express');
const router = express.Router();
const { read } = require('../data/store');

/**
 * Derive roles from setup.locations:
 * - From stations: each station.roles[] entry becomes a role definition
 * - From critical roles: included with isCritical = true
 */
router.get('/', (req, res) => {
  const { setup } = read();
  if (!setup || !Array.isArray(setup.locations)) return res.json([]);

  const map = new Map();
  for (const loc of setup.locations) {
    for (const st of (loc.stations || [])) {
      for (const r of (st.roles || [])) {
        const key = `${r.name}|${loc.name}`;
        const existing = map.get(key) || { name: r.name, department: loc.name, stress_level: r.stress_level || 2, isCritical: false };
        existing.stress_level = r.stress_level || existing.stress_level || 2;
        map.set(key, existing);
      }
    }
    for (const cr of (loc.criticalRoles || [])) {
      const key = `${cr.name}|${loc.name}`;
      const existing = map.get(key) || { name: cr.name, department: loc.name, stress_level: cr.stress_level || 2, isCritical: true };
      existing.stress_level = cr.stress_level || existing.stress_level || 2;
      existing.isCritical = true;
      map.set(key, existing);
    }
  }

  res.json(Array.from(map.values()));
});

module.exports = router;