const { ROTATION } = require('../config');
const { isEligible, skillScore } = require('./receiver');

function stressOfRole(rolesByName, roleName) {
  return rolesByName[roleName]?.stress_level || 2;
}
function deptOfRole(rolesByName, roleName) {
  return rolesByName[roleName]?.department || 'Unknown';
}
function isCriticalRole(rolesByName, roleName) {
  return !!rolesByName[roleName]?.isCritical || !!rolesByName[roleName]?.is_critical;
}

function last(emp) { return emp.history[emp.history.length - 1] || null; }
function ensureExposure(emp) {
  if (!emp.exposureCounters) emp.exposureCounters = { byRole: {}, byDepartment: {}, highStressRecent: 0, criticalRecent: 0 };
}
function updateExposure(emp, roleName, rolesByName) {
  ensureExposure(emp);
  const dept = deptOfRole(rolesByName, roleName);
  emp.exposureCounters.byRole[roleName] = (emp.exposureCounters.byRole[roleName] || 0) + 1;
  emp.exposureCounters.byDepartment[dept] = (emp.exposureCounters.byDepartment[dept] || 0) + 1;

  const stress = stressOfRole(rolesByName, roleName);
  if (stress === 3) emp.exposureCounters.highStressRecent += 1;
  else if (emp.exposureCounters.highStressRecent > 0) emp.exposureCounters.highStressRecent = Math.max(0, emp.exposureCounters.highStressRecent - 1);

  if (isCriticalRole(rolesByName, roleName)) emp.exposureCounters.criticalRecent += 1;
  else if (emp.exposureCounters.criticalRecent > 0) emp.exposureCounters.criticalRecent = Math.max(0, emp.exposureCounters.criticalRecent - 1);
}

function fairnessScore(emp) {
  const recent = emp.history.slice(-ROTATION.FAIRNESS_LOOKBACK_ASSIGNMENTS);
  const highStressCount = recent.filter(h => h.stressLevel === 3).length;
  const diversity = new Set(recent.map(h => h.roleName)).size;
  const lowStressCount = recent.filter(h => h.stressLevel === 1).length;

  let score = 50;
  score -= highStressCount * 10;
  score += diversity * ROTATION.DIVERSITY_BONUS;
  score += lowStressCount * ROTATION.LOW_STRESS_RECOVERY_BONUS;
  return Math.max(0, score);
}

function recoveryBoost(emp, roleName, rolesByName) {
  const stress = stressOfRole(rolesByName, roleName);
  const needRecovery = (emp.exposureCounters?.highStressRecent || 0) >= ROTATION.MAX_CONSECUTIVE_HIGH_STRESS;
  const isLowStressTarget = stress === 1;
  return needRecovery && isLowStressTarget ? 12 : 0;
}

function criticalPreference(emp, roleName, rolesByName) {
  const role = rolesByName[roleName];
  if (!role || (!role.isCritical && !role.is_critical)) return 0;
  const recentCritical = emp.exposureCounters?.criticalRecent || 0;
  const taper = Math.max(0, ROTATION.CRITICAL_PRIORITY_BOOST - (recentCritical * 6));
  return taper;
}

function consecutiveHighStressBlocked(emp) {
  const lastAssign = last(emp);
  if (!lastAssign) return false;
  const wasHigh = lastAssign.stressLevel === 3;
  return wasHigh && ROTATION.MAX_CONSECUTIVE_HIGH_STRESS > 0;
}

function pickEmployeeForStation(station, employees, rolesByName) {
  const roleName = station.roleName;

  const scored = employees.map(emp => {
    ensureExposure(emp);
    if (!isEligible(emp, roleName)) return { emp, score: -Infinity, reason: 'not trained' };

    const stress = stressOfRole(rolesByName, roleName);
    const lastAssign = last(emp);

    if (stress === 3 && lastAssign?.stressLevel === 3 && consecutiveHighStressBlocked(emp)) {
      return { emp, score: -Infinity, reason: 'consecutive high stress blocked' };
    }

    const baseFairness = fairnessScore(emp);
    const skill = skillScore(emp, roleName) * ROTATION.SKILL_WEIGHT;
    const demandBonus = ROTATION.DEMAND_MATCH_BONUS;
    const highStressPenalty = stress === 3 ? ROTATION.HIGH_STRESS_PENALTY : 0;
    const tolerancePenalty = stress === 3 && emp.stress_tolerance < 3 ? ROTATION.LOW_TOLERANCE_WALL_PENALTY : 0;
    const recover = recoveryBoost(emp, roleName, rolesByName);
    const criticalPref = criticalPreference(emp, roleName, rolesByName);

    const score = baseFairness + skill + demandBonus + highStressPenalty + tolerancePenalty + recover + criticalPref;
    return { emp, score, reason: 'scored' };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  return best && best.score > -Infinity ? best.emp : null;
}

function assignStations(employees, rolesByName, demand, seqStart = 0) {
  const assigned = { doors: [], critical: [], dockWideDiverters: [], pit: [], departments: [] };
  const pool = employees.map(e => ({ ...e, history: [...(e.history || [])] }));
  const now = Date.now();

  function pushAssignment(emp, stationLabel, roleName, meta = {}) {
    const dept = deptOfRole(rolesByName, roleName);
    const stressLevel = stressOfRole(rolesByName, roleName);
    emp.current_role = roleName;
    emp.history.push({ seq: ++seqStart, stationLabel, roleName, department: dept, stressLevel, timestamp: now, laborShare: false });
    updateExposure(emp, roleName, rolesByName);
    return { employeeId: emp.id, stationLabel, roleName, department: dept, ...meta };
  }

  for (const st of demand.doorStations) {
    const emp = pickEmployeeForStation(st, pool, rolesByName);
    if (!emp) continue;
    const rec = pushAssignment(emp, st.stationLabel, st.roleName, { door: st.door });
    assigned.doors.push(rec);
  }

  for (const st of demand.dockWideDiverters) {
    const emp = pickEmployeeForStation(st, pool, rolesByName);
    if (!emp) continue;
    const rec = pushAssignment(emp, st.stationLabel, st.roleName, { doors: st.doors });
    assigned.dockWideDiverters.push(rec);
  }

  for (const st of demand.criticalStations) {
    const emp = pickEmployeeForStation(st, pool, rolesByName);
    if (!emp) continue;
    const rec = pushAssignment(emp, st.stationLabel, st.roleName);
    assigned.critical.push(rec);
  }

  for (const st of demand.pitStations) {
    const emp = pickEmployeeForStation(st, pool, rolesByName);
    if (!emp) continue;
    const rec = pushAssignment(emp, st.stationLabel, st.roleName, { door: st.door || null });
    assigned.pit.push(rec);
  }

  const laborNeeds = { ...(demand.laborShareNeeds || {}) };
  for (const st of demand.deptStations || []) {
    const emp = pickEmployeeForStation(st, pool, rolesByName);
    if (!emp) continue;
    const dept = st.department;
    const isLaborShare = emp.home_department && emp.home_department !== dept;

    const rec = pushAssignment(emp, st.stationLabel, st.roleName, { department: dept });
    const lastHist = emp.history[emp.history.length - 1];
    if (lastHist) lastHist.laborShare = !!isLaborShare;

    if (isLaborShare && typeof laborNeeds[dept] === 'number' && laborNeeds[dept] > 0) {
      laborNeeds[dept] = Math.max(0, laborNeeds[dept] - 1);
    }

    assigned.departments.push({ ...rec, laborShare: !!isLaborShare });
  }

  return { assigned, pool, seqEnd: seqStart, laborShareNeedsRemaining: laborNeeds };
}

module.exports = { assignStations };