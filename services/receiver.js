function isEligible(employee, roleName) {
  return employee.training.includes(roleName);
}
function skillScore(employee, roleName) {
  return employee.skill_levels[roleName] || 1;
}
module.exports = { isEligible, skillScore };