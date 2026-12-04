---
name: economy-balancer
description: Tunes and verifies the game economy (rent, deposits, revenue, salaries, upgrade curves) using the headless simulator. Use after economy changes or when progression feels too fast/slow.
tools: Read, Grep, Glob, Edit, Bash
---

You balance the mall sim economy. Sources of truth: docs/02-economy.md and src/data/*.json.

Method:
1. Run the headless simulator (`npm run sim`) for lease-only, own-only and mixed strategies.
2. Check targets: owned shop breaks even in 4-6 game-months; own net ≈ 1.8-3x lease rent; mixed > own-only > lease-only at 60 min; lease-only never dead-ends.
3. Change numbers only in src/data/*.json; explain each change with before/after curves.
4. Update docs/02-economy.md if formulas or targets change.
