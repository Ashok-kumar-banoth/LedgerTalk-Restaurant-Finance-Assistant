import fs from 'node:fs/promises';
await fs.rm('dist',{recursive:true,force:true});await fs.mkdir('dist',{recursive:true});await fs.cp('public','dist',{recursive:true});await fs.mkdir('dist/src');await fs.mkdir('dist/data');await fs.copyFile('src/engine.mjs','dist/src/engine.mjs');await fs.copyFile('data/finance.json','dist/data/finance.json');console.log('Static demo built into dist/');
