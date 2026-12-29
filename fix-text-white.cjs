const fs = require('fs');
const path = require('path');
const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  
  // Registrar buttons in input bars
  content = content.replace(/bg-\[#252830\] hover:bg-\[#2f3340\] text-black/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  content = content.replace(/bg-\[#252830\] hover:bg-\[#2f3340\] text-gray-900/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  
  // Camera/QR buttons
  content = content.replace(/bg-\[#252830\] text-black/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  content = content.replace(/bg-\[#252830\] text-gray-900/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  
  // Any other stray ones with #181920 border etc that was previously dark
  content = content.replace(/bg-\[#181920\] text-gray-900/g, 'bg-gray-200 text-gray-500'); 
  content = content.replace(/bg-\[#181920\] text-black/g, 'bg-gray-200 text-gray-500');

  // For the small "Registrar" disabled state:
  content = content.replace(/bg-\[#181920\] text-gray-900 border-\[#22242c\]/g, 'bg-gray-300 text-gray-500 border-gray-400');
  
  // Status menu items in Colaboradores
  // Let's check the status menu items
  content = content.replace(/hover:bg-gray-200/g, 'hover:bg-gray-300');

  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Fixed text to white");
