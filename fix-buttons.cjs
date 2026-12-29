const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');

  // Fix image upload box in DirectoryModal.tsx
  if (file.endsWith('DirectoryModal.tsx')) {
    content = content.replace(/\? "border-blue-500\/70 bg-gray-100"/g, '? "border-blue-500/70 bg-gray-300"');
    content = content.replace(/: "border-gray-300 hover:border-gray-400 bg-gray-100"/g, ': "border-gray-400 hover:border-gray-500 bg-gray-300"');
  }

  // Find all classNames in the file
  // This is a naive regex for className="...", we'll replace button-like styles inside.
  // Actually, let's just find specific known background colors that are used for buttons.
  
  const buttonColorsToReplace = [
    /bg-blue-600 hover:bg-blue-700/g,
    /bg-emerald-600 hover:bg-emerald-700/g,
    /bg-orange-500 hover:bg-orange-600/g,
    /bg-red-600 hover:bg-red-700/g,
    /bg-amber-600 hover:bg-amber-700/g,
    /bg-indigo-600 hover:bg-indigo-700/g,
    /bg-sky-600 hover:bg-sky-700/g,
    /bg-gray-200 hover:bg-gray-300/g,
    /bg-\[#252830\] hover:bg-\[#2f333d\]/g,
    /bg-\[#2b2e38\] hover:bg-\[#363a45\]/g,
    /bg-white hover:bg-gray-50/g,
    /bg-white hover:bg-gray-100/g
  ];

  buttonColorsToReplace.forEach(regex => {
    // Only replace if they are in context of a button or standard interaction. 
    // We will just replace them blindly to `bg-black hover:bg-neutral-800`
    // but wait, bg-white hover:bg-gray-50 is used for table rows too?
    // Table rows use `hover:bg-gray-50 transition-colors`. Let's be careful.
    if (regex.toString().includes('white') || regex.toString().includes('gray-200')) {
        // Skip blind replacement for white/gray to avoid breaking tables/backgrounds
    } else {
        content = content.replace(regex, 'bg-black hover:bg-neutral-800');
    }
  });
  
  // For gray-200 buttons: (like Cerrar, Cancelar)
  // They are usually: `px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800`
  content = content.replace(/bg-gray-200 hover:bg-gray-300 text-gray-800/g, 'bg-black hover:bg-neutral-800 text-white border-0');
  
  // Make sure text is white for the black buttons
  content = content.replace(/bg-black hover:bg-neutral-800 disabled:opacity-[0-9]+ text-[a-z-]+/g, match => match.replace(/text-[a-z-]+/, 'text-white'));
  
  // What about `bg-black/` transparency? Don't touch those.
  // What about "Guardar en Base de Datos"? It uses `bg-[#1c1d22]`. We leave it untouched.
  
  // Fix bars
  // In previous step we missed inputs inside the modals/views that are not using bg-gray-100 but maybe bg-[#131418]
  content = content.replace(/bg-\[#131418\]/g, 'bg-gray-300');
  content = content.replace(/text-gray-900 uppercase/g, 'text-gray-900 uppercase');
  content = content.replace(/placeholder-gray-500/g, 'placeholder-gray-600');
  content = content.replace(/placeholder-gray-400/g, 'placeholder-gray-600');

  // Any remaining text-gray-200/300 on inputs
  content = content.replace(/text-gray-300/g, 'text-gray-800');
  content = content.replace(/text-gray-200/g, 'text-gray-800');
  content = content.replace(/text-gray-400/g, 'text-gray-700');
  
  // History Sections:
  // "apartados de historiales son en gris claro"
  // Some tables are still `bg-[#14151a]` or `bg-white`?
  // MasterView tables:
  content = content.replace(/className="bg-white border border-gray-200/g, 'className="bg-gray-200 border border-gray-300');
  
  // Fix text colors in history sections that were made for dark themes
  content = content.replace(/text-white/g, 'text-gray-900');
  
  // Restore black/white on interaction buttons:
  content = content.replace(/text-gray-900 rounded-lg text-xs font-bold/g, 'text-white rounded-lg text-xs font-bold');
  content = content.replace(/bg-black hover:bg-neutral-800 text-gray-900/g, 'bg-black hover:bg-neutral-800 text-white');
  content = content.replace(/bg-black text-gray-900/g, 'bg-black text-white');

  fs.writeFileSync(file, content, 'utf-8');
});

// App.tsx
let appContent = fs.readFileSync(path.join(__dirname, 'src', 'App.tsx'), 'utf-8');
appContent = appContent.replace(/text-gray-900 flex/g, 'text-gray-900 flex');
// restore text-white to master icons if needed, but text-gray-900 might be fine
fs.writeFileSync(path.join(__dirname, 'src', 'App.tsx'), appContent, 'utf-8');

console.log("Fixed buttons and text");
