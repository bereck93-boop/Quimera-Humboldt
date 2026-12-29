const fs = require('fs');
const path = require('path');
const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

const darkBoxClass = 'p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-red-400 hover:text-red-300 rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]';

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  
  // Replace old raw red trash button classes
  content = content.replace(/className="text-red-500 hover:text-red-700 p-1.5 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"/g, `className="${darkBoxClass}"`);
  content = content.replace(/className="text-red-500 hover:text-red-700 p-1.5 hover:bg-red-50 rounded-md transition-colors cursor-pointer"/g, `className="${darkBoxClass}"`);
  content = content.replace(/className="text-red-500 hover:text-red-700 p-1 hover:bg-red-50 rounded transition-colors cursor-pointer"/g, `className="${darkBoxClass}"`);
  
  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Updated trash buttons to black box design");
