/**
 * Demand Builder — user-defined locations with multi-role stations
 *
 * Setup (user-defined):
 * {
 *   locations: [
 *     {
 *       name: "Outbound",
 *       stations: [
 *         {
 *           label: "Door 1 Workcell",
 *           roles: [
 *             { name: "Wall Build", stress_level: 3 },
 *             { name: "Handscanner", stress_level: 2 }
 *           ]
 *         }
 *       ],
 *       criticalRoles: [
 *         { name: "TDR", stress_level: 2, isCritical: true, count?: number }
 *       ],
 *       laborShareNeed: number
 *     },
 *     ...
 *   ],
 *
 *   // Optional legacy dock config:
 *   doorsLegacy?: [{ number, stations: { WallBuildA, WallBuildB, Handscanner, DiverterPerDoor } }],
 *   criticalCountsLegacy?: { "TDR": 2, ... },
 *   dockWideDivertersLegacy?: [{ name, doors: [d1,d2] }],
 *   pitLegacy?: { count, doorNumbers }
 * }
 *
 * Ops:
 * {
 *   activeLocations: { [locationName]: boolean },
 *   locationOverrides?: { [locationName]: { laborShareNeed?: number } },
 *   activeDoors?: { [doorNumber]: boolean },
 *   criticalCountsOverrideLegacy?: { ... }
 * }
 */
function numericOr(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSetup(setup) {
  const s = setup || {};
  const out = {
    locations: Array.isArray(s.locations) ? s.locations : [],
    doorsLegacy: Array.isArray(s.doorsLegacy) ? s.doorsLegacy : [],
    criticalCountsLegacy: typeof s.criticalCountsLegacy === 'object' && s.criticalCountsLegacy !== null ? s.criticalCountsLegacy : {},
    dockWideDivertersLegacy: Array.isArray(s.dockWideDivertersLegacy) ? s.dockWideDivertersLegacy : [],
    pitLegacy: typeof s.pitLegacy === 'object' && s.pitLegacy !== null ? s.pitLegacy : { count: 0, doorNumbers: [] }
  };

  out.locations = out.locations.map(loc => ({
    name: String(loc.name || '').trim(),
    stations: Array.isArray(loc.stations) ? loc.stations.map(st => ({
      label: String(st.label || '').trim(),
      roles: Array.isArray(st.roles) ? st.roles.map(r => ({
        name: String(r.name || '').trim(),
        stress_level: numericOr(r.stress_level, null)
      })).filter(r => !!r.name) : []
    })) : [],
    criticalRoles: Array.isArray(loc.criticalRoles) ? loc.criticalRoles.map(cr => ({
      name: String(cr.name || '').trim(),
      stress_level: numericOr(cr.stress_level, null),
      isCritical: !!cr.isCritical,
      count: numericOr(cr.count, 1)
    })) : [],
    laborShareNeed: numericOr(loc.laborShareNeed, 0)
  })).filter(l => !!l.name);

  out.dockWideDivertersLegacy = out.dockWideDivertersLegacy
    .map(d => ({
      name: String(d.name || '').trim(),
      doors: Array.isArray(d.doors) ? d.doors.map(n => parseInt(n, 10)).filter(n => !isNaN(n)).slice(0, 2) : []
    }))
    .filter(d => d.name && d.doors.length === 2);

  out.pitLegacy = {
    count: numericOr(out.pitLegacy.count, 0),
    doorNumbers: Array.isArray(out.pitLegacy.doorNumbers)
      ? out.pitLegacy.doorNumbers.map(n => parseInt(n, 10)).filter(n => !isNaN(n))
      : []
  };

  return out;
}

function buildDemand(setup, ops) {
  const cfg = normalizeSetup(setup);
  const warnings = [];

  const doorStations = [];
  const criticalStations = [];
  const dockWideDiverters = [];
  const pitStations = [];
  const deptStations = [];
  const laborShareNeeds = {};

  const activeLocations = ops?.activeLocations || {};
  const locationOverrides = ops?.locationOverrides || {};
  const activeLocs = cfg.locations.filter(l => !!activeLocations[l.name]);

  // User-defined locations (multi-role stations + critical roles)
  for (const loc of activeLocs) {
    // Expand each station’s roles into separate demand entries
    for (const st of loc.stations) {
      if (!st.label) { warnings.push(`Location "${loc.name}" has a station with no label. Skipped.`); continue; }
      if (!Array.isArray(st.roles) || st.roles.length === 0) {
        warnings.push(`Station "${st.label}" in "${loc.name}" has no roles. Skipped.`);
        continue;
      }
      for (const role of st.roles) {
        if (!role.name) { warnings.push(`Station "${st.label}" in "${loc.name}" contains a role with no name. Skipped role.`); continue; }
        deptStations.push({
          stationLabel: `${st.label} — ${role.name}`,
          roleName: role.name,
          department: loc.name
        });
      }
    }

    // Critical roles → criticalStations (count slots)
    for (const cr of loc.criticalRoles) {
      if (!cr.name) { warnings.push(`Location "${loc.name}" has a critical role with no name. Skipped.`); continue; }
      const count = numericOr(cr.count, 1) || 1;
      for (let i = 1; i <= count; i++) {
        criticalStations.push({
          stationLabel: `${loc.name} — ${cr.name} #${i}`,
          roleName: cr.name,
          department: loc.name
        });
      }
    }

    // Labor share need with override
    const overrideNeed = locationOverrides[loc.name]?.laborShareNeed;
    laborShareNeeds[loc.name] = typeof overrideNeed === 'number' ? overrideNeed : (numericOr(loc.laborShareNeed, 0) || 0);
  }

  // Legacy dock (optional)
  const activeDoors = ops?.activeDoors || {};
  const doors = cfg.doorsLegacy.filter(d => !!activeDoors[d.number]);
  for (const d of doors) {
    const base = `Door ${d.number}`;
    if (d.stations?.WallBuildA) doorStations.push({ door: d.number, stationLabel: `${base} Wall Build A`, roleName: 'Wall Build', department: 'Outbound' });
    if (d.stations?.WallBuildB) doorStations.push({ door: d.number, stationLabel: `${base} Wall Build B`, roleName: 'Wall Build', department: 'Outbound' });
    if (d.stations?.Handscanner) doorStations.push({ door: d.number, stationLabel: `${base} Scanner`, roleName: 'Handscanner', department: 'Outbound' });
    if (d.stations?.DiverterPerDoor) doorStations.push({ door: d.number, stationLabel: `${base} Diverter`, roleName: 'Diverter', department: 'Outbound' });
  }

  const baseCriticalLegacy = cfg.criticalCountsLegacy || {};
  const overrideLegacy = ops?.criticalCountsOverrideLegacy || {};
  const combinedLegacy = Object.fromEntries(Object.keys(baseCriticalLegacy).map(k => [k, (overrideLegacy[k] ?? baseCriticalLegacy[k] ?? 0)]));
  for (const [roleName, count] of Object.entries(combinedLegacy)) {
    const num = numericOr(count, 0) || 0;
    if (num <= 0) continue;
    for (let i = 1; i <= num; i++) {
      criticalStations.push({ stationLabel: `${roleName} #${i}`, roleName, department: 'Outbound' });
    }
  }

  for (const dwd of cfg.dockWideDivertersLegacy) {
    dockWideDiverters.push({ stationLabel: dwd.name, roleName: 'Diverter', department: 'Outbound', doors: dwd.doors });
  }

  const pit = cfg.pitLegacy || { count: 0, doorNumbers: [] };
  if ((pit.count || 0) > 0) {
    const targetDoors = (Array.isArray(pit.doorNumbers) && pit.doorNumbers.length) ? pit.doorNumbers : doors.map(d => d.number);
    for (let i = 0; i < (pit.count || 0); i++) {
      const door = targetDoors[i % (targetDoors.length || 1)] || null;
      pitStations.push({ stationLabel: door ? `PIT Driver (Door ${door})` : `PIT Driver #${i + 1}`, roleName: 'PIT Driver', department: 'Outbound', door });
    }
  }

  if (!activeLocs.length && !doors.length) warnings.push('No active locations or doors provided. Demand will be empty.');
  if (!deptStations.length && !doorStations.length && !criticalStations.length && !dockWideDiverters.length && !pitStations.length) {
    warnings.push('No stations built from setup. Check Setup Wizard entries or legacy dock settings.');
  }

  return { doorStations, criticalStations, dockWideDiverters, pitStations, deptStations, laborShareNeeds, warnings };
}

module.exports = { buildDemand, normalizeSetup };