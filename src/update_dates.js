const fs = require('fs');
const path = require('path');

const files = [
  'src/components/ContratistasView.tsx',
  'src/components/ExtrasView.tsx',
  'src/components/CandadosView.tsx',
  'src/components/RadiosView.tsx',
  'src/components/ColaboradoresView.tsx',
  'src/components/UniversalScannerView.tsx',
  'src/components/VirdCardView.tsx',
  'src/components/GestionMaterialesView.tsx',
  'src/components/PlantaElectricaView.tsx',
  'src/components/ToyotaView.tsx'
];

files.forEach(file => {
  const filePath = path.join('/app/applet', file);
  if (!fs.existsSync(filePath)) {
    console.log(`File not found: ${filePath}`);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');

  // Ensure import of formatDateTime from "../utils/dateUtils"
  if (!content.includes('formatDateTime')) {
    if (content.includes('from "../utils/dateUtils"')) {
      content = content.replace(
        /import\s+\{([^}]+)\}\s+from\s+"..\/utils\/dateUtils"/g,
        (match, p1) => {
          if (!p1.includes('formatDateTime')) {
            return `import { ${p1.trim()}, formatDateTime } from "../utils/dateUtils"`;
          }
          return match;
        }
      );
    } else {
      // Add import at the top after React import
      content = content.replace(
        /(import .+?;)/,
        `$1\nimport { formatDateTime } from "../utils/dateUtils";`
      );
    }
  }

  // Replace common date patterns
  content = content.replace(
    /const\s+formattedDate\s*=\s*`\$\{now\.getDate\(\}\)\/\$\{now\.getMonth\(\}\s*\+\s*1\)\/\$\{now\.getFullYear\(\}\},\s*\$\{now\.toLocaleTimeString\([^)]+\)\}`/g,
    'const formattedDate = formatDateTime();'
  );

  content = content.replace(
    /const\s+formattedDate\s*=\s*`\$\{new Date\(\)\.getDate\(\}\)\/\$\{new Date\(\)\.getMonth\(\}\s*\+\s*1\)\/\$\{new Date\(\)\.getFullYear\(\}\},\s*\$\{new Date\(\)\.toLocaleTimeString\([^)]+\)\}`/g,
    'const formattedDate = formatDateTime();'
  );

  content = content.replace(
    /const\s+formattedDate\s*=\s*`\$\{now\.getDate\(\}\)\s+\$\{now\.toLocaleString\([^)]+\)\}\s+\$\{now\.getFullYear\(\}\},\s*\$\{now\.toLocaleTimeString\([^)]+\)\}`/g,
    'const formattedDate = formatDateTime();'
  );

  // UniversalScannerView extraInfo templates with toLocaleTimeString("es-ES", { hour12: true })
  content = content.replace(
    /new Date\(\)\.toLocaleTimeString\("es-ES",\s*\{\s*hour12:\s*true\s*\}\)/g,
    'formatDateTime().split(",")[1].trim()'
  );

  // GestionMaterialesView getNowFormattedTime
  content = content.replace(
    /return\s+now\.toLocaleTimeString\("es-ES",\s*\{\s*hour:\s*"2-digit",\s*minute:\s*"2-digit",\s*hour12:\s*true\s*\}\);/g,
    'return formatDateTime().split(",")[1].trim();'
  );

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Updated ${file}`);
});
