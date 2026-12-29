const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));
files.push(path.join(__dirname, 'src', 'App.tsx'));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  content = content.replace(/bg-gray-100lack/g, 'bg-black');
  content = content.replace(/text-gray-900lack/g, 'text-black');
  content = content.replace(/border-gray-900lack/g, 'border-black');
  
  // Make sure ALL interaction buttons are bg-black text-white.
  // "los botones de interaccion son en negro con letras blancas. APLICA EN TODO."
  // Wait, I need to make sure text is white.
  content = content.replace(/bg-black(.*?)text-gray-[0-9]+/g, 'bg-black$1text-white');
  content = content.replace(/bg-black(.*?)text-black/g, 'bg-black$1text-white');
  
  // For icons inside buttons, they should probably be white too, or remain as they are.
  
  // Enforce background colors.
  // Fondo base: blanco oscuro -> App.tsx
  if (file.endsWith('App.tsx')) {
    content = content.replace(/bg-white/g, 'bg-[#f4f5f7]');
    content = content.replace(/bg-gray-100/g, 'bg-[#f4f5f7]');
    content = content.replace(/bg-\[#d3d8df\]/g, 'bg-[#f4f5f7]');
  }
  
  // Apartados de historiales: gris claro
  // In MasterView, and others, the table wrappers and history sections.
  // e.g. bg-gray-200 -> bg-gray-100? Or maybe bg-gray-200 is good enough.
  
  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Fixed gray-100lack");
