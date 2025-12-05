const express = require('express');
const router = express.Router();
const { read, update } = require('../data/store');
const { buildDemand } = require('../services/demandBuilder');
const { assignStations } = require('../services/rotationEngine');

/**
 * POST /api/assign
 * Body:
 * {
 *   ops: {
 *     activeLocations: { [locationName]: boolean },
 *     locationOverrides?: { [locationName]: { laborShareNeed?: number } },
 *
 *     // Optional legacy dock ops:
 *     activeDoors?: { [doorNumber]: boolean },
 *     criticalCountsOverrideLegacy?: { ... }
 *   }
 * }
 */
router.post('/', (req, res) => {
  const { ops } = req.body;
  if (!ops || (!ops.activeLocations && !ops.activeDoors)) {
    return res.status(400).json({ error: 'Invalid ops: activeLocations or activeDoors required' });
  }

  const db = read();
  if (!db.setup) return res.status(400).json({ error: 'Setup not configured yet' });
  if (!Array.isArray(db.employees) || db.employees.length === 0) {
    return res.status(400).json({ error: 'No employees found. Seed or add employees first.' });
  }

  const demand = buildDemand(db.setup, ops);

  // Derive rolesByName from setup (multi-role stations + critical roles)
  const rolesByName = {};
  for (const loc of (db.setup.locations || [])) {
    for (const st of (loc.stations || [])) {
      for (const r of (st.roles || [])) {
        const rn = r.name;
        rolesByName[rn] = rolesByName[rn] || { name: rn, department: loc.name, stress_level: r.stress_level || 2, isCritical: false };
        rolesByName[rn].stress_level = Math.max(rolesByName[rn].stress_level || 2, r.stress_level || 2);
      }
    }
    for (const cr of (loc.criticalRoles || [])) {
      const rn = cr.name;
      rolesByName[rn] = rolesByName[rn] || { name: rn, department: loc.name, stress_level: cr.stress_level || 2, isCritical: true };
      rolesByName[rn].stress_level = Math.max(rolesByName[rn].stress_level || 2, cr.stress_level || 2);
      rolesByName[rn].isCritical = true;
    }
  }

  const { assigned, pool, seqEnd, laborShareNeedsRemaining } = assignStations(db.employees, rolesByName, demand, db.lastAssignmentId || 0);

  update(next => {
    next.employees = pool;
    next.lastAssignmentId = seqEnd;
    next.setup = {
      ...next.setup,
      locations: (next.setup.locations || []).map(loc => ({
        ...loc,
        laborShareNeed: typeof laborShareNeedsRemaining[loc.name] === 'number'
          ? laborShareNeedsRemaining[loc.name]
          : (loc.laborShareNeed || 0)
      }))
    };
    return next;
  });

  res.json({
    demand,
    assigned,
    laborShareNeedsRemaining,
    employees: read().employees
  });
});

module.exports = router;