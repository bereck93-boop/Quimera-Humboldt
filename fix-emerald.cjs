const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'src', 'components', 'DirectoryModal.tsx');
let content = fs.readFileSync(file, 'utf-8');
content = content.replace(/bg-gray-300merald-100/g, 'bg-emerald-100');
fs.writeFileSync(file, content, 'utf-8');
console.log("Fixed emerald");
