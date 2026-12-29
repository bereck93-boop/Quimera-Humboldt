const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');

  // "los apartados de historiales son en gris claro" => bg-gray-200
  // "las barras de textos son en gris oscuro" => bg-gray-300
  
  // We need to find table wrappers and make them bg-gray-200.
  // In `ColaboradoresView.tsx`, the table doesn't have a background. The parent does? No, the parent is the `App` which is bg-[#f4f5f7].
  // Let's wrap the tables in a bg-gray-200 rounded-xl p-4 or just add bg-gray-200 to the table container.
  content = content.replace(/className="overflow-x-auto"/g, 'className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm"');
  
  // Update DirectoryModal tables
  content = content.replace(/className="border border-gray-300 rounded-xl overflow-hidden max-h-72 overflow-y-auto bg-white"/g, 'className="border border-gray-300 rounded-xl overflow-hidden max-h-72 overflow-y-auto bg-gray-200"');
  content = content.replace(/bg-gray-100 text-gray-700 uppercase/g, 'bg-gray-300 text-gray-800 uppercase');
  
  // Also MasterView tables
  content = content.replace(/className="border border-gray-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto"/g, 'className="bg-gray-200 border border-gray-300 rounded-xl overflow-hidden max-h-72 overflow-y-auto"');
  content = content.replace(/<tbody className="divide-y divide-gray-100 text-gray-800 bg-white">/g, '<tbody className="divide-y divide-gray-300 text-gray-800 bg-gray-200">');
  
  // General table hovers inside history
  content = content.replace(/hover:bg-gray-50/g, 'hover:bg-gray-300');
  content = content.replace(/hover:bg-gray-100/g, 'hover:bg-gray-300');
  
  // Fix inputs to be bg-gray-300 with text-gray-900 (gris oscuro con letras oscuras)
  content = content.replace(/bg-gray-200 border border-gray-300/g, 'bg-gray-300 border border-gray-400');
  // From MasterView
  content = content.replace(/className="w-full bg-gray-300 border border-gray-300/g, 'className="w-full bg-gray-400 border border-gray-500 text-gray-900');
  
  // DirectoryModal inputs
  content = content.replace(/bg-white border border-gray-300 rounded-lg/g, 'bg-gray-300 border border-gray-400 rounded-lg');
  
  // Make sure buttons in MasterView and others have bg-black text-white
  content = content.replace(/bg-black hover:bg-neutral-800 text-gray-900/g, 'bg-black hover:bg-neutral-800 text-white');
  content = content.replace(/bg-black text-gray-900/g, 'bg-black text-white');

  fs.writeFileSync(file, content, 'utf-8');
});

console.log("Updated specific backgrounds");
