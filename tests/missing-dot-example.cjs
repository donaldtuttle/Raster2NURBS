'use strict';
const {execFileSync} = require('node:child_process');
const path = require('node:path');
// Verify committed visuals and metrics against the real validator and fixture.
execFileSync(process.execPath, [path.join(__dirname, '../examples/missing-dot/generate.cjs'), '--check'], {stdio: 'inherit'});
