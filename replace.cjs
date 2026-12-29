const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));
files.push(path.join(__dirname, 'src', 'App.tsx'));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  
  // Replace App background
  if (file.endsWith('App.tsx')) {
    content = content.replace(/bg-\[#d3d8df\]/, 'bg-gray-100');
  }

  // 1. Fondo base (blanco oscuro) -> replace white/gray-50/gray-100 backgrounds of main containers to bg-gray-100
  // e.g. bg-white border border-gray-200 rounded-2xl (MasterView) -> bg-gray-100 border border-gray-300
  // in DirectoryModal: bg-gray-50 border border-gray-300 -> bg-gray-100 border border-gray-300
  content = content.replace(/bg-white border/g, 'bg-gray-100 border');
  content = content.replace(/bg-gray-50 border/g, 'bg-gray-100 border');

  // 2. Apartados de historiales (gris claro) -> bg-gray-200
  // The table containers or history cards:
  // e.g. bg-gray-100 -> bg-gray-200 inside tables
  content = content.replace(/bg-[#14151a]/g, 'bg-gray-200');
  content = content.replace(/bg-[#191b20]/g, 'bg-gray-100');
  content = content.replace(/bg-[#1c1e26]/g, 'bg-gray-300'); // thead
  content = content.replace(/bg-gray-100 text-gray-700 uppercase/g, 'bg-gray-300 text-gray-800 uppercase');
  content = content.replace(/bg-gray-100 text-gray-600 uppercase/g, 'bg-gray-300 text-gray-800 uppercase');
  content = content.replace(/bg-[#131418]/g, 'bg-gray-200'); // some other wrappers
  
  // Table row hovers
  content = content.replace(/hover:bg-white\/5/g, 'hover:bg-gray-300');
  content = content.replace(/divide-[#2b2e38]\/50/g, 'divide-gray-300');
  
  // 3. Barras de textos (gris oscuro) -> bg-gray-300 or bg-gray-400
  // e.g. input fields bg-white, bg-gray-100, bg-[#131418]
  // In DirectoryModal we just set them to bg-gray-100.
  content = content.replace(/className="w-full bg-gray-100 border border-gray-300/g, 'className="w-full bg-gray-300 border border-gray-400');
  content = content.replace(/className="bg-gray-100 border border-gray-300 rounded-lg/g, 'className="bg-gray-300 border border-gray-400 rounded-lg');
  
  content = content.replace(/className="w-full bg-\[#d1d5db\]/g, 'className="w-full bg-gray-300');
  
  // Text colors inside them
  content = content.replace(/text-gray-300/g, 'text-gray-800');
  content = content.replace(/text-gray-400/g, 'text-gray-700');
  content = content.replace(/text-white uppercase/g, 'text-gray-900 uppercase');
  
  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Replaced");
