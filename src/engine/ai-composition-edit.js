import { validateAiComposition } from './ai-composition.js';

/** Apply a bounded editor operation without mutating the original composition. */
export function editAiComposition(input, operation) {
  const initial = validateAiComposition(input);
  if (!initial.valid) return initial;
  const composition = initial.composition;
  const fail = message => ({valid:false,errors:[message],composition:null});
  if(operation?.type==='page-lighting'){
    if(operation.lighting===null)delete composition.lighting;
    else if(operation.lighting&&typeof operation.lighting==='object')composition.lighting={...operation.lighting};
    else return fail('Invalid lighting');
    return validateAiComposition(composition);
  }
  const index = composition.sections.findIndex(section => section.id === operation?.sectionId);
  if (index < 0) return fail('Unknown section');
  const section = composition.sections[index];
  switch (operation.type) {
    case 'phone-grid': {
      const {columns,span,elementIndex}=operation;
      if(!Number.isInteger(columns)||columns<1||columns>4||
         !Number.isInteger(elementIndex)||!section.elements[elementIndex]||
         (span!==null&&(!Number.isInteger(span)||span<1||span>columns)))return fail('Invalid phone grid');
      section.style.mobileColumns=columns;
      for(const {style} of section.elements){
        if(style.mobileSpan>columns)style.mobileSpan=columns;
      }
      const selected=section.elements[elementIndex].style;
      if(span===null)delete selected.mobileSpan;
      else selected.mobileSpan=span;
      break;
    }
    case 'move-section': {
      if (!Number.isInteger(operation.index) || operation.index < 0 || operation.index >= composition.sections.length) return fail('Invalid section index');
      composition.sections.splice(index,1);
      composition.sections.splice(operation.index,0,section);
      break;
    }
    case 'section-style':
      section.style = {...section.style,...operation.style};
      break;
    case 'element-style':
    case 'element-placement': {
      if (!Number.isInteger(operation.elementIndex) || !section.elements[operation.elementIndex]) return fail('Unknown element');
      const element = section.elements[operation.elementIndex];
      if(operation.type==='element-placement'&&operation.swapMobile===true&&Number.isInteger(operation.mobileOrder)){
        const occupied=section.elements.find(other=>other!==element&&other.mobileOrder===operation.mobileOrder);
        if(occupied)occupied.mobileOrder=element.mobileOrder;
      }
      if (operation.type === 'element-style') element.style = {...element.style,...operation.style};
      else for (const key of ['column','span','row','mobileOrder']) {
        if (Object.hasOwn(operation,key)) element[key] = operation[key];
      }
      break;
    }
    default: return fail('Unsupported edit operation');
  }
  return validateAiComposition(composition);
}
