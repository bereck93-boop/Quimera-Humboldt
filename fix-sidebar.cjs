const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src', 'components', 'Sidebar.tsx');
let content = fs.readFileSync(file, 'utf-8');

content = content.replace(/text-gray-400 hover:text-white hover:bg-\[#15161c\]/g, 'text-white hover:bg-[#15161c]');
content = content.replace(/text-gray-400/g, 'text-white');

fs.writeFileSync(file, content, 'utf-8');
console.log("Fixed sidebar");
