import { ELEMENTS, type Element as El } from './chem-data';
import { position } from './periodic';

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function csv(rows: (string | number)[][], name: string) {
  const body = rows.map(row => row.map(v => '"' + String(v).replaceAll('"','""') + '"').join(',')).join('\r\n');
  save(new Blob(['\ufeff', body], {type:'text/csv;charset=utf-8'}), name + '.csv');
}

export async function sheet(format: 'PDF'|'PNG'|'Print', blank: boolean, label: string,
    matches: (e: El) => boolean, color: (e: El) => string, caption: (e: El) => string) {
  const canvas = document.createElement('canvas');
  canvas.width = 2800; canvas.height = 1840;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'white'; c.fillRect(0,0,2800,1840);
  function text(s: string, x: number, y: number, size: number, bold = false, max = 2700) {
    c.fillStyle = '#101820'; c.font = (bold ? 'bold ' : '') + size + 'px sans-serif'; c.textAlign = 'center';
    c.fillText(s,x,y,max);
  }
  text(blank ? 'Periodic table · Practice sheet' : 'Periodic table of the elements',1400,82,56,true);
  text(blank ? 'Fill in the symbols and atomic numbers.' : label,1400,135,30);
  for (let i=1;i<=18;i++) text(String(i),159+(i-1)*148,196,26);
  for (let i=1;i<=7;i++) text(String(i),48,296+(i-1)*150,26);
  text('Lanthanides',218,1495,30); text('Actinides',218,1645,30);
  for (const e of ELEMENTS) {
    const {r,c:col} = position(e);
    const x = 88+(col-1)*148, y = 211+(r-1)*150;
    const visible = !blank && matches(e);
    const fill = visible ? color(e) : '#ffffff';
    c.fillStyle = fill.startsWith('var') ? '#edeff1' : fill;
    c.fillRect(x,y,142,144);
    c.strokeStyle = '#88929d'; c.lineWidth = 1.5; c.strokeRect(x,y,142,144);
    if (!visible) continue;
    text(String(e.z),x+28,y+28,23);
    text(e.sym,x+71,y+77,48,true);
    text(e.name,x+71,y+105,21,false,132);
    text(caption(e),x+71,y+134,22,false,132);
  }
  text('convertFlow   /   Chemistry Lab     ·     ' + (blank ? 'Name ________________________' : 'Values marked ~ are estimates. A dash indicates unavailable data.'),1400,1792,25);
  if (format === 'Print') {
    const frame = document.createElement('iframe');
    frame.style.cssText='position:fixed;width:0;height:0;border:0';
    document.body.append(frame);
    const doc = frame.contentDocument!;
    const style = doc.createElement('style');
    style.textContent = '@page{size:landscape;margin:8mm}body{margin:0}canvas{width:100%;max-height:95vh;object-fit:contain}';
    doc.head.append(style); doc.body.append(canvas);
    frame.contentWindow!.onafterprint = () => setTimeout(() => frame.remove(), 0);
    frame.contentWindow!.print();
    return;
  }
  const name = blank ? 'periodic-table-practice' : 'periodic-table';
  const png = await new Promise<Blob>((resolve,reject) => canvas.toBlob(b => b ? resolve(b) : reject()));
  if (format === 'PNG') return save(png,name+'.png');
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842,595]);
  page.drawImage(await pdf.embedPng(await png.arrayBuffer()),{x:11,y:28,width:820,height:539});
  save(new Blob([new Uint8Array(await pdf.save())],{type:'application/pdf'}),name+'.pdf');
}
