const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');

  // Find all buttons inside a table action column. They generally have `p-1.5`, `rounded-lg` or `rounded-md`, and some `text-gray-500` or `text-gray-600` and `hover:text-gray-800` or `hover:text-gray-900`.
  
  content = content.replace(/className="text-gray-[0-9]+ hover:text-gray-[0-9]+ p-1.5 hover:bg-gray-[0-9]+ rounded-(lg|md) transition-colors cursor-pointer"/g, 'className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"');
  content = content.replace(/className="text-gray-[0-9]+ hover:text-gray-[0-9]+ p-1.5 hover:bg-gray-[0-9]+ rounded-(lg|md) transition-colors cursor-pointer text-red-[0-9]+"/g, 'className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"');
  
  content = content.replace(/className="text-gray-500 hover:text-gray-800 p-1.5 hover:bg-gray-300 rounded-lg transition-colors cursor-pointer"/g, 'className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"');
  
  // Update Delete button in table actions (which often has `text-red-500 hover:text-red-600 hover:bg-red-50/50`)
  content = content.replace(/className="text-red-500 hover:text-red-600 p-1.5 hover:bg-red-50\/50 rounded-lg transition-colors cursor-pointer"/g, 'className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"');

  fs.writeFileSync(file, content, 'utf-8');
});

console.log("Fixed action buttons in tables");
