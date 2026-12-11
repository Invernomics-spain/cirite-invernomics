'use strict';
// Pruebas del analizador (cirits-parser.html). Ejecutar con:  node --test test/analizador.test.js
// Todos los datos son INVENTADOS (DNIs que no existen). No poner aquí datos de clientes ni ficheros reales.
// Ejecutan el código real de la página con un navegador simulado mínimo.
// Formato de los registros: manual del Banco de España 1996.01 v16.3, apartado 5.2.
const fs=require('fs'),path=require('path'),assert=require('assert'),test=require('node:test');
const h=fs.readFileSync(path.join(__dirname,'..','cirits-parser.html'),'utf8');
const src=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
const A='00000001X',B='00000002X',Z='00000009X',P='202610',Q='202604';
const ci1=(n,o={})=>'CI001E331'+('ES'+n).padEnd(11)+(o.per||P)+'T11   0000000001V15EURM08'+(o.gar||'G19')+'         ZZZ'+[o.disp??0,o.venc??0,0,o.dispo??0].map(x=>String(x).padStart(12,'0')).join('');
const ci2=(n,c=['A0003'],per=P)=>'CI002E331'+('ES'+n).padEnd(11)+per+c.map(x=>x.padEnd(5)).join('');
const a2=(n,e)=>'A0002E331'+('ES'+n).padEnd(11)+''.padEnd(11)+'PRUEBA'.padEnd(60)+'UNO'.padEnd(30)+''.padEnd(12)+e;
const ai=(c='0020')=>('AI000E331'+'ENTIDAD DE PRUEBA'.padEnd(50)+''.padEnd(6)+''.padEnd(12)+c);
function run(lines,{deal=[A,B],head=ai()}={}){
  const els={};const el=id=>els[id]??={style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){},innerHTML:''};
  const L={},consola=[],guardado=[],borrado=[];let alerta=null,copia='';const anota=(...x)=>consola.push(x.map(v=>typeof v==='string'?v:JSON.stringify(v)).join(' '));const w={addEventListener:(t,f)=>L[t]=f};w.parent=w;
  const nav={clipboard:{writeText:t=>{copia=t;return{then(){return{catch(){}}}}}}};
  const copiar=new Function('window','document','alert','localStorage','console','location','navigator',src+'\n;return copiarResumen')(w,{getElementById:el,querySelector:()=>null,querySelectorAll:()=>[]},m=>alerta=m,{getItem:()=>null,setItem:(k,v)=>guardado.push(k+'='+v),removeItem:k=>borrado.push(k)},{log:anota,warn:anota,error:anota,info:anota,debug:anota},{},nav);
  const N={[A]:'ANA PRUEBA',[B]:'LUIS PRUEBA'};
  L.message({source:w,data:{type:'LOAD_CIRBE',nombres:deal.map(d=>({nombre:N[d.replace(/\W/g,'')]||'',dni:d})),buffer:new TextEncoder().encode([head.padEnd(1000),...lines.map(l=>l.padEnd(1000))].join('\r\n')).buffer}});
  copiar();return{t:(els.results||{}).innerHTML||'',alerta,copia,consola,guardado,borrado};
}
const PERFIL=/Perfil limpio/,SIN=/Sin deudas/;
const t=(nombre,f)=>test(nombre,f);
const sinError=r=>{assert.equal(r.alerta,null);return r};
t('fichero vacio: NO dice sin deudas',()=>{const r=sinError(run([]));assert(!SIN.test(r.t));assert(/No aparece en este fichero/.test(r.t))});
t('fichero vacio sin negociacion',()=>{const r=sinError(run([],{deal:[]}));assert(!SIN.test(r.t));assert(/No se ha podido leer ningún titular/.test(r.t))});
t('solo datos de otro cliente: NO dice sin deudas ni lo muestra',()=>{const r=sinError(run([ci2(Z)]));assert(!SIN.test(r.t));assert(!r.t.includes(Z))});
t('peticion rechazada (A0002 cod 4)',()=>{const r=sinError(run([a2(A,'4')],{deal:[A]}));assert(!SIN.test(r.t));assert(/rechazada/.test(r.t)&&/nombre enviado no coincide/.test(r.t))});
t('uno limpio + otro rechazado',()=>{const r=sinError(run([a2(A,'3'),ci2(B)]));assert(!PERFIL.test(r.t));assert(/rechazada/.test(r.t)&&/duplicada/.test(r.t));assert(/LUIS PRUEBA/.test(r.t));assert(/rechazada/.test(r.copia)&&/Sin deudas en CIRBE/.test(r.copia))});
t('uno limpio + otro ausente',()=>{const r=sinError(run([ci2(B)]));assert(!PERFIL.test(r.t));assert(r.t.includes(A)&&/No aparece/.test(r.t))});
t('los dos limpios de verdad',()=>{const r=sinError(run([ci2(A),ci2(B),ci2(A,['A0003'],Q)]));assert(PERFIL.test(r.t))});
t('cesion suspendida (A0001) NO es limpio',()=>{const r=sinError(run([ci2(A,['A0001'])],{deal:[A]}));assert(!SIN.test(r.t));assert(/suspendida/.test(r.t)&&/Revisar/.test(r.t));assert(/suspendida/.test(r.copia))});
t('A0003 junto a A0002 NO es limpio',()=>{const r=sinError(run([ci2(A,['A0003','A0002'])],{deal:[A]}));assert(!SIN.test(r.t))});
t('incidencia desconocida o vacia NO es limpio',()=>{for(const c of [[],['A0099']]){const r=sinError(run([ci2(A,c)],{deal:[A]}));assert(!SIN.test(r.t));assert(/no reconocido/.test(r.t))}});
t('deuda + aviso convenio (A0008)',()=>{const r=sinError(run([ci1(A,{disp:50}),ci2(A,['A0008'])],{deal:[A]}));assert(/50\.000/.test(r.t)&&/convenio/.test(r.t)&&/Activo/.test(r.t))});
t('fichero entero rechazado',()=>{const r=sinError(run([],{head:ai('0007')}));assert(/rechazó el fichero completo/.test(r.t)&&!SIN.test(r.t))});
t('DNI del deal con guion y minuscula',()=>{const r=sinError(run([ci2(A),ci1(B,{disp:9})],{deal:[A,'00000002-x']}));assert(!/No aparece/.test(r.t)&&r.t.includes(B))});
t('duplicada pero con datos: no avisa de rechazo',()=>{const r=sinError(run([a2(A,'3'),ci2(A)],{deal:[A]}));assert(PERFIL.test(r.t))});
t('regresion: deudas + limpio (PR 5)',()=>{const r=sinError(run([ci1(A,{gar:'G20',disp:120}),ci2(B)]));assert(/120\.000/.test(r.t)&&SIN.test(r.t)&&!/⛔/.test(r.t));assert(/Hipoteca inmobiliaria/.test(r.copia))});
t('regresion: vencidos',()=>{const r=sinError(run([ci1(A,{disp:20,venc:3})],{deal:[A]}));assert(/Con vencidos/.test(r.t))});
t('nombre nunca de otra persona',()=>{const r=sinError(run([a2(A,'3'),ci1(B,{disp:9})],{deal:[A,B]}));assert(/LUIS PRUEBA/.test(r.t.slice(r.t.indexOf('tit-summary-grid')))&&!/ANA PRUEBA/.test(r.t.slice(r.t.indexOf('tit-summary-grid'))))});

const av=(n,o={})=>'CI001E331'+('ES'+n).padEnd(11)+(o.per||P)+(o.nat||'T19')+(o.sol||'   ')+'0000000001'+(o.prod||'V32')+'EURL06'+(o.gar||'G19')+'ZZZ'+'   '+'   '+(o.sit||'ZZZ')+[o.disp??0,o.venc??0,0,o.dispo??0,o.aval??0,o.avenc??0,0,o.adispo??0].map(x=>String(x).padStart(12,'0')).join('');
const kpiDeuda=r=>r.t.split('Deuda activa')[0].split('tsc-kpi-val').pop();
t('aval: se ve el importe y NO suma a la deuda',()=>{const r=sinError(run([av(A,{aval:150})],{deal:[A]}));assert(/150\.000/.test(r.t)&&/Avalado/.test(r.t)&&/🛡️ Avalista/.test(r.t));assert(!/150\.000/.test(kpiDeuda(r)));assert(!/CANCELADA/.test(r.t));assert(/TOTAL TITULAR: —/.test(r.copia)&&/TOTAL AVALADO[^\n]*150\.000/.test(r.copia))});
t('aval con impagos: alerta roja',()=>{const r=sinError(run([av(A,{aval:150,avenc:7,sit:'I19'})],{deal:[A]}));assert(/Aval con impagos/.test(r.t)&&/7000|7\.000/.test(r.t)&&/Incumplimiento 90/.test(r.t));assert(/VENCIDO EN LA DEUDA AVALADA/.test(r.copia))});
t('hipoteca propia + aval: totales separados',()=>{const r=sinError(run([ci1(A,{gar:'G20',disp:90}),av(A,{aval:40})],{deal:[A]}));assert(/90\.000/.test(kpiDeuda(r))&&!/130\.000/.test(r.t+r.copia));assert(/⚠ Activo/.test(r.t)&&/40\.000/.test(r.t))});
t('aval sin disponer',()=>{const r=sinError(run([av(A,{adispo:25})],{deal:[A]}));assert(/sin disponer/i.test(r.t)&&/25\.000/.test(r.t)&&!/CANCELADA/.test(r.t))});
t('aval a cero: no inventa importes ni cancelacion',()=>{const r=sinError(run([av(A)],{deal:[A]}));assert(/Importe/.test(r.t)&&!/CANCELADA/.test(r.t)&&!/Avala /.test(r.t))});
t('firma en efectos (T22) no sale como prestamo cancelado',()=>{const r=sinError(run([av(A,{nat:'T22',aval:12})],{deal:[A]}));assert(/Compromiso de firma en efectos/.test(r.t)&&/12\.000/.test(r.t)&&!/CANCELADA/.test(r.t))});
t('aval solidario: no se pierde el importe',()=>{const r=sinError(run([av(A,{aval:60,sol:'T33'})],{deal:[A]}));assert(/60\.000/.test(r.t)&&/Avala /.test(r.t))});
t('avalista + titular limpio: cada uno lo suyo',()=>{const r=sinError(run([av(A,{aval:60}),ci2(B)]));assert(/Avalista/.test(r.t)&&SIN.test(r.t)&&!PERFIL.test(r.t))});
t('sin avales: no aparece nada de avales',()=>{const r=sinError(run([ci1(A,{disp:8}),ci2(B)]));assert(!/Aval/.test(r.t+r.copia))});
t('prestamo cancelado de verdad sigue avisando',()=>{const r=sinError(run([ci1(A,{disp:0})],{deal:[A]}));assert(/CANCELADA/.test(r.t))});

const SO={nat:'T11',sol:'T33'};
t('SOL solidario con vencidos: alerta roja y etiqueta',()=>{const r=sinError(run([av(A,{...SO,disp:30,venc:5})],{deal:[A]}));assert(/🚨 Con vencidos/.test(r.t)&&/Importes vencidos/.test(r.t)&&!/⚠ Activo/.test(r.t));assert(/Justificación de importes vencidos/.test(r.t))});
t('SOL importe compartido aparte',()=>{const r=sinError(run([ci1(A,{gar:'G20',disp:90}),av(A,{...SO,disp:30})],{deal:[A]}));assert(/90\.000/.test(kpiDeuda(r))&&/deuda compartida/.test(r.t)&&/30\.000/.test(r.t)&&!/120\.000/.test(r.t+r.copia));assert(/TOTAL TITULAR: 90\.000/.test(r.copia)&&/TOTAL DEUDA COMPARTIDA[^\n]*30\.000/.test(r.copia))});
t('SOL sin vencidos: sin alerta roja',()=>{const r=sinError(run([av(A,{...SO,disp:30})],{deal:[A]}));assert(!/Importes vencidos/.test(r.t)&&/⚠ Activo/.test(r.t))});
t('SOL colectivo (T34) igual',()=>{const r=sinError(run([av(A,{nat:'T11',sol:'T34',disp:30,venc:5})],{deal:[A]}));assert(/🚨 Con vencidos/.test(r.t))});
t('SOL hipoteca solidaria sigue en deuda activa',()=>{const r=sinError(run([av(A,{...SO,gar:'G20',disp:104})],{deal:[A]}));assert(/104\.000/.test(kpiDeuda(r))&&!/deuda compartida/i.test(r.t))});
t('SOL vencidos propios + compartidos se suman una vez',()=>{const r=sinError(run([ci1(A,{disp:20,venc:13}),av(A,{...SO,disp:30,venc:15})],{deal:[A]}));assert(/Se detectan 28\.000/.test(r.t))});
t('SOL vencido en un titular no marca al otro',()=>{const r=sinError(run([av(A,{...SO,disp:30,venc:5}),ci2(B)]));assert(/✓ Sin deudas/.test(r.t)&&/🚨 Con vencidos/.test(r.t))});

for(const [c,x] of [['L06','Más de 5 años'],['L07','Vencimiento indeterminado'],['L08','Hasta 3 meses'],['L09','Más de 3 meses y hasta 1 año'],['L10','Más de 1 año y hasta 5 años'],['ZZZ','No aplicable'],['L03','código no reconocido (L03)']])
t('PLA '+c+' = '+x,()=>{const l=av(A,{nat:'T11',disp:8}).replace('EURL06','EUR'+c);const r=sinError(run([l],{deal:[A]}));assert(r.copia.includes('Plazo CIRBE: '+x),r.copia.match(/Plazo CIRBE[^\n|]*/))});
// Situación de la operación (I16 a I21)
const arriba=r=>r.t.split('Detalle por titular')[0];
const etiqueta=r=>(r.t.match(/tsc-badge [^>]*>([^<]*)/)||[])[1];
for(const [c,e,x] of [['I20','🚨 Con incumplimiento','más de cuatro años'],['I19','🚨 Con incumplimiento','entre 90 días y cuatro años'],['I21','🚨 En suspenso','en suspenso'],['I18','🚨 Convenio de acreedores','convenio de acreedores']])
t('SIT '+c+' sin vencidos: rojo arriba y en la etiqueta',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,sit:c})],{deal:[A]}));assert.equal(etiqueta(r),e);assert(/alert err/.test(arriba(r))&&arriba(r).includes(x));assert(/Justificante de la situación/.test(r.t))});
for(const [c,e] of [['I17','⚠ Refinanciado'],['I16','⚠ Reestructurado'],['I99','⚠ Revisar situación']])
t('SIT '+c+': aviso ámbar, no rojo',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,sit:c})],{deal:[A]}));assert.equal(etiqueta(r),e);assert(!/alert err/.test(arriba(r))&&/alert warn/.test(arriba(r)));assert(/Contrato de la refinanciación/.test(r.t))});
t('SIT varias: manda la más grave y avisa de todas',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,sit:'I17'}),av(A,{nat:'T11',disp:9,sit:'I20'})],{deal:[A]}));assert.equal(etiqueta(r),'🚨 Con incumplimiento');assert(/refinanciada/.test(arriba(r))&&/cuatro años/.test(arriba(r)))});
t('SIT en deuda compartida también avisa',()=>{const r=sinError(run([av(A,{nat:'T11',sol:'T33',disp:30,sit:'I19'})],{deal:[A]}));assert.equal(etiqueta(r),'🚨 Con incumplimiento')});
t('SIT en deuda avalada: dice que es de un aval',()=>{const r=sinError(run([av(A,{aval:30,sit:'I19'})],{deal:[A]}));assert.equal(etiqueta(r),'🚨 Aval con incidencias');assert(/en una deuda que avala/.test(arriba(r)))});
t('SIT con vencidos: la etiqueta sigue siendo vencidos',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,venc:5,sit:'I19'})],{deal:[A]}));assert.equal(etiqueta(r),'🚨 Con vencidos')});
t('SIT de un titular no marca al otro',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,sit:'I17'}),ci2(B)]));assert(/✓ Sin deudas/.test(r.t)&&!arriba(r).includes(B+' · LUIS PRUEBA —'))});
t('SIT antigua ya resuelta no avisa arriba',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30,sit:'I19',per:Q}),av(A,{nat:'T11',disp:20})],{deal:[A]}));assert.equal(etiqueta(r),'⚠ Activo');assert(!/alert err/.test(arriba(r)))});
t('SIT ninguna (ZZZ): sin avisos nuevos',()=>{const r=sinError(run([av(A,{nat:'T11',disp:30})],{deal:[A]}));assert.equal(etiqueta(r),'⚠ Activo');assert(!/Marcado así en el CIRBE/.test(r.t))});

// Protección de datos: nada de clientes en la consola ni guardado en el navegador
for(const [caso,deal] of [['titular de la negociación',[A]],['DNI que no coincide',[Z]],['sin lista de nombres',[]]])
t('DAT consola y almacenamiento vacíos: '+caso,()=>{const r=run([av(A,{nat:'T11',disp:30,venc:5}),ci2(B)],{deal});assert.deepEqual(r.consola,[]);assert.deepEqual(r.guardado,[])});
t('DAT borra lo que guardaron versiones anteriores',()=>{assert(run([ci2(A)],{deal:[A]}).borrado.includes('_cirbeNombres'))});
t('DAT el nombre sigue saliendo por DNI',()=>{const r=run([av(A,{nat:'T11',disp:30})],{deal:[A,B]});assert(/ANA PRUEBA/.test(r.t)&&!/LUIS PRUEBA/.test(r.t.split('ES'+A)[1].split('tsc-badge')[0]))});
for(const pagina of ['index.html','cirits-parser.html'])
t('DAT '+pagina+' no guarda datos en el navegador',()=>{const c=fs.readFileSync(path.join(__dirname,'..',pagina),'utf8');assert(!/(localStorage|sessionStorage)\s*\.\s*setItem|document\.cookie\s*=/.test(c))});
