import {validarBackupGaleria} from './backup-galeria-integridade.mjs';
if(!process.argv[2])throw Error('Informe diretorio do backup');
const {manifesto:m}=await validarBackupGaleria(process.argv[2]);
console.log('Integridade conferida: '+m.count+' objetos. Completude na origem e restauracao ainda pendentes.');
