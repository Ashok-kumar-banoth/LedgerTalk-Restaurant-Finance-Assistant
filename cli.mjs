import fs from 'node:fs';import readline from 'node:readline/promises';import {createChat} from './src/channel.mjs';
const chat=createChat(JSON.parse(fs.readFileSync(new URL('./data/finance.json',import.meta.url))));
if(process.argv.length>2)console.log(chat('cli',process.argv.slice(2).join(' ')));
else{const rl=readline.createInterface({input:process.stdin,output:process.stdout});console.log('Ask finance questions. Type exit to quit.');while(true){const q=await rl.question('You: ');if(q==='exit')break;console.log(chat('cli',q));}rl.close();}
