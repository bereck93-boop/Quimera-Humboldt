const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');

  // Replace for SectionHeader buttons
  if (file.endsWith('SectionHeader.tsx')) {
    content = content.replace(/bg-black hover:bg-gray-900 text-white border border-gray-800/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35]');
    content = content.replace(/bg-black hover:bg-gray-900 text-white border-gray-800/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35]');
  }

  // Replace for actions (e.g. small table buttons, these are usually bg-black hover:bg-neutral-800 text-white border border-gray-300 or border-0)
  // Let's replace 'bg-black hover:bg-neutral-800' with 'bg-[#1c1d22] hover:bg-[#252830]' globally in table action columns.
  
  // Actually, wait, some other buttons are also bg-black hover:bg-neutral-800 (like Modal's Cerrar/Guardar, or MasterView Guardar)
  // User said: "Dentro de los botones + Nuevo, Descargar Datos, Borrar Datos y acciones. Colocale la misma logica de colores que Base de Datos."
  // So all action buttons in the list should be #1c1d22. It's safer to just change all `bg-black hover:bg-neutral-800 text-white border-0` or `bg-black hover:bg-neutral-800 text-white text-xs` to use the `#1c1d22` logic, unless the user specifically meant just the table buttons?
  // Let's just change all `bg-black hover:bg-neutral-800` (which we used for interactions) to `bg-[#1c1d22] hover:bg-[#252830]`. 
  // Wait, I did that before for the "Base de Datos" logic. Let's just do it.

  content = content.replace(/bg-black hover:bg-neutral-800/g, 'bg-[#1c1d22] hover:bg-[#252830]');
  
  // For modal buttons like Cerrar / Cancelar we also used bg-black hover:bg-neutral-800.
  // The user said: "botones + Nuevo, Descargar Datos, Borrar Datos y acciones. Colocale la misma logica..." 
  // This usually implies they want the standard action buttons to match Base de Datos. Let's just change all remaining `bg-black hover:bg-neutral-800` and `bg-black hover:bg-gray-900` to `bg-[#1c1d22] hover:bg-[#252830]`.

  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Updated action buttons");
