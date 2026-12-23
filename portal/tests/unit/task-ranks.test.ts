// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {it, expect} from 'vitest';
import {catalog} from '../../src/catalog/catalog';
import {rankCatalogEntries} from '../../src/catalog/discovery';
import {tasks} from '../../src/pages/task-index';

const baseline=[
 ['bentopdf','merge pdf','unir pdf'],['bentopdf','ocr pdf','ocr pdf'],
 ['qr-offline','create qr code','crear codigo qr'],['vert','convert files','convertir archivos'],
 ['pairdrop','send files','enviar archivos'],['bentopdf','compress pdf','comprimir pdf'],
 ['bentopdf','split pdf','dividir pdf'],['omni-compress-image','compress image','comprimir imagen'],
 ['image-scrubber','remove photo metadata','quitar metadatos foto'],['excalidraw','draw whiteboard','dibujar en pizarra']
] as const;
for(const lang of ['en','es'] as const){
 it('ranks the frozen fixture in '+lang,()=>{
  const rank=baseline.map(([id,en,es])=>{
    const found=rankCatalogEntries(catalog,lang,lang==='en'?en:es);
    return found.length?found.findIndex(x=>x.id===id)+1||Infinity:0;
  });
  const result=[rank.filter(x=>x===1).length,rank.filter(x=>x>0&&x<4).length,rank.filter(x=>x===0).length];
  expect(result).toEqual([10,10,0]);
 });
 it('ranks current published tasks in '+lang,()=>{
  for(const task of tasks)expect(rankCatalogEntries(catalog,lang,task.paths[lang])[0]?.id).toBe(task.tool);
 });
}
it('recognizes ordinary inflections and rejects unsupported actions',()=>{
  for (const [q,id] of [['unir archivos PDF','bentopdf'],['reducir el tamaño de un PDF','bentopdf'],
    ['quitar metadatos de una foto','image-scrubber'],['merge PDF files','bentopdf'],['reduce PDF size','bentopdf']] as const)
    expect(rankCatalogEntries(catalog,'es',q)[0]?.id).toBe(id);
  expect(rankCatalogEntries(catalog,'en','pdf holographic unicorns')).toEqual([]);
});
