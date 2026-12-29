const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  content = content.replace(/bg-\[#252830\] text-black hover:bg-\[#2f333d\]/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  fs.writeFileSync(file, content, 'utf-8');
});

console.log("Fixed cancel buttons");
