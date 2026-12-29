const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'src', 'components', 'SectionHeader.tsx');
let content = fs.readFileSync(file, 'utf-8');
content = content.replace(/text-red-900/g, 'text-red-500');
fs.writeFileSync(file, content, 'utf-8');
console.log("Fixed trash icon color");
