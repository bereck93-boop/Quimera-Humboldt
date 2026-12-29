const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  content = content.replace(/text-red-400/g, 'text-red-600');
  fs.writeFileSync(file, content, 'utf-8');
});

console.log("Fixed red errors");
