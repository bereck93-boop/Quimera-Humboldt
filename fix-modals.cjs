const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');

  // 1. Modals background
  content = content.replace(/bg-\[#191b20\]/g, 'bg-gray-100');
  content = content.replace(/bg-\[#14151a\]/g, 'bg-gray-200');
  content = content.replace(/border-\[#2b2e38\]/g, 'border-gray-300');
  content = content.replace(/border-\[#2b2e38\]\/80/g, 'border-gray-300');
  
  // Modals specific for confirmation buttons that had bg-black text-white
  content = content.replace(/bg-black hover:bg-gray-900 text-white border border-gray-800/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35]');
  content = content.replace(/bg-black hover:bg-neutral-900 text-white/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35]');
  
  // 2. Text darkening
  // Be careful not to replace text-gray-900 that are part of other classes, though Tailwind doesn't usually mind.
  content = content.replace(/text-gray-900/g, 'text-black');
  content = content.replace(/text-gray-800/g, 'text-gray-900');
  content = content.replace(/text-gray-700/g, 'text-gray-900');
  content = content.replace(/text-gray-600/g, 'text-gray-800');
  content = content.replace(/text-gray-500/g, 'text-gray-700');
  
  // Make sure input borders are visible on gray-100
  content = content.replace(/border-gray-700/g, 'border-gray-400');
  content = content.replace(/placeholder-gray-600/g, 'placeholder-gray-500');

  // Modals "Cancelar" button that was gray-800 on dark theme
  // We want it to use the new logic: bg-[#1c1d22] hover:bg-[#252830] text-white
  content = content.replace(/bg-\[#252830\] text-gray-800 hover:bg-\[#2f333d\]/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');

  fs.writeFileSync(file, content, 'utf-8');
});

// Also update App.tsx text
const appFile = path.join(__dirname, 'src', 'App.tsx');
if (fs.existsSync(appFile)) {
  let appContent = fs.readFileSync(appFile, 'utf-8');
  appContent = appContent.replace(/text-gray-900/g, 'text-black');
  appContent = appContent.replace(/text-gray-800/g, 'text-gray-900');
  appContent = appContent.replace(/text-gray-700/g, 'text-gray-900');
  appContent = appContent.replace(/text-gray-600/g, 'text-gray-800');
  appContent = appContent.replace(/text-gray-500/g, 'text-gray-700');
  fs.writeFileSync(appFile, appContent, 'utf-8');
}

console.log("Updated Modals and Text Colors");
