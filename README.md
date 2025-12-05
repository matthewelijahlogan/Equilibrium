# Equilibrium — user-defined labor orchestration

Equilibrium lets PAs define locations, roles, stations, and labor share needs, then assigns employees fairly based on training, skill, stress exposure, and critical role preferences.

## Features
- User-defined locations (Outbound, Sort, RPND, etc.)
- User-defined stations and critical roles, with stress levels and counts
- Labor Share Need per location, auto-decrement when cross-department labor is assigned
- Fairness-aware rotation (exposure tracking, recovery from high stress, critical role preference)
- Optional legacy dock model support (doors, per-door diverter, dock-wide diverter, PIT)

## Quick start
1. Install Node.js >= 18
2. Run:
   - Double-click `run-equilibrium.bat`
   - Choose dev (nodemon) or prod (node)
3. Open http://localhost:3000

## Setup wizard
- Add locations by name
- Add stations (label + role + optional stress level)
- Add critical roles (name + stress + count)
- Set labor share need
- Optionally seed employees

## Operations
- Toggle active locations
- Override labor share needs per shift
- Click Assign to run the rotation engine
- Review assignments grouped by location; labor share flagged

## API
- GET /api/setup
- POST /api/setup
- GET /api/roles (derived from setup)
- GET /api/employees
- POST /api/employees
- PUT /api/employees/:id
- DELETE /api/employees/:id
- POST /api/assign
  - Body: { ops: { activeLocations, locationOverrides } }
  - Returns: { demand, assigned, laborShareNeedsRemaining, employees }