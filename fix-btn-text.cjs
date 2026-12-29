const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));
files.push(path.join(__dirname, 'src', 'App.tsx'));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  
  // Replace text-gray-* with text-white when the button has bg-[#1c1d22]
  content = content.replace(/bg-\[#1c1d22\] hover:bg-\[#252830\] text-gray-[0-9]+/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  
  // Any bg-black that has text-gray-xxx or text-black
  content = content.replace(/bg-black(.*?)text-gray-[0-9]+/g, 'bg-black$1text-white');
  content = content.replace(/bg-black(.*?)text-black/g, 'bg-black$1text-white');
  
  // Just in case we missed some other buttons like hover:bg-neutral-800 text-gray-900
  content = content.replace(/hover:bg-neutral-800 text-gray-[0-9]+/g, 'hover:bg-neutral-800 text-white');

  fs.writeFileSync(file, content, 'utf-8');
});

console.log("Fixed text color for buttons");
