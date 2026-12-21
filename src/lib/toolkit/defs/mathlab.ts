import { consumer, num, sel, txt, ToolError } from '../define';
import { ln, out } from './calc-ui';

function format(value: number) {
  if (!Number.isFinite(value)) throw new ToolError('The result exceeds the supported numeric range. Try smaller values.');
  return String(Number(value.toPrecision(12)));
}

function readVector(input: string) {
  const parts = input.trim().split(/\s*,\s*|\s+/);
  if (![2,3].includes(parts.length) || parts.some(v => !v || !Number.isFinite(Number(v)))) {
    throw new ToolError('Enter two or three numbers per vector, separated by commas or spaces.');
  }
  return parts.map(Number);
}
const vector = consumer('mathlab', {
  id:'vector-calculator', name:'Vector Calculator', icon:'calc', input:'none', live:true, calcLayout:true,
  description:'Add and subtract 2D or 3D vectors, measure their lengths and angle, and calculate dot and cross products.',
  keywords:['magnitude','scalar product','vector product','linear algebra','determinant','angle between vectors'],
  options:[txt('a','Vector A','3, 4'),txt('b','Vector B','-4, 3')],
  run:(_,o)=>{
    const a=readVector(String(o.a)), b=readVector(String(o.b));
    if (a.length!==b.length) throw new ToolError('Use the same number of components in both vectors.');
    const show=(v:number[])=>'('+v.map(format).join(', ')+')';
    const dot=a.reduce((sum,x,i)=>sum+x*b[i],0);
    const cross=[a[1]*(b[2]??0)-(a[2]??0)*b[1], (a[2]??0)*b[0]-a[0]*(b[2]??0), a[0]*b[1]-a[1]*b[0]];
    const ma=Math.hypot(...a), mb=Math.hypot(...b);
    const angle=ma && mb ? format(Math.atan2(Math.hypot(...cross),dot)*180/Math.PI)+'°' : 'Undefined for a zero vector';
    return out([
      ['Dot product A · B',format(dot)],['Angle',angle],
      ['Length of A',format(ma)],['Length of B',format(mb)],
      ['A + B',show(a.map((x,i)=>x+b[i]))],['A − B',show(a.map((x,i)=>x-b[i]))],
      a.length===2 ? ['Signed determinant',format(cross[2])] : ['Cross product A × B',show(cross)]
    ]);
  }
});

const sequences = consumer('mathlab',{
  id:'sequences-series', name:'Sequences & Series', icon:'chart', input:'none', live:true, calcLayout:true,
  description:'Explore arithmetic and geometric progressions with a term graph, the nth term and the sum of the first n terms.',
  keywords:['sequence calculator','arithmetic series','geometric series','common ratio','common difference','partial sum','nth term'],
  options:[sel('kind','Sequence',['Arithmetic','Geometric']),num('first','First term',2),num('step','Common difference or ratio',3),num('count','Number of terms',10,1,500,1)],
  run:(_,o)=>{
    const first=Number(o.first), step=Number(o.step), n=Number(o.count);
    if(!Number.isInteger(n)||n<1||n>500)throw new ToolError('Choose a whole number of terms from 1 to 500.');
    if(![first,step].every(Number.isFinite))throw new ToolError('Enter a finite first term and difference or ratio.');
    const geometric=o.kind==='Geometric';
    const points:[number,number][]=[];
    let term=first,sum=0;
    for(let i=1;i<=n;i++){
      if(i>1)term=geometric?term*step:first+(i-1)*step;
      sum+=term;
      if(!Number.isFinite(term)||!Number.isFinite(sum))throw new ToolError('Try fewer terms or a smaller ratio.');
      points.push([i,term]);
    }
    return out([
      ['Term '+n,format(term)],['Sum of first '+n+' terms',format(sum)],
      ['Rule',geometric?'aₙ = a₁ × r⁽ⁿ⁻¹⁾':'aₙ = a₁ + (n − 1)d'],
      ['First '+Math.min(n,8)+' terms',points.slice(0,8).map(([,v])=>format(v)).join(', ')]
    ],'',n>1?ln('Sequence','Term',[{name:'Value',points}]):{});
  }
});
export const mathExtensions=[vector,sequences];
