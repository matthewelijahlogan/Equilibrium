const express = require('express');
const router = express.Router();
const { read, update } = require('../data/store');
const rotationEngine = require('../services/rotationEngine');

/**
 * Setup payload:
 * {
 *   locations: [
 *     {
 *       name: "Outbound",
 *       stations: [ { label, roleName, stress_level } ],
 *       criticalRoles: [ { name, stress_level, isCritical: true, count?: number } ],
 *       laborShareNeed: number
 *     }
 *   ],
 *   employees?: [...]
 * }
 */

// POST /api/setup — save setup and return summary with rotated employees
router.post('/', (req, res) => {
  const setup = req.body;
  if (!setup || !Array.isArray(setup.locations)) {
    return res.status(400).json({ error: 'Invalid setup: locations[] required' });
  }

  // Save into store
  update(db => {
    db.setup = setup;
    if (Array.isArray(setup.employees)) {
      db.employees = setup.employees;
    }
    return db;
  });

  // Read back and run rotation
  const db = read();
  const employees = db.employees || [];
  const roles = employees.flatMap(e => e.roles || []);
  const assignments = rotationEngine(db.setup, employees);

  // Build stations summary from assignments
  const stationsSummary = assignments.map(a => ({
    name: a.station,
    employees: a.employees.map(e => ({
      name: e.name,
      roles: e.roles || []
    }))
  }));

  res.status(201).json({
    employeesCount: employees.length,
    rolesCount: roles.length,
    assignmentsCount: assignments.length,
    stations: stationsSummary
  });
});

// GET /api/setup — return full setup object
router.get('/', (req, res) => {
  const { setup } = read();
  res.json(setup || null);
});

module.exports = router;