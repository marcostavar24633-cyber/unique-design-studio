import { validateAiComposition } from '../src/engine/ai-composition.js';

const profiles = [
  [/рестор|кафе|кофейн|пекар|меню|restaurant|cafe/i, 'Гастрономия', '#fff4df', '#492112', '4/3', 1, 7],
  [/портфолио|фотограф|архитект|интерьер|portfolio|photo/i, 'Портфолио', '#f4f3ef', '#202025', '3/2', 1, 8],
  [/магазин|каталог|одежд|товар|shop|store/i, 'Каталог', '#f5f2ff', '#341565', '1/1', 2, 6],
  [/клиник|стомат|медиц|clinic/i, 'Медицина', '#edf9f7', '#073f42', '4/3', 0, 5],
  [/.*/, 'Услуги', '#eef3ff', '#15254c', '16/9', 0, 6]
];

export function directions(input, niche = '') {
  const [,profile,paper,ink,ratio,first,imageSpan] = profiles.find(([pattern]) => pattern.test(niche));
  const names = ['Редакционный', 'Контрастный', 'Компактный','Минимализм','Журнальный','Монументальный','Асимметричный','Воздушный','Модульный','Тёмный премиум'];
  return [first, ...Array.from({length:10},(_,i)=>i).filter(i => i !== first)].map(variant => {
    const mode=variant%3;
    const {valid,composition} = validateAiComposition(input);
    if (!valid) throw new Error('Некорректная композиция');
    composition.sections.forEach(({elements, style}, index) => {
      const dark = mode === 1 && index % 2 === 0;
      Object.assign(style, {
        background:dark ? ink : mode === 2 || index % 2 ? '#ffffff' : paper,
        foreground:dark ? paper : ink,
        gap:[20,16,12][mode], padding:[44,36,24][mode], radius:[0,20,10][mode]
      });
      let row = 0;
      for (let i = 0; i < elements.length; i++) {
        const e = elements[i];
        const next = elements[i+1];
        const pair = mode !== 0 && next && (mode === 2 ||
          [e.role,next.role].some(role => ['image','metric'].includes(role)));
        const span = mode === 0 ? 10 : mode === 1 ? 12 : 8;
        Object.assign(e, {row:++row, column:mode === 0 ? 2 : 1, span});
        if (pair) {
          const media = mode === 1 ? imageSpan : 6;
          e.span = e.role === 'image' ? media : next.role === 'image' ? 12-media : 6;
          Object.assign(next, {row, column:e.span+1, span:12-e.span});
          i++;
        }
      }
      for (const e of elements) {
        if (e.role === 'image') {
          e.style.imageRatio = mode === 0 ? '16/9' : ratio;
          e.style.imageRadius = style.radius;
        } else if (e.role === 'heading') {
          Object.assign(e.style, {fontSize:[48,40,32][mode], mobileFontSize:28,
            fontWeight:700,lineHeight:115,letterSpacing:0,align:mode === 0 ? 'center' : 'start'});
        } else {
          Object.assign(e.style, {fontSize:mode === 0 ? 18 : 16,mobileFontSize:16,
            lineHeight:150,letterSpacing:0,align:'start'});
        }
      }
    });
    if(variant>=3){
      const settings=[
        [12,32,0,36,400],[28,56,4,56,600],[24,64,8,72,800],
        [18,40,16,44,700],[36,72,24,44,400],[16,28,12,36,700],[24,48,20,52,800]
      ][variant-3];
      composition.sections.forEach(({style,elements},index)=>{
        const [gap,padding,radius,fontSize,fontWeight]=settings;
        Object.assign(style,{gap,padding,radius});
        if(variant===9)Object.assign(style,{background:ink,foreground:paper});
        for(const e of elements){
          if(e.role==='heading')Object.assign(e.style,{fontSize,fontWeight,mobileFontSize:28,align:variant===7?'center':'start'});
          if(e.role==='image')Object.assign(e.style,{imageRadius:radius,imageRatio:variant===4?'3/4':variant===8?'1/1':ratio});
        }
      });
    }
    const checked=validateAiComposition(composition);
    if(!checked.valid)throw new Error('Некорректный вариант композиции');
    return {name:names[variant], profile, composition:checked.composition};
  });
}

export function photoWarnings(width, height, boxWidth, style) {
  const warnings = [];
  if (!width || !height) return [{message:'файл не удалось прочитать'}];
  const [x,y] = style.imageRatio?.split('/').map(Number) || [width,height];
  const crop = (width/height)/(x/y);
  const cover = style.imageFit !== 'contain';
  if (cover && Math.min(crop,1/crop) < 0.6) warnings.push({message:'обрежется более 40% кадра',cropFix:{imageFit:'contain'}});
  if ((cover ? Math.max : Math.min)(boxWidth/width, boxWidth*y/x/height) > 1.01)
    warnings.push({message:'недостаточно пикселей для этого размера'});
  return warnings;
}
