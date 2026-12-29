const fs = require('fs');
const path = require('path');
const componentsDir = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx')).map(f => path.join(componentsDir, f));

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf-8');
  
  // Fix the camera buttons
  content = content.replace(/bg-\[#1a1b20\] hover:bg-\[#24262d\] text-black/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  content = content.replace(/<Camera className="w-5 h-5 text-black" \/>/g, '<Camera className="w-5 h-5 text-white" />');
  
  // Just to be sure for Registrar button:
  // If there's any bg-[#1c1d22] ... text-black, make it text-white
  content = content.replace(/bg-\[#1c1d22\] hover:bg-\[#252830\] text-black/g, 'bg-[#1c1d22] hover:bg-[#252830] text-white');
  
  // Let's also check if we had any bg-[#252830] that is disabled and should be text-white
  content = content.replace(/bg-\[#252830\] text-black/g, 'bg-[#1c1d22] text-white');
  
  // Also any disabled ones that are dark should have white or gray-400 text, not black
  content = content.replace(/bg-gray-200 text-gray-500 border-\[#22242c\]/g, 'bg-[#181920] text-gray-500 border-[#22242c]');
  
  fs.writeFileSync(file, content, 'utf-8');
});
console.log("Fixed registrar buttons");
